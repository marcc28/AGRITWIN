import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { FieldCrop, FieldZone } from '../services/api_fieldCrops';
import { getFieldCropsStyles } from '@/styles/fieldcrops.styles';
import { FieldCropDetails } from './FieldCropDetails';
import { ZoneCropEditor } from './ZoneCropEditor';

type CardState = {
  status: 'loading' | 'success' | 'error';
  data: FieldCrop[];
  error?: string;
};

type ZonesState = {
  status: 'loading' | 'success' | 'error';
  data: FieldZone[];
  error?: string;
};

type Props = {
  state: CardState;
  zonesState?: ZonesState;
  fieldName?: string;
  onRetry: () => void;
  onAdd: () => void;
  onEdit?: () => void;
  addDisabled?: boolean;
  loadingMore?: boolean;
  showAddAction?: boolean;
  showEditAction?: boolean;
  onDeleteZone?: (zone: FieldZone) => void;
  /** Edit each zone here, instead of opening another screen. */
  editable?: boolean;
  fieldId?: number;
  onCropsChanged?: () => void;
};

function CardHeaderActions({
  styles,
  showEditAction,
  onEdit,
  showAddAction,
  onAdd,
  addDisabled,
}: {
  styles: ReturnType<typeof getFieldCropsStyles>;
  showEditAction: boolean;
  onEdit?: () => void;
  showAddAction: boolean;
  onAdd: () => void;
  addDisabled: boolean;
}) {
  const { t } = useTranslation();
  const canEdit = showEditAction && onEdit !== undefined;

  return (
    <View style={styles.headerActions}>
      {canEdit ? (
        <Pressable
          onPress={onEdit}
          disabled={addDisabled}
          style={styles.headerActionButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('settings.manageCrops.editCrops')}
        >
          <Ionicons name="create-outline" size={25} color="#3D8B55" />
        </Pressable>
      ) : null}
      {showAddAction ? (
        <Pressable
          onPress={onAdd}
          disabled={addDisabled}
          style={styles.addButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('settings.manageCrops.addCrop')}
        >
          <Image
            source={require('@assets/images/add_circle.png')}
            style={styles.addIcon}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

function ZoneMapPreview({
  zone,
  fieldName,
  styles,
}: {
  zone: FieldZone;
  fieldName: string;
  styles: ReturnType<typeof getFieldCropsStyles>;
}) {
  const { t } = useTranslation();
  const points = zone.points.filter(
    (point) => Number.isFinite(point.lat) && Number.isFinite(point.lon),
  );

  if (points.length < 3) {
    return (
      <View style={[styles.zoneMap, styles.zoneMapEmpty]}>
        <Ionicons name="map-outline" size={32} color="#3D8B55" />
        <Text style={styles.zoneMapEmptyText}>
          {t('fieldCrops.noPerimeter')}
        </Text>
      </View>
    );
  }

  const minLat = Math.min(...points.map((point) => point.lat));
  const maxLat = Math.max(...points.map((point) => point.lat));
  const minLon = Math.min(...points.map((point) => point.lon));
  const maxLon = Math.max(...points.map((point) => point.lon));
  const latRange = maxLat - minLat || 0.000001;
  const lonRange = maxLon - minLon || 0.000001;
  const projected = points.map((point) => ({
    x: 24 + ((point.lon - minLon) / lonRange) * 312,
    y: 24 + ((maxLat - point.lat) / latRange) * 152,
  }));
  const polygonPoints = projected.map(({ x, y }) => `${x},${y}`).join(' ');

  return (
    <View style={styles.zoneMapBlock}>
      <View style={styles.zoneMap}>
        <Svg width="100%" height="100%" viewBox="0 0 360 200">
          <Polygon
            points={polygonPoints}
            fill="rgba(89, 151, 105, 0.38)"
            stroke="#357D4B"
            strokeWidth={3}
            strokeLinejoin="round"
          />
          {projected.map((point, index) => (
            <Circle
              key={`${index}-${point.x}-${point.y}`}
              cx={point.x}
              cy={point.y}
              r={4}
              fill="#FFFFFF"
              stroke="#357D4B"
              strokeWidth={2}
            />
          ))}
        </Svg>
        <View style={styles.zoneMapFieldBadge}>
          <Text style={styles.zoneMapFieldBadgeText} numberOfLines={1}>
            {fieldName}
          </Text>
        </View>
      </View>
      <Text style={styles.zoneMapCaption}>
        {t('fieldCrops.perimeterPoints', { count: points.length })}
      </Text>
    </View>
  );
}

export function FieldCropsCard({
  state,
  zonesState,
  fieldName = '',
  onRetry,
  onAdd,
  onEdit,
  addDisabled = false,
  loadingMore = false,
  showAddAction = true,
  showEditAction = true,
  onDeleteZone,
  editable = false,
  fieldId,
  onCropsChanged,
}: Props) {
  const { t, i18n } = useTranslation();
  const dimensions = useWindowDimensions();
  const [expandedZones, setExpandedZones] = useState<Set<number> | null>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const availableWidth = Math.max(320, dimensions.width - 32);
  const styles = getFieldCropsStyles(
    availableWidth,
    dimensions.height,
    cardWidth,
  );

  function handleCardLayout(event: LayoutChangeEvent) {
    const next = Math.round(event.nativeEvent.layout.width);
    setCardWidth((current) => (current === next ? current : next));
  }
  const groupedByZone = zonesState !== undefined;
  const resolvedZonesState =
    zonesState ?? ({ status: 'success', data: [] } as const);
  const zones = resolvedZonesState.data;
  const loading =
    state.status === 'loading' || resolvedZonesState.status === 'loading';
  const error =
    state.status === 'error'
      ? state.error
      : resolvedZonesState.status === 'error'
        ? resolvedZonesState.error
        : undefined;
  const hasError =
    state.status === 'error' || resolvedZonesState.status === 'error';

  function toggleZone(zoneId: number) {
    setExpandedZones((current) => {
      const next = current ?? new Set(zones.length > 0 ? [zones[0].id] : []);
      const updated = new Set(next);
      if (updated.has(zoneId)) updated.delete(zoneId);
      else updated.add(zoneId);
      return updated;
    });
  }

  function openRecommendations(zone: FieldZone) {
    router.push({
      pathname: '/recommendations/[fieldId]',
      params: {
        fieldId: String(zone.field_id),
        fieldName,
        zoneId: String(zone.id),
        zoneName: zone.name,
      },
    } as unknown as Href);
  }

  function openCropRecommendations(crop: FieldCrop) {
    router.push({
      pathname: '/recommendations/[fieldId]',
      params: {
        fieldId: String(crop.field_id),
        fieldName: crop.field_name,
      },
    } as unknown as Href);
  }

  function formatDate(value?: string | null) {
    if (!value) return t('fieldCrops.noDate');
    return new Date(`${value}T00:00:00`).toLocaleDateString(
      i18n.resolvedLanguage,
    );
  }

  return (
    <View style={styles.card} onLayout={handleCardLayout}>
      <View style={styles.titleRow}>
        <View style={styles.zoneCardHeading}>
          <Text style={styles.fieldEyebrow}>{fieldName}</Text>
          <Text style={styles.title}>{t('fieldCrops.title')}</Text>
        </View>
        <CardHeaderActions
          styles={styles}
          showEditAction={showEditAction}
          onEdit={onEdit}
          showAddAction={showAddAction}
          onAdd={onAdd}
          addDisabled={addDisabled}
        />
      </View>

      {groupedByZone ? (
        <View style={styles.zonesHeading}>
          <View style={styles.zonesHeadingCopy}>
            <Text style={styles.zonesTitle}>{t('fieldCrops.byZoneTitle')}</Text>
            <Text style={styles.zonesSubtitle}>
              {t('fieldCrops.byZoneDescription')}
            </Text>
          </View>
          {resolvedZonesState.status === 'success' ? (
            <Text style={styles.zoneCount} numberOfLines={1}>
              {t('fieldCrops.zoneCount', { count: zones.length })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {loading ? <ActivityIndicator size="small" color="#3D8B55" /> : null}

      {hasError ? (
        <View>
          <Text style={styles.errorText}>
            {error || t('fieldCrops.loadError')}
          </Text>
          <Pressable onPress={onRetry} style={styles.retryButton}>
            <Text style={styles.retryText}>{t('fieldCrops.retry')}</Text>
          </Pressable>
        </View>
      ) : null}

      {!loading && !error && !groupedByZone ? (
        <View style={styles.cropsGrid}>
          {state.data.length === 0 ? (
            <Text style={styles.emptyText}>{t('fieldCrops.empty')}</Text>
          ) : (
            state.data.map((crop) => (
              <FieldCropDetails
                key={crop.id}
                crop={crop}
                availableWidth={availableWidth}
                action={
                  <Pressable
                    onPress={() => openCropRecommendations(crop)}
                    style={styles.targetButton}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={t('recommendations.open')}
                  >
                    <Text style={styles.targetButtonText}>
                      {t('recommendations.view')}
                    </Text>
                  </Pressable>
                }
              />
            ))
          )}
        </View>
      ) : null}

      {!loading && !error && groupedByZone ? (
        zones.length === 0 ? (
          <Text style={styles.emptyText}>{t('fieldCrops.noZones')}</Text>
        ) : (
          zones.map((zone) => {
            const isExpanded =
              expandedZones === null
                ? zone.id === zones[0].id
                : expandedZones.has(zone.id);
            const crop = state.data.find(
              (item) => String(item.zone_id) === String(zone.id),
            );

            return (
              <View key={zone.id} style={styles.zoneCard}>
                <View style={styles.zoneHeader}>
                  <Pressable
                    onPress={() => toggleZone(zone.id)}
                    style={styles.zoneHeaderToggle}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isExpanded }}
                  >
                    <View style={styles.zoneIconWrap}>
                      <Ionicons name="map-outline" size={22} color="#27834D" />
                    </View>
                    <View style={styles.zoneHeadingText}>
                      <Text style={styles.zoneName} numberOfLines={1}>
                        {zone.is_virtual
                          ? t('fieldCrops.wholeField')
                          : zone.name}
                      </Text>
                      <Text style={styles.zoneMeta}>
                        {t('fieldCrops.zoneMeta', {
                          name: zone.name,
                          count: zone.points.length,
                        })}
                      </Text>
                    </View>
                    {zone.is_virtual ? (
                      <View style={styles.virtualBadge}>
                        <Text style={styles.virtualBadgeText}>
                          {t('fieldCrops.virtual')}
                        </Text>
                      </View>
                    ) : null}
                    <View style={styles.zoneChevron}>
                      <Ionicons
                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color="#69736C"
                      />
                    </View>
                  </Pressable>
                  {onDeleteZone && !zone.is_virtual ? (
                    <Pressable
                      onPress={() => onDeleteZone(zone)}
                      style={styles.zoneDeleteButton}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={t('settings.fieldExtras.deleteZone', {
                        name: zone.name,
                      })}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={19}
                        color="#B02A37"
                      />
                    </Pressable>
                  ) : null}
                </View>

                {isExpanded ? (
                  <View style={styles.zoneBody}>
                    <View style={styles.zoneMapColumn}>
                      <ZoneMapPreview
                        zone={zone}
                        fieldName={fieldName}
                        styles={styles}
                      />
                    </View>
                    <View style={styles.zoneCropColumn}>
                      {editable && fieldId != null && onCropsChanged ? (
                        <ZoneCropEditor
                          fieldId={fieldId}
                          zoneId={zone.id}
                          crop={crop ?? null}
                          onChanged={onCropsChanged}
                        />
                      ) : crop ? (
                        <>
                          <View style={styles.cropStateRow}>
                            <Text style={styles.cropEyebrow}>
                              {t('fieldCrops.activeCrop')}
                            </Text>
                            <View style={styles.cropStatusBadge}>
                              <Text style={styles.cropStatusBadgeText}>
                                {t(`fieldCrops.statuses.${crop.status}`, {
                                  defaultValue: crop.status,
                                })}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.zoneCropName}>
                            {crop.crop_name ??
                              t('fieldCrops.crop', { id: crop.crop_id })}
                          </Text>
                          <View style={styles.cropMetaRow}>
                            <View style={styles.cropMetaTile}>
                              <Text style={styles.cropMetaLabel}>
                                {t('fieldCrops.planted')}
                              </Text>
                              <Text style={styles.cropMetaValue}>
                                {formatDate(crop.planted_at)}
                              </Text>
                            </View>
                            <View style={styles.cropMetaTile}>
                              <Text style={styles.cropMetaLabel}>
                                {t('fieldCrops.zoneLabel')}
                              </Text>
                              <Text style={styles.cropMetaValue}>
                                {zone.is_virtual
                                  ? t('fieldCrops.wholeField')
                                  : zone.name}
                              </Text>
                            </View>
                          </View>
                        </>
                      ) : (
                        <Text style={styles.zoneEmptyCrop}>
                          {t('fieldCrops.empty')}
                        </Text>
                      )}

                      <Pressable
                        onPress={() => openRecommendations(zone)}
                        style={styles.zoneRecommendationsButton}
                        accessibilityRole="button"
                      >
                        <Text style={styles.zoneRecommendationsText}>
                          {t('fieldCrops.viewRecommendations')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })
        )
      ) : null}

      {state.status === 'success' && loadingMore ? (
        <ActivityIndicator
          style={styles.loadMoreIndicator}
          size="small"
          color="#3D8B55"
        />
      ) : null}
    </View>
  );
}
