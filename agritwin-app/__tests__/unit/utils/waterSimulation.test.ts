import type {
  SimulationDay,
  WaterSimulation,
  ZoneSimulation,
} from '@/services/api_waterQuestion';
import {
  clampDay,
  formatNumber,
  moistureColor,
  simulatedDates,
  simulatedDayCount,
  wetness,
  zoneStatesForDay,
} from '@/utils/waterSimulation';

function day(date: string, moisture: number, stress = false): SimulationDay {
  return {
    date,
    et0_mm: 5,
    rain_mm: 0,
    effective_rain_mm: 0,
    rain_probability_percent: null,
    temperature_max_c: 30,
    temperature_min_c: 17,
    irrigation_mm: 0,
    etc_mm: 5,
    ks: 1,
    soil_moisture_percent: moisture,
    water_stress: stress,
  };
}

function zone(id: number, days: SimulationDay[]): ZoneSimulation {
  return {
    zone_id: id,
    zone_name: `Zone ${id}`,
    is_whole_field: false,
    crop_id: id * 10,
    crop_name: 'Tomate',
    generic_crop_values: false,
    area_m2: 100,
    total_available_water_mm: 91,
    readily_available_water_mm: 36,
    initial_soil_moisture_percent: 50,
    final_soil_moisture_percent: 30,
    total_irrigation_mm: 0,
    total_irrigation_liters: 0,
    total_effective_rain_mm: 0,
    stress_days: 1,
    first_stress_date: '2026-06-03',
    days,
  };
}

function simulation(
  zones: ZoneSimulation[],
  status: WaterSimulation['status'] = 'ok',
): WaterSimulation {
  return {
    field_id: 3,
    field_name: 'Hort',
    status,
    simulated_data: false,
    soil_type: 'loam',
    scenario: {
      days: 3,
      irrigation: 'none',
      amount_mm: 0,
      every_days: 1,
      ignore_rain: false,
    },
    soil_reading: null,
    forecast_source: 'open-meteo',
    forecast_attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
    generated_at: '2026-06-01T09:00:00',
    zones,
    skipped_zones: [],
  };
}

const THREE_DAYS = [
  day('2026-06-01', 50),
  day('2026-06-02', 40),
  day('2026-06-03', 30, true),
];

describe('water simulation helpers', () => {
  it('counts and dates the simulated days', () => {
    const sim = simulation([
      zone(1, THREE_DAYS),
      zone(2, THREE_DAYS.slice(0, 2)),
    ]);
    expect(simulatedDayCount(sim)).toBe(3);
    expect(simulatedDates(sim)).toEqual([
      '2026-06-01',
      '2026-06-02',
      '2026-06-03',
    ]);
  });

  it('has no days when nothing was simulated', () => {
    expect(simulatedDayCount(null)).toBe(0);
    expect(simulatedDayCount(simulation([], 'no_soil_reading'))).toBe(0);
    expect(simulatedDates(undefined)).toEqual([]);
    expect(simulatedDates(simulation([zone(1, [])]))).toEqual([]);
  });

  it('keeps the slider inside the simulated days', () => {
    expect(clampDay(-2, 5)).toBe(0);
    expect(clampDay(2.6, 5)).toBe(3);
    expect(clampDay(9, 5)).toBe(4);
    expect(clampDay(3, 0)).toBe(0);
  });

  it('gives the state of each zone on a day', () => {
    const sim = simulation([
      zone(1, THREE_DAYS),
      zone(2, THREE_DAYS.slice(0, 2)),
    ]);
    const states = zoneStatesForDay(sim, 2);

    expect(Object.keys(states)).toEqual(['1']);
    expect(states[1]).toEqual({
      zoneId: 1,
      zoneName: 'Zone 1',
      cropName: 'Tomate',
      isWholeField: false,
      date: '2026-06-03',
      soilMoisturePercent: 30,
      waterStress: true,
      irrigationMm: 0,
      rainMm: 0,
    });
    expect(zoneStatesForDay(sim, 0)[2].soilMoisturePercent).toBe(50);
  });

  it('has no zone states without a simulation', () => {
    expect(zoneStatesForDay(null, 0)).toEqual({});
    expect(
      zoneStatesForDay(simulation([zone(1, THREE_DAYS)], 'no_location'), 0),
    ).toEqual({});
  });

  it('turns moisture into a soil colour from dry to wet', () => {
    expect(wetness(10)).toBe(0);
    expect(wetness(40)).toBe(0.5);
    expect(wetness(90)).toBe(1);
    expect(moistureColor(10)).toBe('#C8A26B');
    expect(moistureColor(90)).toBe('#2F6B45');
    expect(moistureColor(40)).toMatch(/^#[0-9A-F]{6}$/);
    expect(moistureColor(40)).not.toBe(moistureColor(30));
  });

  it('formats numbers for labels', () => {
    expect(formatNumber(34.86)).toBe('34.9');
    expect(formatNumber(12)).toBe('12');
    expect(formatNumber(11.96)).toBe('12');
  });
});
