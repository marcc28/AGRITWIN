import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { WeatherAlertBanner } from '@/components/WeatherAlerts';
import { WeatherCard } from '@/components/WeatherCard';
import { FieldDevicesCard } from '@/components/FieldDevicesCard';

import { WeatherAlert } from '@/services/api';
import { activeAlerts } from '@/constants/weather';
import { Colors } from '@/constants/theme';
import { useCurrentField } from '@/hooks/use-current-field';
import { useFieldWeather } from '@/hooks/use-field-weather';
import { useFieldDevices } from '@/hooks/use-field-devices';
import { getSeenAlerts, markAlertSeen } from '@/services/seenWeatherAlerts';
import { createAddCropHandler } from '@/services/fieldCropNavigation';
import { useWeatherAlertsEnabled } from '@/hooks/use-weather-alerts-enabled';
import { isoDate } from '@/utils/tasks';

import { styles } from '@/styles/home.styles';
import { DASHBOARD_PHONE, getPageFrame } from '@/styles/responsive';

export default function HomeScreen() {
  const { i18n, t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const frame = getPageFrame(width, height, DASHBOARD_PHONE);

  const field = useCurrentField();

  const { state, retry } = useFieldWeather(field?.id ?? null, i18n.language);
  const alertsEnabled = useWeatherAlertsEnabled();
  const [seenAlerts, setSeenAlerts] = useState<string[] | null>(null);

  useEffect(() => {
    let active = true;
    void getSeenAlerts().then((seen) => {
      if (active) {
        setSeenAlerts(seen);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const devices = useFieldDevices(field ? field.id : null);

  const openAddCrop = createAddCropHandler(field, router.push);

  const weather =
    field === undefined ? ({ status: 'loading' } as const) : state;

  const today = new Date()
    .toLocaleDateString(i18n.resolvedLanguage, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .toUpperCase();

  function openField() {
    if (field) {
      router.push({
        pathname: '/field-detail',
        params: { id: String(field.id) },
      });
    }
  }

  function openWeather() {
    if (field) {
      router.push({
        pathname: '/weather',
        params: { id: String(field.id) },
      });
    }
  }

  function openTodayTasks() {
    router.push({
      pathname: '/task-day',
      params: { date: isoDate(new Date()) },
    });
  }

  const queue: { key: string; alert: WeatherAlert; now: boolean }[] = [];
  if (alertsEnabled && weather.status === 'ready') {
    const { currentAlerts, alerts } = activeAlerts(weather.weather);
    currentAlerts.forEach((alert) =>
      queue.push({
        key: `${field?.id}:now:${alert.type}:${alert.day}`,
        alert,
        now: true,
      }),
    );
    alerts.forEach((alert) =>
      queue.push({
        key: `${field?.id}:${alert.type}:${alert.starts_at ?? alert.day}`,
        alert,
        now: false,
      }),
    );
  }
  const pending =
    seenAlerts === null
      ? []
      : queue.filter((item) => !seenAlerts.includes(item.key));
  const next = pending[0];

  function closeAlert() {
    if (next) {
      const { key } = next;
      setSeenAlerts((seen) => [...(seen ?? []), key]);
      void markAlertSeen(key);
    }
  }

  function openAlert() {
    closeAlert();
    openWeather();
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: frame.horizontalInset },
        ]}
      >
        <View
          testID="home-screen"
          style={[styles.content, { maxWidth: frame.maxWidth }]}
        >
          <Text style={styles.date}>{today}</Text>

          <Text style={styles.title}>
            {t('home.titleFirst')}
            {'\n'}
            {t('home.titleSecond')}
          </Text>

          <Text style={styles.subtitle}>{t('home.subtitle')}</Text>

          {field ? (
            <>
              <Text testID="home-working-on" style={styles.workingOn}>
                {t('home.workingOn')}{' '}
                <Text style={styles.workingOnName}>{field.name}</Text>
              </Text>

              <FieldDevicesCard
                state={devices.state}
                onPress={openField}
                onRetry={devices.retry}
              />
            </>
          ) : null}

          <WeatherCard state={weather} onPress={openWeather} onRetry={retry} />

          <View style={styles.dashboardActions}>
            <Pressable
              testID="home-today-tasks"
              accessibilityRole="button"
              onPress={openTodayTasks}
              style={({ pressed }) => [
                styles.dashboardAction,
                pressed && styles.dashboardActionPressed,
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={22}
                color={Colors.light.primaryDark}
              />
              <View style={styles.dashboardActionCopy}>
                <Text style={styles.dashboardActionTitle}>
                  {t('home.todayTasks')}
                </Text>
                <Text style={styles.dashboardActionHint}>
                  {t('home.todayTasksHint')}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={Colors.light.textMuted}
              />
            </Pressable>

            <Pressable
              testID="home-add-crop"
              accessibilityRole="button"
              onPress={openAddCrop}
              disabled={!field}
              style={({ pressed }) => [
                styles.dashboardAction,
                !field && styles.dashboardActionDisabled,
                pressed && field && styles.dashboardActionPressed,
              ]}
            >
              <Ionicons
                name="leaf-outline"
                size={22}
                color={Colors.light.primaryDark}
              />
              <View style={styles.dashboardActionCopy}>
                <Text style={styles.dashboardActionTitle}>
                  {t('home.addCrop')}
                </Text>
                <Text style={styles.dashboardActionHint}>
                  {t('home.addCropHint')}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={Colors.light.textMuted}
              />
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {next ? (
        <WeatherAlertBanner
          key={next.key}
          alert={next.alert}
          now={next.now}
          position={queue.length - pending.length + 1}
          total={queue.length}
          onOpen={openAlert}
          onClose={closeAlert}
        />
      ) : null}
    </View>
  );
}
