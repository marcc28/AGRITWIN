import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { ReadingChart } from '@/components/ReadingChart';
import {
  MEASURES,
  formatDateTime,
  formatValue,
  getMeasureValue,
  type MeasureKey,
} from '@/constants/measures';
import { Colors } from '@/constants/theme';
import type { Dashboard, Reading } from '@/services/api';
import { styles } from '@/styles/sensor.styles';

type Props = Readonly<{
  visible: boolean;
  dashboard: Dashboard;
  latest: Reading;
  onClose: () => void;
  asScreen?: boolean;
}>;

const SOIL_DRY_THRESHOLD = 35;
const CHART_WIDTH = 240;

export function SensorModal({
  visible,
  dashboard,
  latest,
  onClose,
  asScreen = false,
}: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n?.resolvedLanguage || i18n?.language || 'en';
  // The field has no real board yet: the readings come from the simulated device.
  const simulated = dashboard.simulated === true;
  const [selectedKey, setSelectedKey] = useState<MeasureKey>('temperature');
  const [chartWidth, setChartWidth] = useState(CHART_WIDTH);

  const measure =
    MEASURES.find((item) => item.key === selectedKey) ?? MEASURES[0];
  const values = dashboard.history.map((reading) =>
    getMeasureValue(reading, measure),
  );
  const latestValue = getMeasureValue(latest, measure);
  const max = values.length > 0 ? Math.max(...values) : latestValue;
  const min = values.length > 0 ? Math.min(...values) : latestValue;
  const first = dashboard.history[0] ?? latest;
  const soilDry = latest.soil_humidity < SOIL_DRY_THRESHOLD;

  // Subtitle under the field name: simulated data, one sensor or the average of several.
  let subtitle = t('readings.subtitleField', {
    count: dashboard.device_ids.length,
  });
  if (simulated) {
    subtitle = t('simulatedData.badge');
  } else if (dashboard.device_ids.length === 1) {
    subtitle = t('readings.subtitleSensor', {
      id: dashboard.device_ids[0],
    });
  }

  const body = (
    <>
      <View style={styles.modalHeader}>
        <View>
          <Text style={styles.modalTitle}>{dashboard.field_name}</Text>
          <Text style={styles.cardSubtitle}>{subtitle}</Text>
        </View>
        {asScreen ? null : (
          <Pressable style={styles.closeButton} onPress={onClose}>
            <Ionicons name="close" size={18} color={Colors.light.text} />
          </Pressable>
        )}
      </View>

      {simulated ? (
        <View testID="sensor-modal-simulated" style={styles.simulatedNotice}>
          <Ionicons
            name="flask-outline"
            size={18}
            color={Colors.light.primaryDark}
          />
          <Text style={styles.simulatedNoticeText}>
            {t('simulatedData.dataNotice')}
          </Text>
        </View>
      ) : null}

      <View style={styles.hero}>
        <View style={styles.heroLeft}>
          <Ionicons
            name={measure.icon}
            size={36}
            color={Colors.light.primaryDark}
          />
          <View style={styles.heroValueBox}>
            <Text
              style={styles.heroValue}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
            >
              {formatValue(getMeasureValue(latest, measure), measure, language)}{' '}
              {measure.unit}
            </Text>
            <Text style={styles.heroLabel}>
              {t(`readings.measures.${measure.key}.label`)}
            </Text>
          </View>
        </View>
        <View style={styles.heroRight}>
          <Text style={styles.heroSmall}>{t('readings.latest')}</Text>
          <Text style={styles.heroStrong}>
            {t('readings.maxMin', {
              max: formatValue(max, measure, language),
              min: formatValue(min, measure, language),
            })}
          </Text>
          <Text style={styles.heroSmall}>
            {formatDateTime(latest.timestamp, language)}
          </Text>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{t('readings.evolution')}</Text>
        <Text style={styles.sectionHint}>
          {t('readings.recent', { count: dashboard.history.length })}
        </Text>
      </View>
      <View
        onLayout={(event) => {
          const next = Math.floor(event.nativeEvent.layout.width);
          if (next > 0 && next !== chartWidth) {
            setChartWidth(next);
          }
        }}
      >
        <ReadingChart
          history={dashboard.history}
          getValue={(reading) => getMeasureValue(reading, measure)}
          width={chartWidth}
        />
      </View>

      <View style={styles.grid}>
        {MEASURES.map((item) => {
          const selected = item.key === measure.key;
          return (
            <Pressable
              key={item.key}
              style={[styles.gridItem, selected && styles.gridItemSelected]}
              onPress={() => setSelectedKey(item.key)}
            >
              <View style={styles.gridItemHeader}>
                <Ionicons
                  name={item.icon}
                  size={16}
                  color={Colors.light.primaryDark}
                />
                <Text style={styles.gridLabel}>
                  {t(`readings.measures.${item.key}.label`)}
                </Text>
              </View>
              <Text
                style={styles.gridValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
              >
                {formatValue(getMeasureValue(latest, item), item, language)}{' '}
                {item.unit}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.rangeRow}>
        <View style={styles.rangeItem}>
          <Ionicons
            name="time-outline"
            size={14}
            color={Colors.light.textSecondary}
          />
          <Text style={styles.rangeText}>
            {t('readings.first', {
              time: formatDateTime(first.timestamp, language),
            })}
          </Text>
        </View>
        <View style={styles.rangeItem}>
          <Ionicons
            name="time-outline"
            size={14}
            color={Colors.light.textSecondary}
          />
          <Text style={styles.rangeText}>
            {t('readings.last', {
              time: formatDateTime(latest.timestamp, language),
            })}
          </Text>
        </View>
      </View>

      <View style={styles.tip}>
        <Ionicons
          name="leaf-outline"
          size={16}
          color={Colors.light.successText}
        />
        <View style={styles.tipTextBox}>
          <Text style={styles.tipTitle}>
            {soilDry ? t('readings.soilDry') : t('readings.soilOk')}
          </Text>
          <Text style={styles.tipText}>
            {soilDry ? t('readings.soilDryAdvice') : t('readings.soilOkAdvice')}
          </Text>
        </View>
      </View>

      <Text style={styles.footnote}>
        {simulated ? (
          t('simulatedData.footnote')
        ) : (
          <>
            {dashboard.device_ids.length === 1
              ? t('readings.realOne', { id: dashboard.device_ids[0] })
              : t('readings.realMany', {
                  count: dashboard.device_ids.length,
                })}{' '}
            {t('readings.noWeather')}
          </>
        )}
      </Text>
    </>
  );

  if (asScreen) {
    return (
      <ScrollView
        style={styles.pageScroll}
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.pageCard}>{body}</View>
      </ScrollView>
    );
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.modal}>
          <ScrollView showsVerticalScrollIndicator={false}>{body}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}
