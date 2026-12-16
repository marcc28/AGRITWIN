import type { CropKind, TwinZone } from './twinGeometry';

export type GrowthStage =
  'seed' | 'seedling' | 'growing' | 'flowering' | 'ready';

export const GROWTH_STAGES: GrowthStage[] = [
  'seed',
  'seedling',
  'growing',
  'flowering',
  'ready',
];

/** Forecast temperatures of one day, in °C. `date` is YYYY-MM-DD. */
export type DayTemperature = { date: string; minC: number; maxC: number };

export type ZoneGrowth =
  | {
      kind: 'staged';
      stage: GrowthStage;
      /** 0 at planting, 1 at the expected harvest. Can pass 1 when overdue. */
      progress: number;
      plantedAt: string;
      harvestAt: string;
      /** The harvest date comes from the typical cycle, not from the user. */
      estimatedHarvest: boolean;
      overdue: boolean;
    }
  | { kind: 'noDate' }
  | { kind: 'planned'; plantedAt: string | null };

export type GrowthVisual = {
  /** 0-1 share of the adult plant size. */
  size: number;
  fruit: 'none' | 'green' | 'ripe';
  /** A freshly sown row: a small soil mound under the sprout. */
  mound: boolean;
};

type GrowthProfile = { baseTempC: number; cycleDays: number };

/**
 * Approximate base temperature (no growth below it) and days from planting to
 * harvest. The cycle is only used when the user did not set a harvest date.
 */
export const GROWTH_PROFILES: Record<CropKind, GrowthProfile> = {
  tomato: { baseTempC: 10, cycleDays: 110 },
  corn: { baseTempC: 10, cycleDays: 120 },
  wheat: { baseTempC: 4, cycleDays: 220 },
  strawberry: { baseTempC: 5, cycleDays: 90 },
  sunflower: { baseTempC: 6, cycleDays: 110 },
  lettuce: { baseTempC: 4, cycleDays: 60 },
  potato: { baseTempC: 7, cycleDays: 110 },
  pumpkin: { baseTempC: 10, cycleDays: 110 },
  carrot: { baseTempC: 5, cycleDays: 80 },
  onion: { baseTempC: 5, cycleDays: 120 },
  eggplant: { baseTempC: 12, cycleDays: 120 },
  cucumber: { baseTempC: 12, cycleDays: 60 },
  rice: { baseTempC: 10, cycleDays: 130 },
  barley: { baseTempC: 4, cycleDays: 120 },
  soy: { baseTempC: 10, cycleDays: 120 },
  apple: { baseTempC: 5, cycleDays: 150 },
  orange: { baseTempC: 13, cycleDays: 240 },
  lemon: { baseTempC: 13, cycleDays: 240 },
  grape: { baseTempC: 10, cycleDays: 160 },
  broccoli: { baseTempC: 5, cycleDays: 80 },
  cauliflower: { baseTempC: 5, cycleDays: 90 },
  cabbage: { baseTempC: 5, cycleDays: 90 },
  pepper: { baseTempC: 10, cycleDays: 110 },
  generic: { baseTempC: 8, cycleDays: 100 },
};

/** Above this temperature a day does not add more growth. */
const MAX_GROWTH_TEMP_C = 30;
/** Degree-days of an average growing day: 10 °C above the base. */
const REFERENCE_DEGREE_DAYS = 10;
/** A very warm day counts at most twice an average day. */
const MAX_DAY_FACTOR = 2;

const STAGE_LIMITS: [GrowthStage, number][] = [
  ['seed', 0.1],
  ['seedling', 0.3],
  ['growing', 0.6],
  ['flowering', 0.9],
];

const DAY_MS = 86_400_000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

function dayNumber(value: string): number | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const time = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  return Number.isFinite(time) ? Math.round(time / DAY_MS) : null;
}

function isoDate(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const day = dayNumber(date);
  if (day === null) throw new Error(`Invalid date: ${date}`);
  return isoDate(day + days);
}

/** Today's date on this device, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * How much one forecast day counts compared with an average growing day,
 * using degree-days capped at MAX_GROWTH_TEMP_C.
 */
