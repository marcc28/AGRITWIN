import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { getField } from '@/services/api';
import { getCropById, type Crop } from '@/services/api_crops';
import { getFieldCrops, getFieldZones } from '@/services/api_fieldCrops';
import { requestLanguage } from '@/services/appLanguage';
import { getAuth } from '@/services/auth';
import { useSceneActive } from '@/hooks/use-scene-active';

import FieldCanvas from './FieldCanvas';
import { startingQuality } from './sceneLimits';
import FieldFallback from './FieldFallback';
import { adaptField, type FieldSceneData, type VisualZone } from './geometry';
import supports3D from './supports3D';

class SceneErrorBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{
        borderWidth: 1,
        borderColor: '#547654',
        borderRadius: 8,
        paddingVertical: 8,
        paddingHorizontal: 11,
        marginRight: 6,
        marginBottom: 6,
      }}
    >
      <Text style={{ color: '#31563d', fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export default function FieldVisualization({
  fieldId,
  height = 340,
  selectedZoneId: selectedFromParent,
  onSelectZone,
  place = 'crops',
}: {
  fieldId: number;
  height?: number;
  /** When set, the crops list below owns which zone is lit. */
  selectedZoneId?: string | null;
  onSelectZone?: (id: string | null) => void;
  /** Route that owns this view, so a hidden tab cannot keep a second 3D canvas. */
  place?: 'crops' | 'recommendations' | 'field';
}) {
  const { t } = useTranslation();
  const focused = useSceneActive(place);
  const [field, setField] = useState<FieldSceneData | null>(null);
  const [fieldType, setFieldType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sceneFailed, setSceneFailed] = useState(!supports3D());
  const [ownZoneId, setOwnZoneId] = useState<string | null>(null);
  const selectedZoneId = onSelectZone
    ? (selectedFromParent ?? null)
    : ownZoneId;
  const chooseZone = (id: string | null) => {
    if (onSelectZone) onSelectZone(id);
    else setOwnZoneId(id);
  };
  const [selectedPlant, setSelectedPlant] = useState<{
    zone: VisualZone;
    index: number;
  } | null>(null);
  const [angle, setAngle] = useState(Math.PI / 4);
  const [zoom, setZoom] = useState(1);
  const [wind, setWind] = useState(false);
  const [quality, setQuality] = useState<'low' | 'high'>(startingQuality);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setField(null);
    setFieldType(null);
    setSceneFailed(!supports3D());
    async function load() {
      try {
        const auth = await getAuth();
        if (!auth?.token) throw new Error('Not authenticated');
        const token = auth.token;
        const [detail, zones, assignments] = await Promise.all([
          getField(fieldId),
          getFieldZones(fieldId, token),
          getFieldCrops(0, 100, token, {
            field_id: fieldId,
            status: 'planted',
          }),
        ]);
        const cropIds = [
          ...new Set(assignments.map((entry) => String(entry.crop_id))),
        ];
        const crops = await Promise.all(
          cropIds.map((id) => getCropById(id, token)),
        );
        if (active) {
          setFieldType(detail.field_type ?? null);
          setField(adaptField(detail, zones, assignments, crops as Crop[]));
        }
      } catch (cause) {
        if (active)
          setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [fieldId, requestLanguage()]);

  const selectedZone = useMemo(
    () => field?.zones.find((zone) => zone.id === selectedZoneId),
    [field, selectedZoneId],
  );
  return (
    <View
      style={{
        width: '100%',
        backgroundColor: '#f4f4ed',
        borderRadius: 12,
        padding: 12,
        marginBottom: 20,
      }}
    >
      <Text
        style={{
          fontSize: 20,
          fontWeight: '700',
          color: '#31563d',
          marginBottom: 5,
        }}
      >
        {t('field3d.title')}
        {field?.name ? ` · ${field.name}` : ''}
      </Text>
      <Text
        style={{
          fontSize: 13,
          color: Colors.light.textMuted,
          marginBottom: 10,
        }}
      >
        {t('field3d.illustrative')}
      </Text>
      {loading && (
        <ActivityIndicator accessibilityLabel={t('field3d.loading')} />
      )}
      {error && (
        <Text style={{ color: '#a43e3e' }}>{t('field3d.loadError')}</Text>
      )}
      {!loading && !error && !field && (
        <Text testID="field3d-empty" style={{ color: Colors.light.textMuted }}>
          {t(
            fieldType === 'home_garden'
              ? 'field3d.homeGarden'
              : 'field3d.noGeometry',
          )}
        </Text>
      )}
      {field && (
        <>
          <View
            style={{
              height,
              overflow: 'hidden',
              borderRadius: 8,
              backgroundColor: '#e3e7d8',
            }}
          >
            {sceneFailed ? (
              <FieldFallback field={field} message={t('field3d.fallback')} />
            ) : focused ? (
              <SceneErrorBoundary onError={() => setSceneFailed(true)}>
                <FieldCanvas
                  field={field}
                  angle={angle}
                  zoom={zoom}
                  selectedZoneId={selectedZoneId}
                  onSelectZone={(zone) => {
                    chooseZone(zone.id);
                    setSelectedPlant(null);
                  }}
                  onSelectPlant={(zone, index) => {
                    chooseZone(zone.id);
                    setSelectedPlant({ zone, index });
                  }}
                  wind={wind}
                  quality={quality}
                  onSlow={() => setQuality('low')}
                />
              </SceneErrorBoundary>
            ) : (
              <View testID="field3d-paused" style={{ flex: 1 }} />
            )}
          </View>
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', paddingTop: 10 }}
          >
            <Button
              label={t('field3d.rotateLeft')}
              onPress={() => setAngle((value) => value - Math.PI / 8)}
            />
            <Button
              label={t('field3d.rotateRight')}
              onPress={() => setAngle((value) => value + Math.PI / 8)}
            />
            <Button
              label={t('field3d.zoomIn')}
              onPress={() => setZoom((value) => Math.min(4, value * 1.3))}
            />
            <Button
              label={t('field3d.zoomOut')}
              onPress={() => setZoom((value) => Math.max(0.35, value / 1.3))}
            />
            <Button
              label={`${t('field3d.wind')}: ${wind ? t('field3d.on') : t('field3d.off')}`}
              onPress={() => setWind((value) => !value)}
            />
            <Button
              label={`${t('field3d.quality')}: ${t(
                quality === 'high'
                  ? 'field3d.qualityHigh'
                  : 'field3d.qualityLow',
              )}`}
              onPress={() =>
                setQuality((value) => (value === 'high' ? 'low' : 'high'))
              }
            />
          </View>
          {selectedPlant && selectedZone && (
            <Text style={{ color: '#34433a', marginTop: 4 }}>
              {`${selectedZone.name}: ${selectedZone.cropName ?? t('field3d.unknown')} · ${t('field3d.plant')} ${selectedPlant.index + 1}`}
            </Text>
          )}
          <Text
            style={{
              color: Colors.light.textMuted,
              fontSize: 12,
              marginTop: 5,
            }}
          >
            {t('field3d.legend')}
          </Text>
        </>
      )}
    </View>
  );
}
