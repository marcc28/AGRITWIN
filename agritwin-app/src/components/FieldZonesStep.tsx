import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import MapCanvas from './field-location/MapCanvas';
import type { MapPoint } from './field-location/types';
import { styles } from '../styles/create-field.styles';
import { Colors } from '../constants/theme';
import { validateFieldSection, type AreaUnit } from '../utils/fieldGeometry';
import { nextFieldSectionName } from '../utils/fieldSections';

export type FieldZoneDraft = { name: string; points: MapPoint[] };

type Props = {
  boundary: MapPoint[] | null;
  excludedZones: MapPoint[][];
  sections: FieldZoneDraft[];
  point: MapPoint | null;
  unit: AreaUnit;
  disabled?: boolean;
  onChange: (sections: FieldZoneDraft[]) => void;
};

export function FieldZonesStep({
  boundary,
  excludedZones,
  sections,
  point,
  disabled = false,
  onChange,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<MapPoint[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState('');
  const ready = (boundary?.length ?? 0) >= 3;

  function confirmZone() {
    if (!boundary || draft.length < 3) return;
    const others = sections
      .filter((_, index) => index !== editing)
      .map((section) => section.points);
    try {
      validateFieldSection(draft, boundary, excludedZones, others);
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : 'invalid';
      setError(
        t(
          code.startsWith('section')
            ? `settings.fieldPlanting.${code}`
            : `settings.createField.boundary.errors.${code}`,
        ),
      );
      return;
    }
    if (editing === null) {
      onChange([
        ...sections,
        {
          name: nextFieldSectionName(sections, (number) =>
            t('settings.fieldExtras.zoneName', { number }),
          ),
          points: draft,
        },
      ]);
    } else {
      onChange(
        sections.map((section, index) =>
          index === editing ? { ...section, points: draft } : section,
        ),
      );
    }
    setDraft([]);
    setEditing(null);
    setError('');
  }

  if (!ready || !boundary) {
    return (
      <View style={styles.card}>
        <Text style={styles.coordsHint}>
          {t('settings.fieldZones.needShape')}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.coordsHint}>{t('settings.fieldZones.hint')}</Text>
      <View style={{ height: 280, marginTop: 12 }}>
        <MapCanvas
          point={point}
          onSelect={() => undefined}
          boundary={draft}
          excludedZones={[]}
          sections={sections.map((section) => section.points)}
          contextBoundary={boundary}
          contextExcludedZones={excludedZones}
          sectionMode
          onBoundaryChange={disabled ? undefined : setDraft}
        />
      </View>
      <Text style={styles.coords}>
        {t('settings.fieldZones.corners', { count: draft.length })}
      </Text>
      {error ? (
        <Text
          accessibilityRole="alert"
          style={{ color: Colors.light.dangerText }}
        >
          {error}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={disabled || draft.length < 3}
        onPress={confirmZone}
        style={[styles.primaryButton, draft.length < 3 && { opacity: 0.5 }]}
      >
        <Text style={styles.primaryText}>
          {t(
            editing === null
              ? 'settings.fieldZones.confirm'
              : 'settings.fieldZones.save',
          )}
        </Text>
      </Pressable>
      {sections.length === 0 ? (
        <Text style={styles.coordsHint}>{t('settings.fieldZones.empty')}</Text>
      ) : (
        sections.map((section, index) => (
          <View key={`${section.name}-${index}`} style={styles.chipRow}>
            <Text style={styles.boundaryTitle}>{section.name}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('settings.fieldExtras.editZone', {
                name: section.name,
              })}
              style={styles.boundaryButton}
              disabled={disabled}
              onPress={() => {
                setEditing(index);
                setDraft(section.points);
                setError('');
              }}
            >
              <Text>
                {t('settings.fieldExtras.editZone', { name: section.name })}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('settings.fieldExtras.deleteZone', {
                name: section.name,
              })}
              style={styles.boundaryButton}
              disabled={disabled}
              onPress={() => {
                onChange(sections.filter((_, item) => item !== index));
                if (editing === index) {
                  setEditing(null);
                  setDraft([]);
                } else if (editing !== null && editing > index) {
                  setEditing(editing - 1);
                }
                setError('');
              }}
            >
              <Text>
                {t('settings.fieldExtras.deleteZone', { name: section.name })}
              </Text>
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
}
