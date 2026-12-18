// utils/whatIfTwin.ts
// Plays the what-if water simulation (#393) on the 3D digital twin (#315).
// The twin draws a day from its weather and, for every zone, the soil moisture
// and the water stress. The simulation gives the same values for each simulated
// day, so it only has to be written in the shape the twin reads.

import type {
  TwinForecast,
  TwinDayView,
  Sky,
} from '../digital-twin/twinForecast';
import { twinDays } from '../digital-twin/twinForecast';
import type { TwinField } from '../digital-twin/twinGeometry';
import type {
  SimulationDay,
  WaterSimulation,
} from '../services/api_waterQuestion';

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

/** Rain that makes the twin show a rainy day, in mm. */
const RAIN_DAY_MM = 1;
/** Rain that makes it a storm, in mm. */
const STORM_DAY_MM = 20;
/** A dry day with this chance of rain is drawn cloudy. */
const CLOUDY_PROBABILITY = 50;

/** Sky of a simulated day, from its rain. */
export function skyOfSimulatedDay(
  day: Pick<SimulationDay, 'rain_mm' | 'rain_probability_percent'>,
): Sky {
  if (day.rain_mm >= STORM_DAY_MM) return 'storm';
  if (day.rain_mm >= RAIN_DAY_MM) return 'rain';
  if ((day.rain_probability_percent ?? 0) >= CLOUDY_PROBABILITY)
    return 'clouds';
  return 'clear';
}

/**
 * Water stress as the twin reads it: 0 without stress, 1 at full stress.
 * FAO-56 gives Ks, the share of the normal water use the crop still has, so the
 * stress is 1 - Ks. It is the same formula the twin forecast uses.
 */
export function stressOfSimulatedDay(day: Pick<SimulationDay, 'ks'>): number {
  return Math.round(Math.min(1, Math.max(0, 1 - day.ks)) * 100) / 100;
}

/** The simulation written as a twin forecast: one day per simulated day. */
export function simulationAsTwinForecast(
  simulation: WaterSimulation,
): TwinForecast {
  const dates = simulatedDates(simulation);
  // The weather is the same for every zone: take it from the first one.
  const weatherZone = simulation.zones.find((zone) => zone.days.length > 0);
  return {
    field_id: simulation.field_id,
    status: 'ok',
    simulated_data: simulation.simulated_data,
    soil_reading: simulation.soil_reading,
    days: dates.map((date, index) => {
      const day = weatherZone?.days[index];
      return {
        date,
        temp_min_c: day?.temperature_min_c ?? 0,
        temp_max_c: day?.temperature_max_c ?? 0,
        rain_mm: day?.rain_mm ?? 0,
        rain_probability_percent: day?.rain_probability_percent ?? 0,
        sky: day ? skyOfSimulatedDay(day) : 'clear',
        wind_speed: null,
      };
    }),
    zones: simulation.zones.map((zone) => ({
      zone_id: zone.zone_id,
      is_virtual: zone.is_whole_field,
      days: zone.days.map((day) => ({
        date: day.date,
        soil_moisture_percent: day.soil_moisture_percent,
        water_stress: stressOfSimulatedDay(day),
      })),
    })),
  };
}

/**
 * Every simulated day as a twin day, ready for the 3D scene. A zone of the
 * twin that was not simulated (no crop) keeps an empty soil.
 */
export function scenarioTwinDays(
  field: TwinField,
  simulation: WaterSimulation | null | undefined,
): TwinDayView[] {
  const dayCount = simulatedDayCount(simulation);
  const dates = simulatedDates(simulation);
  if (!simulation || dayCount === 0 || dates.length === 0) return [];
  return twinDays(
    field,
    simulationAsTwinForecast(simulation),
    dates[0],
    null,
    dayCount,
  );
}

/** How thirsty the plants of a zone are on a simulated day. */
export type ZoneThirst = 'fine' | 'thirsty' | 'veryThirsty';

export type ZoneDayStatus = {
  zoneId: number;
  zoneName: string;
  cropName: string;
  /** Expected soil moisture at the end of the day. */
  soilMoisturePercent: number;
  /** Only on the first day: the moisture the simulation starts from (the sensor). */
  startMoisturePercent: number | null;
  thirst: ZoneThirst;
  /** Days in a row the plants have been thirsty, up to this day. */
  thirstyDays: number;
  rainMm: number;
  irrigationMm: number;
};

/** From this water stress on the plants are very thirsty (as the twin wilts them). */
const VERY_THIRSTY_STRESS = 0.3;

export function thirstOf(stress: number): ZoneThirst {
  if (stress <= 0) return 'fine';
  return stress < VERY_THIRSTY_STRESS ? 'thirsty' : 'veryThirsty';
}

/** State of every simulated zone on one day of the answer. */
export function zoneDayStatuses(
  simulation: WaterSimulation | null | undefined,
  offset: number,
): ZoneDayStatus[] {
  if (simulatedDayCount(simulation) === 0 || !simulation) return [];
  return simulation.zones.flatMap((zone) => {
    const day = zone.days[offset];
    if (!day) return [];
    let thirstyDays = 0;
    for (let index = offset; index >= 0; index--) {
      if (stressOfSimulatedDay(zone.days[index]) <= 0) break;
      thirstyDays += 1;
    }
    return [
      {
        zoneId: zone.zone_id,
        zoneName: zone.zone_name,
        cropName: zone.crop_name,
        soilMoisturePercent: day.soil_moisture_percent,
        startMoisturePercent:
          offset === 0 ? (zone.initial_soil_moisture_percent ?? null) : null,
        thirst: thirstOf(stressOfSimulatedDay(day)),
        thirstyDays,
        rainMm: day.rain_mm,
        irrigationMm: day.irrigation_mm,
      },
    ];
  });
}
