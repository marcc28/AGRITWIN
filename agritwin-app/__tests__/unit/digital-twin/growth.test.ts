import {
  GROWTH_PROFILES,
  GROWTH_STAGES,
  STAGE_COLORS,
  addDays,
  dayGrowthFactor,
  growthVisual,
  localToday,
  stageOf,
  zoneGrowth,
  type GrowthVisual,
} from '@/digital-twin/growth';
import type { TwinZone } from '@/digital-twin/twinGeometry';

const isAdult = (visual: GrowthVisual) =>
  visual.size === 1 && visual.fruit === 'ripe' && !visual.mound;

const tomato: Pick<
  TwinZone,
  'status' | 'cropName' | 'cropKind' | 'plantedAt' | 'harvestAt'
> = {
  status: 'planted',
  cropName: 'Tomate',
  cropKind: 'tomato' as const,
  plantedAt: '2026-06-01',
  harvestAt: '2026-09-19',
};

test('has a growth profile for every drawn crop and a colour for every stage', () => {
  for (const profile of Object.values(GROWTH_PROFILES)) {
    expect(profile.cycleDays).toBeGreaterThan(0);
  }
  expect(Object.keys(STAGE_COLORS)).toEqual(GROWTH_STAGES);
});

test('formats dates as calendar days without time zone drift', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  expect(localToday(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  expect(() => addDays('soon', 1)).toThrow('Invalid date');
});

test.each([
  [0, 'seed'],
  [0.09, 'seed'],
  [0.1, 'seedling'],
  [0.45, 'growing'],
  [0.75, 'flowering'],
  [0.9, 'ready'],
  [1.4, 'ready'],
] as const)('progress %s is the %s stage', (progress, stage) => {
  expect(stageOf(progress)).toBe(stage);
});

test('uses the calendar for today', () => {
  expect(zoneGrowth(tomato, '2026-06-01')).toMatchObject({
    kind: 'staged',
    stage: 'seed',
    progress: 0,
  });
  expect(zoneGrowth(tomato, '2026-07-26')).toMatchObject({
    stage: 'growing',
    progress: 0.5,
    estimatedHarvest: false,
    overdue: false,
  });
  expect(zoneGrowth(tomato, '2026-10-01')).toMatchObject({
    stage: 'ready',
    overdue: true,
  });
});

test('uses the typical cycle when there is no harvest date', () => {
  expect(
    zoneGrowth({ ...tomato, harvestAt: null }, '2026-06-01'),
  ).toMatchObject({
    harvestAt: addDays('2026-06-01', GROWTH_PROFILES.tomato.cycleDays),
    estimatedHarvest: true,
  });
  expect(
    zoneGrowth({ ...tomato, harvestAt: '2026-05-01' }, '2026-06-01'),
  ).toMatchObject({ estimatedHarvest: true });
});

test('separates crops without a date, planned crops and empty zones', () => {
  expect(zoneGrowth({ ...tomato, plantedAt: null }, '2026-06-01')).toEqual({
    kind: 'noDate',
  });
  expect(zoneGrowth({ ...tomato, plantedAt: 'later' }, '2026-06-01')).toEqual({
    kind: 'noDate',
  });
  expect(zoneGrowth(tomato, '2026-05-30')).toEqual({
    kind: 'planned',
    plantedAt: '2026-06-01',
  });
  expect(zoneGrowth(tomato, '2026-05-30', 2)).toMatchObject({
    kind: 'staged',
    stage: 'seed',
  });
  expect(
    zoneGrowth({ ...tomato, status: 'empty', cropName: null }, '2026-06-01'),
  ).toBeNull();
});

test('a planned crop waits for its planting day and then grows', () => {
  const planned = { ...tomato, status: 'planned' as const };
  expect(zoneGrowth({ ...planned, plantedAt: null }, '2026-06-01')).toEqual({
    kind: 'planned',
    plantedAt: null,
  });
  expect(zoneGrowth(planned, '2026-05-20')).toEqual({
    kind: 'planned',
    plantedAt: '2026-06-01',
  });
  expect(zoneGrowth(planned, '2026-07-26')).toMatchObject({
    kind: 'staged',
    stage: 'growing',
  });
});

test('counts forecast days by degree-days', () => {
  expect(dayGrowthFactor('tomato', { date: 'x', minC: 15, maxC: 25 })).toBe(1);
  expect(dayGrowthFactor('tomato', { date: 'x', minC: 2, maxC: 9 })).toBe(0);
  expect(dayGrowthFactor('tomato', { date: 'x', minC: 28, maxC: 40 })).toBe(
    1.9,
  );
  expect(dayGrowthFactor('lettuce', { date: 'x', minC: 30, maxC: 45 })).toBe(2);

  const cold = [
    { date: '2026-07-27', minC: 2, maxC: 8 },
    { date: '2026-07-28', minC: 2, maxC: 8 },
  ];
  const warm = cold.map((day) => ({ ...day, minC: 22, maxC: 30 }));
  const today = zoneGrowth(tomato, '2026-07-26');
  const afterCold = zoneGrowth(tomato, '2026-07-26', 2, cold);
  const afterWarm = zoneGrowth(tomato, '2026-07-26', 2, warm);
  const withoutForecast = zoneGrowth(tomato, '2026-07-26', 2);
  if (
    today?.kind !== 'staged' ||
    afterCold?.kind !== 'staged' ||
    afterWarm?.kind !== 'staged' ||
    withoutForecast?.kind !== 'staged'
  )
    throw new Error('Expected staged growth');
  expect(afterCold.progress).toBe(today.progress);
  expect(afterWarm.progress).toBeGreaterThan(withoutForecast.progress);
  expect(withoutForecast.progress).toBeCloseTo(today.progress + 2 / 110);
});

test('draws plants smaller in early stages and adult without a date', () => {
  expect(growthVisual(null)).toEqual({ size: 1, fruit: 'ripe', mound: false });
  expect(isAdult(growthVisual({ kind: 'noDate' }))).toBe(true);
  expect(growthVisual({ kind: 'planned', plantedAt: '2026-06-01' }).size).toBe(
    0,
  );
  const at = (day: string) => growthVisual(zoneGrowth(tomato, day));
  expect(at('2026-06-02')).toEqual({ size: 0.12, fruit: 'none', mound: true });
  expect(at('2026-06-25').size).toBeGreaterThan(0.2);
  expect(at('2026-07-26').fruit).toBe('none');
  expect(at('2026-08-25').fruit).toBe('green');
  expect(isAdult(at('2026-09-15'))).toBe(true);
  const sizes = ['2026-06-12', '2026-07-01', '2026-08-01', '2026-09-01'].map(
    (day) => at(day).size,
  );
  expect([...sizes].sort((a, b) => a - b)).toEqual(sizes);
});
