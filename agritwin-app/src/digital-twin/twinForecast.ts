import {
  getDashboard,
  getFieldWeather,
  type Dashboard,
  type FieldWeather,
} from '@/services/api';
import { authenticatedFetch } from '@/services/auth';

import { addDays, localToday, type DayTemperature } from './growth';
import type { TwinField } from './twinGeometry';
import { forecastSoil, skyOf } from './twinSoilModel';

export type Sky = 'clear' | 'clouds' | 'rain' | 'storm' | 'snow' | 'fog';

/** Response of GET /api/v1/fields/{id}/twin-forecast. */
export type TwinForecast = {
  field_id: number;
  status: 'ok' | 'no_weather' | 'no_soil_reading';
  simulated_data: boolean;
  soil_reading?: {
    soil_moisture_percent: number;
    measured_at: string;
    device_count: number;
  } | null;
  days: {
    date: string;
    temp_min_c: number;
    temp_max_c: number;
    rain_mm: number;
    rain_probability_percent: number;
    sky: Sky;
    wind_speed?: number | null;
  }[];
  zones: {
    zone_id: number | null;
    is_virtual: boolean;
    days: {
      date: string;
      soil_moisture_percent: number | null;
      water_stress: number | null;
    }[];
  }[];
};

export type DayWeather = {
  sky: Sky;
  minC: number;
  maxC: number;
  rainMm: number;
  rainProbability: number;
  windSpeed?: number | null;
};

/** Weather right now on the garden. */
export type LiveWeather = {
  sky: Sky;
  temperature: number;
  isDay: boolean;
  rainLastHourMm: number;
  windSpeed: number;
  observedAt: string;
};

export type SoilReading = {
  moisture: number;
  measuredAt: string;
  simulated: boolean;
};

/** What the 3D scene draws for the sky and the ground. */
export type SceneWeather = {
  sky: Sky;
  night: boolean;
  /** Rain or snow amount, in mm, drives how many drops fall. */
  precipitationMm: number;
  /** m/s, makes the plants sway. */
  windSpeed: number;
  /** 0-1 snow on the ground. */
  snowCover: number;
};

export type ZoneSoil = { moisture: number | null; stress: number | null };

/** What the twin shows on one day of the timeline. */
export type TwinDayView = {
  offset: number;
  date: string;
  weather: DayWeather | null;
  /** Only today: the current weather. */
  live: LiveWeather | null;
  scene: SceneWeather | null;
  /** By TwinZone id. */
  soil: Record<string, ZoneSoil>;
};

export type TwinData = {
  forecast: TwinForecast | null;
  live: LiveWeather | null;
  reading: SoilReading | null;
  /** The backend computed the forecast, or the app did with the same model. */
  source: 'backend' | 'app' | null;
};

/** Today and the next three days. */
export const TIMELINE_DAYS = 4;
/** Older readings do not describe the soil of today. */
const READING_MAX_AGE_MS = 72 * 3_600_000;

export async function getTwinForecast(
  fieldId: number,
  token: string,
): Promise<TwinForecast> {
  const response = await authenticatedFetch(
    `${process.env.EXPO_PUBLIC_API_URL}/api/v1/fields/${fieldId}/twin-forecast`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : 'Could not load the twin forecast',
    );
  return data as TwinForecast;
}

export function liveWeatherOf(weather: FieldWeather): LiveWeather | null {
  const current = weather.current;
  if (!current) return null;
  return {
    sky: skyOf(current.condition?.main),
    temperature: current.temperature,
    isDay: current.is_day !== false,
    rainLastHourMm: current.rain_last_hour_mm ?? 0,
    windSpeed: current.wind?.speed ?? 0,
    observedAt: current.observed_at,
  };
}

export function soilReadingOf(
  dashboard: Pick<Dashboard, 'latest' | 'simulated'>,
  now = Date.now(),
): SoilReading | null {
  const latest = dashboard.latest;
  if (!latest || !Number.isFinite(latest.soil_humidity)) return null;
  const measured = Date.parse(latest.timestamp);
  if (Number.isFinite(measured) && now - measured > READING_MAX_AGE_MS)
    return null;
  return {
    moisture: latest.soil_humidity,
    measuredAt: latest.timestamp,
    simulated: dashboard.simulated === true,
  };
}

/**
 * The same forecast as the backend endpoint, computed in the app from the
 * garden weather and the latest soil reading.
 */
export function buildLocalForecast(
  field: TwinField,
  weather: FieldWeather,
  reading: SoilReading | null,
): TwinForecast {
  const daily = weather.daily.slice(0, TIMELINE_DAYS);
  const today = daily[0]?.date.slice(0, 10) ?? localToday();
  const future = daily.slice(1).map((day) => ({
    date: day.date.slice(0, 10),
    minC: day.temp_min,
    maxC: day.temp_max,
    rainMm: day.rain_mm ?? 0,
  }));
  const latitude = weather.location?.latitude ?? field.latitude ?? 0;
  return {
    field_id: field.id,
    status: !daily.length ? 'no_weather' : reading ? 'ok' : 'no_soil_reading',
    simulated_data: reading?.simulated ?? false,
    soil_reading: reading
      ? {
          soil_moisture_percent: reading.moisture,
          measured_at: reading.measuredAt,
          device_count: 1,
        }
      : null,
    days: daily.map((day) => ({
      date: day.date.slice(0, 10),
      temp_min_c: day.temp_min,
      temp_max_c: day.temp_max,
      rain_mm: day.rain_mm ?? 0,
      rain_probability_percent: day.rain_probability ?? 0,
      sky: skyOf(day.condition?.main),
      wind_speed: day.wind?.speed ?? null,
    })),
    zones: field.zones.map((zone) => ({
      zone_id: zone.id === '-1' ? null : Number(zone.id),
      is_virtual: zone.id === '-1',
      days: forecastSoil(
        reading?.moisture ?? null,
        today,
        future,
        latitude,
        field.soilType,
        zone,
      ).map((day) => ({
        date: day.date,
        soil_moisture_percent: day.moisture,
        water_stress: day.stress,
      })),
    })),
  };
}

