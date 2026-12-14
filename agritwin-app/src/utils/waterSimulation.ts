// utils/waterSimulation.ts
// Pure helpers that turn the simulation of a garden into what the views draw for the
// day picked on the slider. The 2D view and the 3D view read the same zone states,
// so both play the same result.

import type { WaterSimulation } from '../services/api_waterQuestion';

export type ZoneDayState = {
  zoneId: number;
  zoneName: string;
  cropName: string;
  isWholeField: boolean;
  date: string;
  soilMoisturePercent: number;
  waterStress: boolean;
  irrigationMm: number;
  rainMm: number;
};

/** Zone id → state of that zone on one simulated day. */
export type ZoneStates = Record<number, ZoneDayState>;

/** Soil moisture shown as fully dry / fully wet (sensor percent scale). */
export const DRY_MOISTURE = 20;
export const WET_MOISTURE = 60;

const DRY_COLOR: [number, number, number] = [0xc8, 0xa2, 0x6b]; // dry soil
const WET_COLOR: [number, number, number] = [0x2f, 0x6b, 0x45]; // wet soil
export const STRESS_COLOR = '#C0392B';

/** Number of simulated days (0 when nothing was simulated). */
export function simulatedDayCount(
  simulation: WaterSimulation | null | undefined,
): number {
  if (!simulation || simulation.status !== 'ok') {
    return 0;
  }
  return Math.max(0, ...simulation.zones.map((zone) => zone.days.length));
}

/** Dates of the simulated days, from the first zone that has them. */
export function simulatedDates(
  simulation: WaterSimulation | null | undefined,
): string[] {
  const zone = simulation?.zones.find((item) => item.days.length > 0);
  return zone ? zone.days.map((day) => day.date) : [];
}

/** Keeps a slider position inside the simulated days. */
export function clampDay(dayIndex: number, dayCount: number): number {
  if (dayCount <= 0) {
    return 0;
  }
  return Math.min(Math.max(Math.round(dayIndex), 0), dayCount - 1);
}

/** State of every simulated zone on the given day. Zones without that day are left out. */
export function zoneStatesForDay(
  simulation: WaterSimulation | null | undefined,
  dayIndex: number,
): ZoneStates {
  const states: ZoneStates = {};
  if (!simulation || simulation.status !== 'ok') {
    return states;
  }
  for (const zone of simulation.zones) {
    const day = zone.days[dayIndex];
    if (!day) {
      continue;
    }
    states[zone.zone_id] = {
      zoneId: zone.zone_id,
      zoneName: zone.zone_name,
      cropName: zone.crop_name,
      isWholeField: zone.is_whole_field,
      date: day.date,
      soilMoisturePercent: day.soil_moisture_percent,
      waterStress: day.water_stress,
      irrigationMm: day.irrigation_mm,
      rainMm: day.rain_mm,
    };
  }
  return states;
}

/** 0 for dry soil, 1 for wet soil. */
export function wetness(soilMoisturePercent: number): number {
  const value =
    (soilMoisturePercent - DRY_MOISTURE) / (WET_MOISTURE - DRY_MOISTURE);
  return Math.min(Math.max(value, 0), 1);
}

function hex(channel: number): string {
  return Math.round(channel).toString(16).padStart(2, '0');
}

/** Soil colour for a moisture value: light brown when dry, dark green when wet. */
export function moistureColor(soilMoisturePercent: number): string {
  const amount = wetness(soilMoisturePercent);
  const [r, g, b] = DRY_COLOR.map(
    (dry, index) => dry + (WET_COLOR[index] - dry) * amount,
  );
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

/** Rounded value for labels: 34.86 → "34.9", 12 → "12". */
export function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}