export function dayGrowthFactor(kind: CropKind, temperature: DayTemperature) {
  const base = GROWTH_PROFILES[kind].baseTempC;
  const high = Math.min(temperature.maxC, MAX_GROWTH_TEMP_C);
  const low = Math.min(Math.max(temperature.minC, base), high);
  const degreeDays = Math.max(0, (high + low) / 2 - base);
  return Math.min(MAX_DAY_FACTOR, degreeDays / REFERENCE_DEGREE_DAYS);
}

export function stageOf(progress: number): GrowthStage {
  for (const [stage, limit] of STAGE_LIMITS) if (progress < limit) return stage;
  return 'ready';
}

/**
 * Growth of a zone on `today + dayOffset`.
 *
 * Today comes from the calendar: days since planting over days to harvest.
 * Each following day adds its degree-days from `temperatures`; a day without a
 * forecast counts as an average day. Returns null for a zone without a crop.
 * A planned crop whose planting day has come grows like a planted one.
 */
export function zoneGrowth(
  zone: Pick<
    TwinZone,
    'status' | 'cropName' | 'cropKind' | 'plantedAt' | 'harvestAt'
  >,
  today: string,
  dayOffset = 0,
  temperatures: DayTemperature[] = [],
): ZoneGrowth | null {
  if (zone.status === 'empty' || !zone.cropName) return null;
  const planted = zone.plantedAt ? dayNumber(zone.plantedAt) : null;
  const start = dayNumber(today);
  if (planted === null || start === null)
    return zone.status === 'planned'
      ? { kind: 'planned', plantedAt: null }
      : { kind: 'noDate' };

  const kind = zone.cropKind ?? 'generic';
  const declaredHarvest = zone.harvestAt ? dayNumber(zone.harvestAt) : null;
  const harvest =
    declaredHarvest !== null && declaredHarvest > planted
      ? declaredHarvest
      : planted + GROWTH_PROFILES[kind].cycleDays;
  const duration = harvest - planted;
  const target = start + Math.max(0, Math.round(dayOffset));
  if (target < planted) return { kind: 'planned', plantedAt: isoDate(planted) };

  const byDate = new Map(temperatures.map((entry) => [entry.date, entry]));
  let progress = (start - planted) / duration;
  for (let day = start + 1; day <= target; day++) {
    const forecast = byDate.get(isoDate(day));
    const counts =
      day <= planted || !forecast ? 1 : dayGrowthFactor(kind, forecast);
    progress += counts / duration;
  }
  progress = Math.max(0, progress);
  return {
    kind: 'staged',
    stage: stageOf(progress),
    progress,
    plantedAt: isoDate(planted),
    harvestAt: isoDate(harvest),
    estimatedHarvest: declaredHarvest === null || declaredHarvest <= planted,
    overdue: progress > 1,
  };
}

const ADULT: GrowthVisual = { size: 1, fruit: 'ripe', mound: false };

function between(
  progress: number,
  from: number,
  to: number,
  a: number,
  b: number,
) {
  const share = Math.min(1, Math.max(0, (progress - from) / (to - from)));
  return a + (b - a) * share;
}

/** How big a plant is drawn. A zone without a planting date is drawn adult. */
export function growthVisual(growth: ZoneGrowth | null): GrowthVisual {
  if (!growth || growth.kind === 'noDate') return ADULT;
  if (growth.kind === 'planned')
    return { size: 0, fruit: 'none', mound: false };
  const { progress } = growth;
  switch (growth.stage) {
    case 'seed':
      return { size: 0.12, fruit: 'none', mound: true };
    case 'seedling':
      return {
        size: between(progress, 0.1, 0.3, 0.2, 0.35),
        fruit: 'none',
        mound: false,
      };
    case 'growing':
      return {
        size: between(progress, 0.3, 0.6, 0.35, 0.85),
        fruit: 'none',
        mound: false,
      };
    case 'flowering':
      return {
        size: between(progress, 0.6, 0.9, 0.85, 1),
        fruit: 'green',
        mound: false,
      };
    default:
      return ADULT;
  }
}

export const STAGE_COLORS: Record<GrowthStage, string> = {
  seed: '#8b6b4a',
  seedling: '#a8c97f',
  growing: '#5f9a4c',
  flowering: '#e2b443',
  ready: '#d2553a',
};
