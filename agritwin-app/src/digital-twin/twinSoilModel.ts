/**
 * Soil water balance of the digital twin, the same model as the backend
 * (backend/services/twin_soil_water.py, FAO-56). The app uses it when the
 * backend has no /twin-forecast endpoint yet.
 */
import type { Sky } from './twinForecast';

export const FIELD_CAPACITY_PERCENT = 70;
export const WILTING_POINT_PERCENT = 15;

const TOTAL_AVAILABLE_WATER_MM: Record<string, number> = {
  sandy: 50,
  loam: 90,
  clay: 110,
};
const DEFAULT_TOTAL_AVAILABLE_WATER_MM = 80;
const STRESS_FREE_FRACTION = 0.5;
const RAIN_LOST_MM = 1;
const RAIN_INFILTRATION = 0.8;
const KC_BARE_SOIL = 0.35;
const KC_INITIAL = 0.45;
const KC_MID = 1.05;
const KC_LATE = 0.8;
const KC_UNKNOWN_STAGE = 1;
const DEFAULT_CYCLE_DAYS = 100;
const SOLAR_CONSTANT = 0.082;
const MJ_TO_MM = 0.408;
const DAY_MS = 86_400_000;

export type SoilWeatherDay = {
  date: string;
  minC: number;
  maxC: number;
  rainMm: number;
};

export type SoilCropPlan = {
  status: 'planted' | 'planned' | 'empty';
  plantedAt: string | null;
  harvestAt: string | null;
};

export type SoilDay = {
  date: string;
  moisture: number | null;
  stress: number | null;
};

function dayIndex(iso: string) {
  return Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / DAY_MS);
}

function dayOfYear(iso: string) {
  const start = Date.parse(`${iso.slice(0, 4)}-01-01T00:00:00Z`);
  return (
    Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - start) / DAY_MS) +
    1
  );
}

export function extraterrestrialRadiation(latitude: number, iso: string) {
  const phi = (Math.max(-89.9, Math.min(89.9, latitude)) * Math.PI) / 180;
  const day = dayOfYear(iso);
  const distance = 1 + 0.033 * Math.cos((2 * Math.PI * day) / 365);
  const declination = 0.409 * Math.sin((2 * Math.PI * day) / 365 - 1.39);
  const sunset = Math.acos(
    Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(declination))),
  );
  return (
    ((24 * 60) / Math.PI) *
    SOLAR_CONSTANT *
    distance *
    (sunset * Math.sin(phi) * Math.sin(declination) +
      Math.cos(phi) * Math.cos(declination) * Math.sin(sunset))
  );
}

/** Reference evapotranspiration (Hargreaves), mm/day. */
export function hargreavesEt0(
  minC: number,
  maxC: number,
  latitude: number,
  iso: string,
) {
  const low = Math.min(minC, maxC);
  const high = Math.max(minC, maxC);
  const radiation = MJ_TO_MM * extraterrestrialRadiation(latitude, iso);
  return Math.max(
    0,
    0.0023 * ((low + high) / 2 + 17.8) * Math.sqrt(high - low) * radiation,
  );
}

function effectiveRain(rainMm: number) {
  return Math.max(0, rainMm - RAIN_LOST_MM) * RAIN_INFILTRATION;
}

function totalAvailableWater(soilType: string | null | undefined) {
  return (
    TOTAL_AVAILABLE_WATER_MM[(soilType ?? '').trim().toLowerCase()] ??
    DEFAULT_TOTAL_AVAILABLE_WATER_MM
  );
}

export function cropCoefficient(crop: SoilCropPlan | null, iso: string) {
  if (!crop || crop.status === 'empty') return KC_BARE_SOIL;
  if (!crop.plantedAt)
    return crop.status === 'planted' ? KC_UNKNOWN_STAGE : KC_BARE_SOIL;
  const day = dayIndex(iso);
  const planted = dayIndex(crop.plantedAt);
  if (day < planted) return KC_BARE_SOIL;
  let cycle = crop.harvestAt ? dayIndex(crop.harvestAt) - planted : 0;
  if (cycle <= 0) cycle = DEFAULT_CYCLE_DAYS;
  const progress = (day - planted) / cycle;
  if (progress < 0.15) return KC_INITIAL;
  if (progress < 0.45)
    return KC_INITIAL + ((KC_MID - KC_INITIAL) * (progress - 0.15)) / 0.3;
  if (progress < 0.8) return KC_MID;
  if (progress < 1)
    return KC_MID + ((KC_LATE - KC_MID) * (progress - 0.8)) / 0.2;
  return KC_LATE;
}

function percentToDepletion(percent: number, taw: number) {
  const share =
    (FIELD_CAPACITY_PERCENT - percent) /
    (FIELD_CAPACITY_PERCENT - WILTING_POINT_PERCENT);
  return Math.max(0, Math.min(1, share)) * taw;
}

function depletionToPercent(depletion: number, taw: number) {
  return (
    FIELD_CAPACITY_PERCENT -
    ((FIELD_CAPACITY_PERCENT - WILTING_POINT_PERCENT) * depletion) / taw
  );
}

function waterStress(depletion: number, taw: number) {
  const readily = STRESS_FREE_FRACTION * taw;
  if (depletion <= readily) return 0;
  return Math.min(1, (depletion - readily) / (taw - readily));
}

const round = (value: number, digits: number) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * Soil moisture of one zone on `today` and every day of `days` (the forecast
 * days after today). Without a starting reading there is nothing to estimate.
 */
export function forecastSoil(
  startPercent: number | null,
  today: string,
  days: SoilWeatherDay[],
  latitude: number,
  soilType: string | null | undefined,
  crop: SoilCropPlan | null,
): SoilDay[] {
  if (startPercent === null)
    return [today, ...days.map((day) => day.date)].map((date) => ({
      date,
      moisture: null,
      stress: null,
    }));
  const taw = totalAvailableWater(soilType);
  let depletion = percentToDepletion(startPercent, taw);
  const result: SoilDay[] = [
    {
      date: today,
      moisture: round(startPercent, 1),
      stress: round(waterStress(depletion, taw), 2),
    },
  ];
  for (const day of days) {
    const kc = cropCoefficient(crop, day.date);
    const et0 = hargreavesEt0(day.minC, day.maxC, latitude, day.date);
    const used = (1 - waterStress(depletion, taw)) * kc * et0;
    depletion = Math.max(
      0,
      Math.min(taw, depletion + used - effectiveRain(day.rainMm)),
    );
    result.push({
      date: day.date,
      moisture: round(depletionToPercent(depletion, taw), 1),
      stress: round(waterStress(depletion, taw), 2),
    });
  }
  return result;
}

/** Weather condition (OpenWeather / Open-Meteo `main`) grouped for the scene. */
export function skyOf(main: string | null | undefined): Sky {
  switch (main) {
    case 'Thunderstorm':
      return 'storm';
    case 'Rain':
    case 'Drizzle':
      return 'rain';
    case 'Snow':
      return 'snow';
    case 'Clear':
      return 'clear';
    case 'Fog':
    case 'Mist':
    case 'Haze':
    case 'Smoke':
    case 'Dust':
    case 'Sand':
    case 'Ash':
      return 'fog';
    default:
      return 'clouds';
  }
}