async function settle<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch {
    return null;
  }
}

/** Forecast, current weather and soil reading of a garden. Never throws. */
export async function loadTwinData(
  field: TwinField,
  token: string,
  language: string,
): Promise<TwinData> {
  const [backend, weather, dashboard] = await Promise.all([
    settle(() => getTwinForecast(field.id, token)),
    settle(() => getFieldWeather(field.id, language, TIMELINE_DAYS)),
    settle(() => getDashboard(field.id)),
  ]);
  const backendReading = backend?.soil_reading
    ? {
        moisture: backend.soil_reading.soil_moisture_percent,
        measuredAt: backend.soil_reading.measured_at,
        simulated: backend.simulated_data,
      }
    : null;
  const reading =
    backendReading ?? (dashboard ? soilReadingOf(dashboard) : null);
  const forecast =
    backend ??
    (weather?.daily?.length
      ? buildLocalForecast(field, weather, reading)
      : null);
  return {
    forecast,
    live: weather ? liveWeatherOf(weather) : null,
    reading,
    source: backend ? 'backend' : forecast ? 'app' : null,
  };
}

export function forecastTemperatures(
  forecast: TwinForecast | null,
): DayTemperature[] {
  return (forecast?.days ?? []).map((day) => ({
    date: day.date,
    minC: day.temp_min_c,
    maxC: day.temp_max_c,
  }));
}

/**
 * The forecast zone of each drawn zone. A garden drawn as a single zone takes
 * the single forecast zone even when the ids differ (the whole-garden zone).
 */
function zoneMatches(field: TwinField, forecast: TwinForecast) {
  const byId = new Map(
    forecast.zones.map((zone) => [String(zone.zone_id ?? -1), zone]),
  );
  return new Map(
    field.zones.map((zone) => [
      zone.id,
      byId.get(zone.id) ??
        (field.zones.length === 1 && forecast.zones.length === 1
          ? forecast.zones[0]
          : undefined),
    ]),
  );
}

function sceneOf(
  weather: DayWeather | null,
  live: LiveWeather | null,
  previous: SceneWeather | null,
): SceneWeather | null {
  if (!weather && !live) return null;
  const sky = live?.sky ?? weather!.sky;
  const wet = sky === 'rain' || sky === 'storm' || sky === 'snow';
  const precipitationMm = !wet
    ? 0
    : live
      ? Math.max(live.rainLastHourMm * 8, 3, (weather?.rainMm ?? 0) / 2)
      : Math.max(2, weather!.rainMm);
  const freezing = (weather?.maxC ?? live?.temperature ?? 10) < 4;
  const snowCover =
    sky === 'snow'
      ? Math.min(1, 0.45 + precipitationMm / 12)
      : freezing && previous
        ? previous.snowCover * 0.7
        : 0;
  return {
    sky,
    night: live ? !live.isDay : false,
    precipitationMm,
    windSpeed: live?.windSpeed ?? weather?.windSpeed ?? 2,
    snowCover,
  };
}

/** One view per timeline day, starting `today`. Days without data stay empty. */
export function twinDays(
  field: TwinField,
  forecast: TwinForecast | null,
  today: string,
  live: LiveWeather | null = null,
  /** The what-if simulation (#393) plays more days than the twin timeline. */
  dayCount: number = TIMELINE_DAYS,
): TwinDayView[] {
  const matches = forecast ? zoneMatches(field, forecast) : new Map();
  const views: TwinDayView[] = [];
  for (let offset = 0; offset < dayCount; offset++) {
    const date = addDays(today, offset);
    const day = forecast?.days.find((entry) => entry.date === date);
    const soil: Record<string, ZoneSoil> = {};
    for (const zone of field.zones) {
      const entry = matches
        .get(zone.id)
        ?.days.find((item: { date: string }) => item.date === date);
      soil[zone.id] = {
        moisture: entry?.soil_moisture_percent ?? null,
        stress: entry?.water_stress ?? null,
      };
    }
    const weather: DayWeather | null = day
      ? {
          sky: day.sky,
          minC: day.temp_min_c,
          maxC: day.temp_max_c,
          rainMm: day.rain_mm,
          rainProbability: day.rain_probability_percent,
          windSpeed: day.wind_speed ?? null,
        }
      : null;
    const dayLive = offset === 0 ? live : null;
    views.push({
      offset,
      date,
      weather,
      live: dayLive,
      scene: sceneOf(weather, dayLive, views.at(-1)?.scene ?? null),
      soil,
    });
  }
  return views;
}
