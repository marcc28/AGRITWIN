import {
  buildLocalForecast,
  forecastTemperatures,
  getTwinForecast,
  liveWeatherOf,
  loadTwinData,
  soilReadingOf,
  twinDays,
  type LiveWeather,
  type TwinForecast,
} from '@/digital-twin/twinForecast';
import type { TwinField, TwinZone } from '@/digital-twin/twinGeometry';
import {
  MOISTURE_STOPS,
  mixColor,
  moistureColor,
  wetness,
  wiltOf,
  SUFFERING_STRESS,
} from '@/digital-twin/twinLook';
import {
  getDashboard,
  getFieldWeather,
  type FieldWeather,
} from '@/services/api';
import { authenticatedFetch } from '@/services/auth';

jest.mock('@/services/auth', () => ({ authenticatedFetch: jest.fn() }));
jest.mock('@/services/api', () => ({
  getDashboard: jest.fn(),
  getFieldWeather: jest.fn(),
}));

const zone = (id: string): TwinZone => ({
  id,
  name: `Zone ${id}`,
  ring: [],
  status: 'planted',
  cropName: 'Tomate',
  cropKind: 'tomato',
  plantedAt: '2026-10-01',
  harvestAt: null,
});

const field = (zones: TwinZone[]): TwinField => ({
  id: 8,
  name: 'Hort',
  boundary: [],
  excluded: [],
  zones,
  width: 20,
  depth: 20,
});

const soilDays = (moisture: number) =>
  ['2026-12-14', '2026-12-15'].map((date, index) => ({
    date,
    soil_moisture_percent: moisture - index,
    water_stress: index * 0.5,
  }));

const forecast = (zones: TwinForecast['zones']): TwinForecast => ({
  field_id: 8,
  status: 'ok',
  simulated_data: true,
  days: [
    {
      date: '2026-12-14',
      temp_min_c: 4,
      temp_max_c: 15,
      rain_mm: 0,
      rain_probability_percent: 10,
      sky: 'clear',
    },
    {
      date: '2026-12-15',
      temp_min_c: 6,
      temp_max_c: 12,
      rain_mm: 7.5,
      rain_probability_percent: 90,
      sky: 'rain',
    },
  ],
  zones,
});

test('builds today and the next three days for every drawn zone', () => {
  const days = twinDays(
    field([zone('11'), zone('12')]),
    forecast([
      { zone_id: 11, is_virtual: false, days: soilDays(40) },
      { zone_id: 12, is_virtual: false, days: soilDays(60) },
    ]),
    '2026-12-14',
  );
  expect(days.map((day) => day.date)).toEqual([
    '2026-12-14',
    '2026-12-15',
    '2026-12-16',
    '2026-12-17',
  ]);
  expect(days[0].weather?.sky).toBe('clear');
  expect(days[1].weather).toEqual({
    sky: 'rain',
    minC: 6,
    maxC: 12,
    rainMm: 7.5,
    rainProbability: 90,
    windSpeed: null,
  });
  expect(days[1].soil).toEqual({
    '11': { moisture: 39, stress: 0.5 },
    '12': { moisture: 59, stress: 0.5 },
  });
  expect(days[3].weather).toBeNull();
  expect(days[3].soil['11']).toEqual({ moisture: null, stress: null });
});

test('matches the whole-garden zone of the backend', () => {
  const virtual = forecast([
    { zone_id: null, is_virtual: true, days: soilDays(30) },
  ]);
  expect(
    twinDays(field([zone('-1')]), virtual, '2026-12-14')[0].soil['-1'],
  ).toEqual({ moisture: 30, stress: 0 });
  expect(
    twinDays(field([zone('5')]), virtual, '2026-12-14')[0].soil['5'].moisture,
  ).toBe(30);
  expect(
    twinDays(field([zone('5'), zone('6')]), virtual, '2026-12-14')[0].soil['5']
      .moisture,
  ).toBeNull();
});

test('works without a forecast', () => {
  const days = twinDays(field([zone('11')]), null, '2026-12-14');
  expect(days).toHaveLength(4);
  expect(days.every((day) => day.weather === null)).toBe(true);
  expect(forecastTemperatures(null)).toEqual([]);
  expect(forecastTemperatures(forecast([]))[1]).toEqual({
    date: '2026-12-15',
    minC: 6,
    maxC: 12,
  });
});

test('loads the forecast of a garden with the session token', async () => {
  (authenticatedFetch as jest.Mock).mockResolvedValueOnce({
    ok: true,
    json: async () => forecast([]),
  });
  await expect(getTwinForecast(8, 'token')).resolves.toMatchObject({
    field_id: 8,
  });
  expect(authenticatedFetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/v1\/fields\/8\/twin-forecast$/),
    { headers: { Authorization: 'Bearer token' } },
  );

  (authenticatedFetch as jest.Mock).mockResolvedValueOnce({
    ok: false,
    json: async () => ({ detail: 'Field not found' }),
  });
  await expect(getTwinForecast(9, 'token')).rejects.toThrow('Field not found');

  (authenticatedFetch as jest.Mock).mockResolvedValueOnce({
    ok: false,
    json: async () => {
      throw new Error('not json');
    },
  });
  await expect(getTwinForecast(9, 'token')).rejects.toThrow(
    'Could not load the twin forecast',
  );
});

