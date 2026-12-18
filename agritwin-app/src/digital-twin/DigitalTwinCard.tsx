import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import { useSceneActive, type ScenePlace } from '@/hooks/use-scene-active';
import { startingQuality } from '@/field-visualization/sceneLimits';
import { styles as cardStyles } from '@/styles/sensor.styles';
import { twinStyles as styles } from '@/styles/digital-twin.styles';

import canRender3D from './canRender3D';
import { localToday, zoneGrowth } from './growth';
import TwinCanvas from './TwinCanvas';
import {
  TIMELINE_DAYS,
  forecastTemperatures,
  twinDays,
  type TwinDayView,
} from './twinForecast';
import type { TwinField } from './twinGeometry';
import { SKY_ICON } from './twinLook';
import { useTwinField } from './useTwinField';
import { useTwinForecast } from './useTwinForecast';

const LAST_DAY = TIMELINE_DAYS - 1;
/** How long each forecast day stays on screen before the next one. */
const PLAY_STEP_MS = 5000;
/** The what-if answer (#393) plays up to 16 days, so its days pass faster. */
const SCENARIO_STEP_MS = 1800;
const CARD_ASPECT = 0.75;
const START_ZOOM = 1.15;

// The camera frames the field for a landscape card; a tall stage needs to step back.
function portraitFit(width: number, height: number): number {
  const aspect = height / Math.max(1, width);
  return aspect <= CARD_ASPECT ? 1 : Math.pow(CARD_ASPECT / aspect, 0.7);
}

type IconName = keyof typeof Ionicons.glyphMap;

class SceneBoundary extends Component<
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

function formatShortDate(iso: string, language?: string) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(language, {
    day: 'numeric',
    month: 'short',
  });
}

function skyIcon(day: TwinDayView | null): {
  name: IconName;
  color: string;
} | null {
  const sky = day?.scene?.sky ?? day?.weather?.sky;
  if (!sky) return null;
  const icon = SKY_ICON[sky];
  return {
    name: (day?.scene?.night ? icon.night : icon.day) as IconName,
    color: icon.color,
  };
}

function ControlButton({
  icon,
  label,
  onPress,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.control}
    >
      <Ionicons name={icon} size={18} color={Colors.light.primaryDark} />
    </Pressable>
  );
}

