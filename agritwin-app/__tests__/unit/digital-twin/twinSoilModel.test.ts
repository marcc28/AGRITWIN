import {
  cropCoefficient,
  extraterrestrialRadiation,
  forecastSoil,
  hargreavesEt0,
  skyOf,
} from '@/digital-twin/twinSoilModel';

// Expected values come from backend/services/twin_soil_water.py with the same
// inputs, so the app and the backend estimate the same soil.
const days = [
  { date: '2026-12-15', minC: 6, maxC: 14, rainMm: 0 },
  { date: '2026-12-16', minC: 5, maxC: 12, rainMm: 12 },
  { date: '2026-12-17', minC: 3, maxC: 20, rainMm: 0 },
];
const tomato = {
  status: 'planted' as const,
  plantedAt: '2026-10-01',
  harvestAt: '2027-01-09',
};

test('computes radiation and evapotranspiration like the backend', () => {
  expect(hargreavesEt0(8, 22, 41.6, '2026-07-15')).toBeCloseTo(4.69393, 4);
  expect(hargreavesEt0(22, 8, 41.6, '2026-07-15')).toBeCloseTo(4.69393, 4);
  expect(extraterrestrialRadiation(41.6, '2026-12-14')).toBeCloseTo(
    12.615537,
    4,
  );
});

test('uses the water of each crop stage', () => {
  expect(cropCoefficient(tomato, '2026-10-05')).toBeCloseTo(0.45);
  expect(cropCoefficient(tomato, '2026-11-10')).toBeCloseTo(0.95);
  expect(cropCoefficient(tomato, '2026-09-01')).toBeCloseTo(0.35);
  expect(
    cropCoefficient(
      { status: 'planted', plantedAt: null, harvestAt: null },
      '2026-10-05',
    ),
  ).toBe(1);
  expect(cropCoefficient(null, '2026-10-05')).toBe(0.35);
});

test('forecasts the soil moisture of a crop and of bare soil', () => {
  expect(
    forecastSoil(45, '2026-12-14', days, 41.6, 'loam', tomato).map((day) => [
      day.moisture,
      day.stress,
    ]),
  ).toEqual([
    [45, 0],
    [44.4, 0],
    [49.3, 0],
    [48.3, 0],
  ]);
  expect(
    forecastSoil(30, '2026-12-14', days, 41.6, 'Sandy ', null).map((day) => [
      day.moisture,
      day.stress,
    ]),
  ).toEqual([
    [30, 0.45],
    [29.8, 0.46],
    [39.3, 0.12],
    [38.8, 0.13],
  ]);
});

test('estimates nothing without a starting reading', () => {
  expect(forecastSoil(null, '2026-12-14', days, 41.6, null, tomato)).toEqual(
    ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'].map((date) => ({
      date,
      moisture: null,
      stress: null,
    })),
  );
});

test.each([
  ['Thunderstorm', 'storm'],
  ['Drizzle', 'rain'],
  ['Rain', 'rain'],
  ['Snow', 'snow'],
  ['Clear', 'clear'],
  ['Mist', 'fog'],
  ['Clouds', 'clouds'],
  [undefined, 'clouds'],
] as const)('groups the %s condition as %s', (main, sky) => {
  expect(skyOf(main)).toBe(sky);
});