test('mixes colours and maps moisture and stress to 0-1', () => {
  expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080');
  expect(mixColor('#102030', '#ffffff', -1)).toBe('#102030');
  expect(mixColor('#102030', '#ffffff', 2)).toBe('#ffffff');
  expect(wetness(15)).toBe(0);
  expect(wetness(42.5)).toBe(0.5);
  expect(wetness(90)).toBe(1);
  expect(wiltOf(null)).toBe(0);
  expect(wiltOf(0.1)).toBe(0);
  expect(wiltOf(0.5)).toBeCloseTo(0.5);
  expect(wiltOf(1)).toBe(1);
  expect(wiltOf(SUFFERING_STRESS)).toBeGreaterThan(0);
});

test('paints moisture as pale dry soil and dark wet soil', () => {
  expect(moistureColor(15)).toBe('#d7b48a');
  expect(moistureColor(70)).toBe('#4e3018');
  expect(moistureColor(15)).toBe(MOISTURE_STOPS[0][1]);
  expect(moistureColor(70)).toBe(MOISTURE_STOPS[MOISTURE_STOPS.length - 1][1]);
  expect(moistureColor(100)).toBe(MOISTURE_STOPS[MOISTURE_STOPS.length - 1][1]);
  expect(moistureColor(45.25)).toBe(MOISTURE_STOPS[2][1]);
});

const live = (values: Partial<LiveWeather> = {}): LiveWeather => ({
  sky: 'rain',
  temperature: 9,
  isDay: true,
  rainLastHourMm: 1,
  windSpeed: 7,
  observedAt: '2026-12-14T10:00:00Z',
  ...values,
});

test('shows the weather of right now on today and the forecast after', () => {
  const days = twinDays(
    field([zone('11')]),
    forecast([{ zone_id: 11, is_virtual: false, days: soilDays(40) }]),
    '2026-12-14',
    live(),
  );
  expect(days[0].live?.sky).toBe('rain');
  expect(days[0].scene).toEqual({
    sky: 'rain',
    night: false,
    precipitationMm: 8,
    windSpeed: 7,
    snowCover: 0,
  });
  expect(days[1].live).toBeNull();
  expect(days[1].scene).toEqual({
    sky: 'rain',
    night: false,
    precipitationMm: 7.5,
    windSpeed: 2,
    snowCover: 0,
  });
  expect(days[3].scene).toBeNull();

  const night = twinDays(
    field([zone('11')]),
    null,
    '2026-12-14',
    live({ sky: 'clear', isDay: false }),
  );
  expect(night[0].scene).toMatchObject({
    sky: 'clear',
    night: true,
    precipitationMm: 0,
  });
});

test('covers the ground with snow and lets it melt slowly while freezing', () => {
  const snowy: TwinForecast = {
    ...forecast([]),
    days: [
      {
        date: '2026-12-14',
        temp_min_c: -4,
        temp_max_c: 1,
        rain_mm: 6,
        rain_probability_percent: 90,
        sky: 'snow',
        wind_speed: 3,
      },
      {
        date: '2026-12-15',
        temp_min_c: -5,
        temp_max_c: 2,
        rain_mm: 0,
        rain_probability_percent: 0,
        sky: 'clear',
      },
      {
        date: '2026-12-16',
        temp_min_c: 4,
        temp_max_c: 12,
        rain_mm: 0,
        rain_probability_percent: 0,
        sky: 'clear',
      },
    ],
  };
  const [today, cold, mild] = twinDays(field([]), snowy, '2026-12-14');
  expect(today.scene?.snowCover).toBeCloseTo(0.95);
  expect(today.scene?.windSpeed).toBe(3);
  expect(cold.scene?.snowCover).toBeCloseTo(0.665);
  expect(mild.scene?.snowCover).toBe(0);
});

const weatherResponse = (values: Partial<FieldWeather> = {}): FieldWeather =>
  ({
    location: { latitude: 41.6 },
    current: {
      observed_at: '2026-12-14T10:00:00Z',
      temperature: 11.4,
      rain_last_hour_mm: 0.4,
      condition: { main: 'Drizzle' },
      wind: { speed: 5 },
      is_day: false,
    },
    daily: [
      ['2026-12-14', 6, 14, 0, 'Clear'],
      ['2026-12-15', 6, 14, 0, 'Clouds'],
      ['2026-12-16', 5, 12, 12, 'Rain'],
      ['2026-12-17', 3, 20, 0, 'Clear'],
      ['2026-12-18', 3, 20, 0, 'Clear'],
    ].map(([date, min, max, rain, main]) => ({
      date: `${date}T00:00:00Z`,
      temp_min: min,
      temp_max: max,
      rain_mm: rain,
      rain_probability: 40,
      condition: { main },
      wind: { speed: 4 },
    })),
    ...values,
  }) as unknown as FieldWeather;