/** Hoy, +1, +2, +3: drag along the track or tap a day card. */
function DayTimeline({
  days,
  value,
  onChange,
  dayLabel,
  language,
  label,
}: {
  days: TwinDayView[];
  value: number;
  onChange: (offset: number) => void;
  dayLabel: (offset: number) => string;
  language?: string;
  label: string;
}) {
  const [width, setWidth] = useState(0);
  // The what-if simulation plays up to 16 days, the forecast 4.
  const count = Math.max(TIMELINE_DAYS, days.length);
  const lastDay = count - 1;
  // With many days only some dates fit under the track.
  const dateEvery = Math.ceil(count / TIMELINE_DAYS);
  const pick = (event: GestureResponderEvent) => {
    if (!width) return;
    const offset = Math.round(
      (event.nativeEvent.locationX / width) * count - 0.5,
    );
    onChange(Math.min(lastDay, Math.max(0, offset)));
  };
  const share = 100 / count;
  return (
    <View style={styles.timelineDays}>
      <View
        testID="twin-timeline"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min: 0,
          max: lastDay,
          now: value,
          text: dayLabel(value),
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) =>
          onChange(
            Math.min(
              lastDay,
              Math.max(
                0,
                value + (event.nativeEvent.actionName === 'increment' ? 1 : -1),
              ),
            ),
          )
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}
        style={styles.track}
      >
        <View
          pointerEvents="none"
          style={[
            styles.trackLine,
            { left: `${share / 2}%`, right: `${share / 2}%` },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.trackFill,
            { left: `${share / 2}%`, width: `${value * share}%` },
          ]}
        />
        {days.map((day) => (
          <View
            key={day.offset}
            pointerEvents="none"
            style={[
              styles.trackStop,
              { left: `${(day.offset + 0.5) * share}%` },
              day.offset <= value && styles.trackStopDone,
              day.offset === value && styles.trackKnob,
            ]}
          />
        ))}
      </View>
      <View style={styles.dayDates}>
        {days.map((day) => {
          const selected = day.offset === value;
          const dated =
            selected || day.offset % dateEvery === 0 || day.offset === lastDay;
          return (
            <Pressable
              key={day.offset}
              testID={`twin-day-${day.offset}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(day.offset)}
              style={styles.dayDateHit}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[styles.dayDateOnly, selected && styles.dayNameSelected]}
              >
                {dated ? formatShortDate(day.date, language) : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * The 3D field. On the dashboard it stays on the live weather. The forecast
 * screen plays today and the next three days by itself.
 */
export function DigitalTwinCard({
  fieldId,
  variant = 'live',
  scenarioDays,
  onDayChange,
  place,
}: {
  fieldId: number;
  variant?: 'live' | 'forecast';
  /**
   * Days to play instead of the forecast, such as the answer of the what-if
   * water question (#393). They are played once from the first day.
   */
  scenarioDays?: (field: TwinField) => TwinDayView[];
  /** Tells which scenario day is on the 3D, to show its details elsewhere. */
  onDayChange?: (offset: number) => void;
  /** Screen that shows the card, when it is not the home or the forecast. */
  place?: ScenePlace;
}) {
  const { t, i18n } = useTranslation();
  const focused = useSceneActive(
    place ?? (variant === 'forecast' ? 'forecast' : 'home'),
  );
  const language = i18n?.resolvedLanguage;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const { state, retry } = useTwinField(fieldId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [angle, setAngle] = useState(Math.PI / 4);
  const [zoom, setZoom] = useState(START_ZOOM);
  const [animate, setAnimate] = useState(true);
  const [quality, setQuality] = useState<'low' | 'high'>(startingQuality);
  const [sceneFailed, setSceneFailed] = useState(() => !canRender3D());
  const [dayOffset, setDayOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);

  const field = state.status === 'ready' ? state.field : null;
  const forecastState = useTwinForecast(field, language ?? 'es');
  const data = forecastState.status === 'ready' ? forecastState.data : null;
  const forecast = data?.forecast ?? null;

  const today = localToday();
  const scenario = useMemo(
    () => (field && scenarioDays ? scenarioDays(field) : []),
    [field, scenarioDays],
  );
  const playsScenario = scenario.length > 0;
  const forecastDays = useMemo(
    () => (field ? twinDays(field, forecast, today, data?.live ?? null) : []),
    [field, forecast, today, data],
  );
  const days = playsScenario ? scenario : forecastDays;
  const lastDay = playsScenario ? scenario.length - 1 : LAST_DAY;
  const day = days[dayOffset] ?? null;
  const temperatures = useMemo(
    () => forecastTemperatures(forecast),
    [forecast],
  );
  const growthOn = (offset: number) =>
    Object.fromEntries(
      (field?.zones ?? []).map((zone) => [
        zone.id,
        zoneGrowth(zone, today, offset, temperatures),
      ]),
    );
  const growth = useMemo(
    () => growthOn(dayOffset),
    // growthOn only reads the values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [field, temperatures, today, dayOffset],
  );
  useEffect(() => {
    if (playsScenario) onDayChange?.(dayOffset);
  }, [playsScenario, dayOffset, onDayChange]);

  // A new scenario starts again from its first day.
  const [scenarioPlaying, setScenarioPlaying] = useState(true);
  useEffect(() => {
    setDayOffset(0);
    setScenarioPlaying(true);
  }, [scenario]);
  // The what-if answer plays once, one day at a time.
  useEffect(() => {
    if (!playsScenario || !scenarioPlaying || dayOffset >= lastDay) return;
    const timer = setTimeout(
      () => setDayOffset((value) => Math.min(lastDay, value + 1)),
      SCENARIO_STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [playsScenario, scenarioPlaying, dayOffset, lastDay]);

  useEffect(() => {
    if (playsScenario) return;
    if (variant !== 'forecast' || forecastState.status === 'loading') return;
    const timer = setTimeout(
      () => setDayOffset((value) => (value >= LAST_DAY ? 0 : value + 1)),
      PLAY_STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [variant, dayOffset, forecastState.status, playsScenario]);

  const chooseDay = (offset: number) => {
    // Picking a day stops the scenario where the user wants to look.
    setScenarioPlaying(false);
    setDayOffset(offset);
  };
  const selectZone = (id: string | null) => setSelectedId(id);
  const dayLabel = (offset: number) =>
    offset === 0 ? t('twin.today') : t('twin.dayAhead', { count: offset });

  const live = dayOffset === 0 && !!day?.live;
  const header = (
    <>
      <View style={styles.header}>
        <Text style={styles.title}>{t('twin.title')}</Text>
        <View style={[styles.todayPill, live && styles.livePill]}>
          {live && <View style={styles.liveDot} />}
          <Text
            testID="twin-day-pill"
            style={[styles.todayText, live && styles.liveText]}
          >
            {day && dayOffset > 0
              ? `${dayLabel(dayOffset)} · ${formatShortDate(day.date, language)}`
              : live
                ? t('twin.live')
                : t('twin.today')}
          </Text>
        </View>
      </View>
      <Text style={styles.subtitle}>
        {t(
          playsScenario
            ? 'twin.scenarioSubtitle'
            : variant === 'forecast'
              ? 'twin.forecastSubtitle'
              : 'twin.subtitle',
        )}
      </Text>
    </>
  );

  if (state.status === 'loading') {
    return (
      <View testID="twin-loading" style={[cardStyles.card, styles.card]}>
        {header}
        <ActivityIndicator
          style={{ marginTop: 12 }}
          color={Colors.light.primary}
          accessibilityLabel={t('twin.loading')}
        />
      </View>
    );
  }

  if (state.status === 'error') {
    return (
      <View testID="twin-error" style={[cardStyles.card, styles.card]}>
        {header}
        <Text style={styles.message}>{t('twin.error')}</Text>
        <Pressable
          testID="twin-retry"
          accessibilityRole="button"
          onPress={retry}
          style={styles.retryButton}
        >
          <Text style={styles.retryText}>{t('twin.retry')}</Text>
        </Pressable>
      </View>
    );
  }

  if (!field) {
    return (
      <View testID="twin-no-boundary" style={[cardStyles.card, styles.card]}>
        {header}
        <Text style={styles.message}>
          {t(
            state.status === 'ready' && state.fieldType === 'home_garden'
              ? 'twin.homeGarden'
              : 'twin.noBoundary',
          )}
        </Text>
      </View>
    );
  }

  const icon = skyIcon(day);
  const weatherBadge = day?.live
    ? t('twin.liveLine', {
        sky: t(`twin.sky.${day.live.sky}`),
        temp: Math.round(day.live.temperature),
      })
    : day?.weather
      ? t('twin.forecastLine', {
          sky: t(`twin.sky.${day.weather.sky}`),
          max: Math.round(day.weather.maxC),
          min: Math.round(day.weather.minC),
        })
      : null;

  const renderStage = (height: number, inModal: boolean) => (
    <View
      style={[styles.stage, { height }]}
      // The forecast screen must still accept the back swipe. The live card
      // keeps the touch so the dashboard scroll does not steal it.
      {...(variant === 'live'
        ? {
            onStartShouldSetResponder: () => true,
            onMoveShouldSetResponder: () => true,
            onResponderTerminationRequest: () => false,
          }
        : {})}
    >
      {focused ? (
        <SceneBoundary onError={() => setSceneFailed(true)}>
          <TwinCanvas
            field={field}
            growth={growth}
            selectedZoneId={selectedId}
            onSelectZone={(zone) => selectZone(zone.id)}
            animate={animate && quality === 'high'}
            quality={quality}
            day={day}
            angle={angle}
            zoom={inModal ? zoom * portraitFit(windowWidth, height) : zoom}
            allowPageGesture={variant === 'forecast'}
            onSlow={() => setQuality('low')}
          />
        </SceneBoundary>
      ) : (
        <View testID="twin-paused" style={{ flex: 1 }} />
      )}

      {weatherBadge && (
        <View testID="twin-weather-badge" style={styles.weatherBadge}>
          {icon && <Ionicons name={icon.name} size={20} color={icon.color} />}
          <View>
            <Text style={styles.weatherBadgeTitle}>
              {day?.live ? t('twin.now') : dayLabel(dayOffset)}
            </Text>
            <Text style={styles.weatherBadgeText}>{weatherBadge}</Text>
          </View>
        </View>
      )}

      <View style={styles.controls}>
        <ControlButton
          icon="arrow-undo"
          label={t('twin.rotateLeft')}
          onPress={() => setAngle((value) => value - Math.PI / 8)}
        />
        <ControlButton
          icon="arrow-redo"
          label={t('twin.rotateRight')}
          onPress={() => setAngle((value) => value + Math.PI / 8)}
        />
        <ControlButton
          icon="add"
          label={t('twin.zoomIn')}
          onPress={() => setZoom((value) => Math.min(3.5, value * 1.25))}
        />
        <ControlButton
          icon="remove"
          label={t('twin.zoomOut')}
          onPress={() => setZoom((value) => Math.max(0.5, value / 1.25))}
        />
        <ControlButton
          icon={animate ? 'pause' : 'play'}
          label={animate ? t('twin.animationOff') : t('twin.animationOn')}
          onPress={() => setAnimate((value) => !value)}
        />
        <ControlButton
          testID={inModal ? 'twin-collapse' : 'twin-expand'}
          icon={inModal ? 'contract' : 'expand'}
          label={inModal ? t('twin.collapse') : t('twin.expand')}
          onPress={() => setExpanded(!inModal)}
        />
      </View>
    </View>
  );

  const timeline =
    variant === 'forecast' || playsScenario ? (
      <View style={styles.timeline}>
        <DayTimeline
          days={days}
          value={dayOffset}
          onChange={chooseDay}
          dayLabel={dayLabel}
          language={language}
          label={t('twin.timeline')}
        />
      </View>
    ) : null;

  const stageHeight = Math.round(
    Math.min(440, Math.max(300, windowWidth * 0.62)),
  );

  return (
    <View testID="twin-card" style={[cardStyles.card, styles.card]}>
      {header}

      {sceneFailed ? (
        <Text testID="twin-no-3d" style={styles.message}>
          {t('twin.no3D')}
        </Text>
      ) : expanded ? (
        <View style={[styles.stage, styles.stageAway, { height: 80 }]}>
          <Text style={styles.message}>{t('twin.expandedHere')}</Text>
        </View>
      ) : (
        renderStage(stageHeight, false)
      )}

      {timeline}
      {variant === 'live' && !playsScenario && (
        <Pressable
          testID="twin-forecast-open"
          accessibilityRole="button"
          onPress={() =>
            router.push({
              pathname: '/twin-forecast',
              params: { fieldId: String(fieldId) },
            })
          }
          style={styles.forecastButton}
        >
          <Ionicons name="calendar-outline" size={18} color="#FFFFFF" />
          <Text style={styles.forecastButtonText}>
            {t('twin.openForecast')}
          </Text>
        </Pressable>
      )}

      <Modal
        visible={expanded}
        animationType="fade"
        onRequestClose={() => setExpanded(false)}
      >
        <View testID="twin-fullscreen" style={styles.fullscreen}>
          <View style={styles.fullscreenHeader}>
            <View style={{ flex: 1 }}>{header}</View>
            <Pressable
              testID="twin-close"
              accessibilityRole="button"
              accessibilityLabel={t('twin.collapse')}
              onPress={() => setExpanded(false)}
              style={styles.control}
            >
              <Ionicons
                name="close"
                size={20}
                color={Colors.light.primaryDark}
              />
            </Pressable>
          </View>
          {expanded &&
            !sceneFailed &&
            renderStage(Math.round(Math.max(320, windowHeight * 0.6)), true)}
          {timeline}
        </View>
      </Modal>
    </View>
  );
}
