import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { styles as cardStyles } from '@/styles/sensor.styles';
import { twinStyles as styles } from '@/styles/digital-twin.styles';

import {
  GROWTH_STAGES,
  STAGE_COLORS,
  localToday,
  zoneGrowth,
  type ZoneGrowth,
} from './growth';
import {
  forecastTemperatures,
  twinDays,
  type TwinDayView,
} from './twinForecast';
import type { TwinZone } from './twinGeometry';
import { CROP_EMOJI, SUFFERING_STRESS, moistureColor } from './twinLook';
import { useTwinField } from './useTwinField';
import { useTwinForecast } from './useTwinForecast';

const NEUTRAL_DOT = '#B8BDB3';

function formatDate(iso: string, language?: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function minutesSince(iso: string, now = Date.now()) {
  const time = Date.parse(iso);
  return Number.isFinite(time)
    ? Math.max(0, Math.round((now - time) / 60_000))
    : null;
}

/**
 * The zones of the garden, under the crops map: crop, growth and soil moisture
 * of today. The 3D field stays on the dashboard.
 */
export function TwinZonesCard({
  fieldId,
  selectedZoneId,
  onSelectZone,
}: {
  fieldId: number;
  /** Shared with the 3D field above, so the same zone lights up there. */
  selectedZoneId?: string | null;
  onSelectZone?: (id: string | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage;
  const { state, retry } = useTwinField(fieldId);
  const [ownZoneId, setOwnZoneId] = useState<string | null>(null);
  const selectedId = onSelectZone ? (selectedZoneId ?? null) : ownZoneId;
  const chooseZone = (id: string | null) => {
    if (onSelectZone) onSelectZone(id);
    else setOwnZoneId(id);
  };
  const field = state.status === 'ready' ? state.field : null;
  const forecastState = useTwinForecast(field, language ?? 'es');
  const data = forecastState.status === 'ready' ? forecastState.data : null;
  const forecast = data?.forecast ?? null;
  const today = localToday();
  const day: TwinDayView | null = useMemo(
    () =>
      field ? twinDays(field, forecast, today, data?.live ?? null)[0] : null,
    [field, forecast, today, data],
  );
  const growth = useMemo(
    () =>
      Object.fromEntries(
        (field?.zones ?? []).map((zone) => [
          zone.id,
          zoneGrowth(zone, today, 0, forecastTemperatures(forecast)),
        ]),
      ),
    [field, forecast, today],
  );

  if (state.status === 'loading') {
    return (
      <View testID="twin-zones-loading" style={[cardStyles.card, styles.card]}>
        <ActivityIndicator color={Colors.light.primary} />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View testID="twin-zones-error" style={[cardStyles.card, styles.card]}>
        <Text style={styles.message}>{t('twin.error')}</Text>
        <Pressable
          testID="twin-zones-retry"
          accessibilityRole="button"
          onPress={retry}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>{t('twin.retry')}</Text>
        </Pressable>
      </View>
    );
  }
  if (!field) return null;

  const stageText = (zoneState: ZoneGrowth | null) => {
    if (!zoneState) return t('twin.emptyZone');
    if (zoneState.kind === 'noDate') return t('twin.noDate');
    if (zoneState.kind === 'planned')
      return zoneState.plantedAt
        ? t('twin.planned', { date: formatDate(zoneState.plantedAt, language) })
        : t('twin.plannedNoDate');
    return t('twin.stageWithPercent', {
      stage: t(`twin.stages.${zoneState.stage}`),
      percent: Math.round(Math.min(1, zoneState.progress) * 100),
    });
  };
  const zoneTitle = (zone: TwinZone) =>
    zone.cropName ? `${zone.name} · ${zone.cropName}` : zone.name;
  const suffers = (zone: TwinZone) =>
    growth[zone.id] != null &&
    growth[zone.id]?.kind !== 'planned' &&
    (day?.soil[zone.id]?.stress ?? 0) >= SUFFERING_STRESS;
  const selected = field.zones.find((zone) => zone.id === selectedId) ?? null;
  const selectedGrowth = selected ? (growth[selected.id] ?? null) : null;
  const selectedSoil = selected ? day?.soil[selected.id] : undefined;
  const reading = data?.reading ?? null;
  const readingAge = reading ? minutesSince(reading.measuredAt) : null;

  return (
    <View testID="twin-zones" style={[cardStyles.card, styles.card]}>
      {reading && (
        <Text testID="twin-reading" style={styles.statusText}>
          {t(reading.simulated ? 'twin.readingSimulated' : 'twin.reading', {
            percent: Math.round(reading.moisture),
            minutes: readingAge ?? '–',
          })}
        </Text>
      )}
      <View style={styles.zones}>
        {field.zones.map((zone) => {
          const zoneState = growth[zone.id] ?? null;
          const isSelected = zone.id === selectedId;
          const moisture = day?.soil[zone.id]?.moisture ?? null;
          return (
            <Pressable
              key={zone.id}
              testID={`twin-zone-${zone.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${zoneTitle(zone)}: ${stageText(zoneState)}`}
              onPress={() => chooseZone(isSelected ? null : zone.id)}
              style={[styles.zone, isSelected && styles.zoneSelected]}
            >
              <View style={styles.zoneTop}>
                <Text style={styles.zoneEmoji}>
                  {zone.cropKind ? CROP_EMOJI[zone.cropKind] : '▫️'}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.zoneName} numberOfLines={1}>
                    {zoneTitle(zone)}
                  </Text>
                  <View style={styles.zoneStageRow}>
                    <View
                      style={[
                        styles.dot,
                        {
                          backgroundColor:
                            zoneState?.kind === 'staged'
                              ? STAGE_COLORS[zoneState.stage]
                              : NEUTRAL_DOT,
                        },
                      ]}
                    />
                    <Text style={styles.zoneStage} numberOfLines={1}>
                      {stageText(zoneState)}
                    </Text>
                  </View>
                </View>
                {suffers(zone) && (
                  <View
                    testID={`twin-thirsty-${zone.id}`}
                    accessibilityLabel={t('twin.waterStress')}
                    style={styles.thirsty}
                  >
                    <Ionicons name="water-outline" size={14} color="#A4622E" />
                    <Text style={styles.thirstyText}>
                      {t('twin.thirstyShort')}
                    </Text>
                  </View>
                )}
              </View>
              {zoneState?.kind === 'staged' && (
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${Math.round(Math.min(1, zoneState.progress) * 100)}%`,
                        backgroundColor: STAGE_COLORS[zoneState.stage],
                      },
                    ]}
                  />
                </View>
              )}
              {moisture !== null && (
                <View style={styles.moistureRow}>
                  <Ionicons
                    name="water"
                    size={12}
                    color={moistureColor(moisture)}
                  />
                  <View
                    style={[styles.barTrack, { flex: 1, marginVertical: 0 }]}
                  >
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.round(Math.min(100, Math.max(0, ((moisture - 15) / 55) * 100)))}%`,
                          backgroundColor: moistureColor(moisture),
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.moistureValue}>
                    {`${Math.round(moisture)} %`}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      {selected && (
        <View testID="twin-detail" style={styles.detail}>
          <Text style={styles.detailTitle}>{zoneTitle(selected)}</Text>
          <Text style={styles.detailText}>{stageText(selectedGrowth)}</Text>
          {selectedGrowth?.kind === 'staged' && (
            <>
              <Text style={styles.detailText}>
                {t('twin.plantedOn', {
                  date: formatDate(selectedGrowth.plantedAt, language),
                })}
              </Text>
              <Text style={styles.detailText}>
                {t(
                  selectedGrowth.estimatedHarvest
                    ? 'twin.harvestEstimated'
                    : 'twin.harvestOn',
                  { date: formatDate(selectedGrowth.harvestAt, language) },
                )}
              </Text>
              {selectedGrowth.overdue && (
                <Text style={styles.warning}>{t('twin.overdue')}</Text>
              )}
            </>
          )}
          {selectedGrowth?.kind === 'noDate' && (
            <Text style={styles.detailText}>{t('twin.noDateHint')}</Text>
          )}
          {selectedSoil?.moisture != null && (
            <Text style={styles.detailText}>
              {t('twin.soilMoisture', {
                percent: Math.round(selectedSoil.moisture),
              })}
            </Text>
          )}
          {suffers(selected) && (
            <Text style={styles.warning}>{t('twin.waterStress')}</Text>
          )}
        </View>
      )}

      <View style={styles.legend} accessibilityLabel={t('twin.legend')}>
        {GROWTH_STAGES.map((stage) => (
          <View key={stage} style={styles.legendItem}>
            <View
              style={[styles.dot, { backgroundColor: STAGE_COLORS[stage] }]}
            />
            <Text style={styles.legendText}>{t(`twin.stages.${stage}`)}</Text>
          </View>
        ))}
        {forecast && (
          <View style={styles.legendItem}>
            <Ionicons name="water-outline" size={12} color="#A4622E" />
            <Text style={styles.legendText}>{t('twin.thirstyPlant')}</Text>
          </View>
        )}
      </View>
    </View>
  );
}