test('reads the current weather and a recent soil reading', () => {
  expect(liveWeatherOf(weatherResponse())).toEqual({
    sky: 'rain',
    temperature: 11.4,
    isDay: false,
    rainLastHourMm: 0.4,
    windSpeed: 5,
    observedAt: '2026-12-14T10:00:00Z',
  });
  expect(liveWeatherOf(weatherResponse({ current: null as never }))).toBeNull();

  const now = Date.parse('2026-12-14T12:00:00Z');
  const latest = {
    timestamp: '2026-12-14T11:50:00Z',
    temperature: 12,
    air_humidity: 60,
    soil_humidity: 37,
    light: 300,
  };
  expect(soilReadingOf({ latest, simulated: true }, now)).toEqual({
    moisture: 37,
    measuredAt: latest.timestamp,
    simulated: true,
  });
  expect(soilReadingOf({ latest: null }, now)).toBeNull();
  expect(
    soilReadingOf(
      { latest: { ...latest, timestamp: '2026-12-10T08:00:00Z' } },
      now,
    ),
  ).toBeNull();
});

const tomatoZone: TwinZone = {
  ...zone('11'),
  plantedAt: '2026-10-01',
  harvestAt: '2027-01-09',
};
const garden: TwinField = {
  ...field([tomatoZone, { ...zone('12'), status: 'empty', cropKind: null }]),
  soilType: 'loam',
  latitude: 41.6,
};

test('estimates the next days in the app with the backend model', () => {
  const local = buildLocalForecast(garden, weatherResponse(), {
    moisture: 45,
    measuredAt: '2026-12-14T09:00:00Z',
    simulated: true,
  });
  expect(local.status).toBe('ok');
  expect(local.simulated_data).toBe(true);
  expect(local.days).toHaveLength(4);
  expect(local.days[2]).toEqual({
    date: '2026-12-16',
    temp_min_c: 5,
    temp_max_c: 12,
    rain_mm: 12,
    rain_probability_percent: 40,
    sky: 'rain',
    wind_speed: 4,
  });
  expect(local.zones[0].zone_id).toBe(11);
  // Same numbers as backend/services/twin_soil_water.py for this tomato.
  expect(local.zones[0].days.map((day) => day.soil_moisture_percent)).toEqual([
    45, 44.4, 49.3, 48.3,
  ]);
  expect(local.zones[1].days[3].soil_moisture_percent).toBeGreaterThan(48.3);

  const noReading = buildLocalForecast(garden, weatherResponse(), null);
  expect(noReading.status).toBe('no_soil_reading');
  expect(noReading.soil_reading).toBeNull();
  expect(noReading.zones[0].days[1].soil_moisture_percent).toBeNull();

  const whole = buildLocalForecast(
    field([{ ...zone('-1') }]),
    weatherResponse({ daily: [] }),
    null,
  );
  expect(whole.status).toBe('no_weather');
  expect(whole.zones[0]).toMatchObject({ zone_id: null, is_virtual: true });
});

describe('loadTwinData', () => {
  const dashboard = {
    latest: {
      timestamp: new Date().toISOString(),
      temperature: 12,
      air_humidity: 60,
      soil_humidity: 45,
      light: 300,
    },
    simulated: false,
  };

  beforeEach(() => {
    (getFieldWeather as jest.Mock).mockResolvedValue(weatherResponse());
    (getDashboard as jest.Mock).mockResolvedValue(dashboard);
  });

  test('prefers the forecast of the backend', async () => {
    (authenticatedFetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        ...forecast([]),
        soil_reading: {
          soil_moisture_percent: 52,
          measured_at: '2026-12-14T09:00:00Z',
          device_count: 2,
        },
      }),
    });
    const data = await loadTwinData(garden, 'token', 'es');
    expect(data.source).toBe('backend');
    expect(data.forecast?.days).toHaveLength(2);
    expect(data.reading).toEqual({
      moisture: 52,
      measuredAt: '2026-12-14T09:00:00Z',
      simulated: true,
    });
    expect(data.live?.sky).toBe('rain');
    expect(getFieldWeather).toHaveBeenCalledWith(8, 'es', 4);
  });

  test('computes the forecast in the app when the backend has none', async () => {
    (authenticatedFetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ detail: 'Not Found' }),
    });
    const data = await loadTwinData(garden, 'token', 'es');
    expect(data.source).toBe('app');
    expect(data.reading?.moisture).toBe(45);
    expect(data.forecast?.zones[0].days[0].soil_moisture_percent).toBe(45);
  });

  test('never throws, even without any data', async () => {
    (authenticatedFetch as jest.Mock).mockRejectedValueOnce(new Error('down'));
    (getFieldWeather as jest.Mock).mockRejectedValueOnce(new Error('down'));
    (getDashboard as jest.Mock).mockRejectedValueOnce(new Error('down'));
    await expect(loadTwinData(garden, 'token', 'es')).resolves.toEqual({
      forecast: null,
      live: null,
      reading: null,
      source: null,
    });
  });
});
