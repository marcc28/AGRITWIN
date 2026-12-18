import type { TwinField } from '@/digital-twin/twinGeometry';
import type {
  SimulationDay,
  WaterSimulation,
  ZoneSimulation,
} from '@/services/api_waterQuestion';
import {
  scenarioTwinDays,
  simulatedDates,
  simulatedDayCount,
  simulationAsTwinForecast,
  skyOfSimulatedDay,
  stressOfSimulatedDay,
  thirstOf,
  zoneDayStatuses,
} from '@/utils/whatIfTwin';

// The what-if simulation (#393) played on the 3D digital twin (#315).

function day(
  date: string,
  moisture: number,
  extra: Partial<SimulationDay> = {},
): SimulationDay {
  return {
    date,
    et0_mm: 5,
    rain_mm: 0,
    effective_rain_mm: 0,
    rain_probability_percent: 10,
    temperature_max_c: 30,
    temperature_min_c: 17,
    irrigation_mm: 0,
    etc_mm: 5,
    ks: 1,
    soil_moisture_percent: moisture,
    water_stress: false,
    ...extra,
  };
}

function zone(
  id: number,
  days: SimulationDay[],
  isWholeField = false,
): ZoneSimulation {
  return {
    zone_id: id,
    zone_name: `Zone ${id}`,
    is_whole_field: isWholeField,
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
    stress_days: 0,
    first_stress_date: null,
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
      days: zones[0]?.days.length ?? 0,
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

function twinField(zoneIds: string[]): TwinField {
  return {
    id: 3,
    name: 'Hort',
    boundary: [
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
    ],
    excluded: [],
    zones: zoneIds.map((id) => ({
      id,
      name: `Zone ${id}`,
      ring: [
        { x: 0, z: 0 },
        { x: 5, z: 0 },
        { x: 5, z: 5 },
      ],
      status: 'planted',
      cropName: 'Tomate',
      cropKind: 'tomato',
      plantedAt: null,
      harvestAt: null,
    })),
    width: 10,
    depth: 10,
  };
}

describe('what-if simulation on the 3D twin', () => {
  it('counts the simulated days and their dates', () => {
    const result = simulation([
      zone(1, []),
      zone(2, [day('2026-06-01', 50), day('2026-06-02', 45)]),
    ]);

    expect(simulatedDayCount(result)).toBe(2);
    expect(simulatedDates(result)).toEqual(['2026-06-01', '2026-06-02']);
    expect(simulatedDayCount(null)).toBe(0);
    expect(simulatedDayCount(simulation([], 'no_crop_zone'))).toBe(0);
    expect(simulatedDayCount(simulation([]))).toBe(0);
    expect(simulatedDates(undefined)).toEqual([]);
  });

  it('draws the sky of a day from its rain', () => {
    expect(
      skyOfSimulatedDay({ rain_mm: 0, rain_probability_percent: 10 }),
    ).toBe('clear');
    expect(
      skyOfSimulatedDay({ rain_mm: 0, rain_probability_percent: 70 }),
    ).toBe('clouds');
    expect(
      skyOfSimulatedDay({ rain_mm: 0, rain_probability_percent: null }),
    ).toBe('clear');
    expect(
      skyOfSimulatedDay({ rain_mm: 4, rain_probability_percent: 90 }),
    ).toBe('rain');
    expect(
      skyOfSimulatedDay({ rain_mm: 25, rain_probability_percent: 100 }),
    ).toBe('storm');
  });

  it('turns Ks into the stress the twin reads (1 - Ks, from 0 to 1)', () => {
    expect(stressOfSimulatedDay({ ks: 1 })).toBe(0);
    expect(stressOfSimulatedDay({ ks: 0.35 })).toBe(0.65);
    expect(stressOfSimulatedDay({ ks: 0 })).toBe(1);
    // Values out of range never leave 0..1.
    expect(stressOfSimulatedDay({ ks: 1.2 })).toBe(0);
    expect(stressOfSimulatedDay({ ks: -0.1 })).toBe(1);
  });

  it('writes the simulation as a twin forecast, one day per simulated day', () => {
    const forecast = simulationAsTwinForecast(
      simulation([
        zone(7, [
          day('2026-06-01', 50),
          day('2026-06-02', 31, { ks: 0.6, rain_mm: 6 }),
        ]),
      ]),
    );

    expect(forecast.status).toBe('ok');
    expect(forecast.days.map((item) => item.date)).toEqual([
      '2026-06-01',
      '2026-06-02',
    ]);
    expect(forecast.days[1]).toEqual(
      expect.objectContaining({ rain_mm: 6, sky: 'rain', temp_max_c: 30 }),
    );
    expect(forecast.zones[0]).toEqual({
      zone_id: 7,
      is_virtual: false,
      days: [
        { date: '2026-06-01', soil_moisture_percent: 50, water_stress: 0 },
        { date: '2026-06-02', soil_moisture_percent: 31, water_stress: 0.4 },
      ],
    });
  });

  it('gives the 3D scene every simulated day, more than the four of the twin', () => {
    const days = Array.from({ length: 7 }, (_, index) =>
      day(`2026-06-0${index + 1}`, 60 - index * 5, { ks: 1 - index * 0.1 }),
    );
    const views = scenarioTwinDays(
      twinField(['7', '8']),
      simulation([zone(7, days)]),
    );

    expect(views).toHaveLength(7);
    expect(views.map((view) => view.offset)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(views[0].date).toBe('2026-06-01');
    expect(views[6].date).toBe('2026-06-07');
    expect(views[6].soil['7']).toEqual({ moisture: 30, stress: 0.6 });
    // A zone of the twin without a simulation (no crop) keeps an empty soil.
    expect(views[6].soil['8']).toEqual({ moisture: null, stress: null });
    expect(views[0].scene).not.toBeNull();
  });

  it('matches a whole-field simulation with a twin of one zone', () => {
    const views = scenarioTwinDays(
      twinField(['-1']),
      simulation([zone(99, [day('2026-06-01', 44)], true)]),
    );

    expect(views[0].soil['-1']).toEqual({ moisture: 44, stress: 0 });
  });

  it('has no days to play without a simulation', () => {
    const field = twinField(['7']);

    expect(scenarioTwinDays(field, null)).toEqual([]);
    expect(
      scenarioTwinDays(field, simulation([zone(7, [])], 'no_location')),
    ).toEqual([]);
  });

  it('names how thirsty the plants are', () => {
    expect(thirstOf(0)).toBe('fine');
    expect(thirstOf(0.1)).toBe('thirsty');
    expect(thirstOf(0.29)).toBe('thirsty');
    expect(thirstOf(0.3)).toBe('veryThirsty');
    expect(thirstOf(1)).toBe('veryThirsty');
  });

  it('tells the state of every zone on the shown day', () => {
    const result = simulation([
      zone(7, [
        day('2026-06-01', 50),
        day('2026-06-02', 34, { ks: 0.9 }),
        day('2026-06-03', 25, { ks: 0.5, rain_mm: 3 }),
      ]),
      zone(8, [
        day('2026-06-01', 60),
        day('2026-06-02', 58, { irrigation_mm: 4.5 }),
        day('2026-06-03', 57),
      ]),
    ]);

    expect(zoneDayStatuses(result, 2)).toEqual([
      {
        zoneId: 7,
        zoneName: 'Zone 7',
        cropName: 'Tomate',
        soilMoisturePercent: 25,
        startMoisturePercent: null,
        thirst: 'veryThirsty',
        thirstyDays: 2,
        rainMm: 3,
        irrigationMm: 0,
      },
      expect.objectContaining({ zoneId: 8, thirst: 'fine', thirstyDays: 0 }),
    ]);
    expect(zoneDayStatuses(result, 1)[0]).toEqual(
      expect.objectContaining({ thirst: 'thirsty', thirstyDays: 1 }),
    );
    expect(zoneDayStatuses(result, 1)[1].irrigationMm).toBe(4.5);
  });

  it('gives the starting moisture only on the first day', () => {
    const result = simulation([
      zone(7, [day('2026-06-10', 8), day('2026-06-11', 6)]),
    ]);
    const start = result.zones[0].initial_soil_moisture_percent;

    expect(zoneDayStatuses(result, 0)[0]).toEqual(
      expect.objectContaining({
        startMoisturePercent: start,
        soilMoisturePercent: 8,
      }),
    );
    expect(zoneDayStatuses(result, 1)[0].startMoisturePercent).toBeNull();
  });

  it('has no state outside the simulated days', () => {
    const result = simulation([zone(7, [day('2026-06-01', 50)])]);

    expect(zoneDayStatuses(result, 5)).toEqual([]);
    expect(zoneDayStatuses(null, 0)).toEqual([]);
  });
});
