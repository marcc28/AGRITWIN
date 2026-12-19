import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { WaterSimulation } from '@/services/api_waterQuestion';
import { dayStyles as styles, THIRST_LOOK } from '@/styles/garden-chat.styles';
import {
  simulatedDates,
  zoneDayStatuses,
  type ZoneDayStatus,
} from '@/utils/whatIfTwin';

function formatMm(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function ZoneRow({
  zone,
  estimated,
}: {
  zone: ZoneDayStatus;
  estimated: boolean;
}) {
  const { t } = useTranslation();
  const look = THIRST_LOOK[zone.thirst];
  const moisture = Math.max(0, Math.min(100, zone.soilMoisturePercent));

  return (
    <View testID={`scenario-zone-${zone.zoneId}`} style={styles.zone}>
      <View style={styles.zoneHeader}>
        <Text style={styles.zoneName} numberOfLines={1}>
          {zone.zoneName} · {zone.cropName}
        </Text>
        <View
          style={[
            styles.badge,
            { backgroundColor: look.background, borderColor: look.border },
          ]}
        >
          <Text style={[styles.badgeText, { color: look.text }]}>
            {t(`gardenChat.day.thirst.${zone.thirst}`)}
          </Text>
        </View>
      </View>

      <View style={styles.moistureRow}>
        <Text style={styles.label}>{t('gardenChat.day.moisture')}</Text>
        <View style={styles.bar}>
          <View
            testID={`scenario-zone-${zone.zoneId}-bar`}
            style={[
              styles.barFill,
              { width: `${moisture}%`, backgroundColor: look.bar },
            ]}
          />
        </View>
        <Text style={styles.value}>{formatMm(zone.soilMoisturePercent)}%</Text>
      </View>

      {zone.startMoisturePercent !== null && (
        <Text testID={`scenario-zone-${zone.zoneId}-now`} style={styles.detail}>
          {t(estimated ? 'gardenChat.day.nowEstimated' : 'gardenChat.day.now', {
            now: formatMm(zone.startMoisturePercent),
            end: formatMm(zone.soilMoisturePercent),
          })}
        </Text>
      )}

      {(zone.thirstyDays > 1 || zone.rainMm > 0 || zone.irrigationMm > 0) && (
        <Text style={styles.detail}>
          {[
            zone.thirstyDays > 1 &&
              t('gardenChat.day.thirstyDays', { days: zone.thirstyDays }),
            zone.rainMm > 0 &&
              t('gardenChat.day.rain', { mm: formatMm(zone.rainMm) }),
            zone.irrigationMm > 0 &&
              t('gardenChat.day.irrigation', {
                mm: formatMm(zone.irrigationMm),
              }),
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      )}
    </View>
  );
}

/**
 * What happens to every zone on the day shown on the 3D twin: soil
 * moisture, how thirsty the plants are and the water of the day.
 */
export default function ScenarioDayPanel({
  simulation,
  offset,
}: {
  simulation: WaterSimulation | null | undefined;
  offset: number;
}) {
  const { t, i18n } = useTranslation();
  const zones = zoneDayStatuses(simulation, offset);
  const date = simulatedDates(simulation)[offset];
  if (zones.length === 0 || !date) return null;

  const shownDate = new Date(`${date}T12:00:00`).toLocaleDateString(
    i18n?.resolvedLanguage ?? i18n?.language,
    { weekday: 'short', day: 'numeric', month: 'short' },
  );

  return (
    <View testID="scenario-day-panel" style={styles.panel}>
      <Text style={styles.title}>
        {t('gardenChat.day.title', { day: offset + 1, date: shownDate })}
      </Text>
      <Text style={styles.detail}>{t('gardenChat.day.endOfDay')}</Text>
      {zones.map((zone) => (
        <ZoneRow
          key={zone.zoneId}
          zone={zone}
          estimated={simulation?.simulated_data ?? false}
        />
      ))}
    </View>
  );
}
