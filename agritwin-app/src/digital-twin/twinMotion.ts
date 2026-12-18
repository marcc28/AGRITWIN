import type { ZoneGrowth } from './growth';
import type { SceneWeather, TwinDayView } from './twinForecast';

/**
 * Wind below this only leans the plants a little. It does not need a new
 * frame every tick. Metres per second.
 */
export const MOVING_WIND_MS = 6;

/** A smaller soil change does not change the colour enough to redraw. */
const MOISTURE_STEP = 2;
const STRESS_STEP = 0.05;

/**
 * Rain, snow, storms and strong wind are the picture that moves.
 * A calm garden is one frame until the data changes.
 */
export function sceneMoves(scene: SceneWeather | null | undefined): boolean {
  if (!scene) return false;
  if (scene.sky === 'rain' || scene.sky === 'storm' || scene.sky === 'snow')
    return true;
  if (scene.precipitationMm > 0) return true;
  return scene.windSpeed >= MOVING_WIND_MS;
}

export function twinFrameloop(
  animate: boolean,
  scene: SceneWeather | null | undefined,
): 'always' | 'demand' {
  return animate && sceneMoves(scene) ? 'always' : 'demand';
}

function bucket(value: number | null | undefined, step: number): string {
  if (value == null || !Number.isFinite(value)) return '';
  return String(Math.round(value / step));
}

function growthKey(state: ZoneGrowth | null | undefined): string {
  if (!state) return '';
  if (state.kind === 'staged')
    return `staged:${state.stage}:${Math.round(state.progress * 20)}`;
  if (state.kind === 'planned') return `planned:${state.plantedAt ?? ''}`;
  return state.kind;
}

/**
 * Identity of the still picture. Humidity moves in steps of a few points,
 * so a noisy reading does not ask for another frame.
 */
export function twinPictureKey(input: {
  field: { id: number; width: number; depth: number; zones: unknown[] };
  day: TwinDayView | null;
  growth: Record<string, ZoneGrowth | null>;
  selectedZoneId: string | null;
}): string {
  const scene = input.day?.scene;
  const soil = input.day?.soil ?? {};
  const zones = Object.keys(soil)
    .sort((left, right) => left.localeCompare(right))
    .map(
      (id) =>
        `${id}:${bucket(soil[id]?.moisture, MOISTURE_STEP)}:${bucket(soil[id]?.stress, STRESS_STEP)}`,
    )
    .join(',');
  const growth = Object.keys(input.growth)
    .sort((left, right) => left.localeCompare(right))
    .map((id) => `${id}:${growthKey(input.growth[id])}`)
    .join(',');
  return [
    input.field.id,
    Math.round(input.field.width),
    Math.round(input.field.depth),
    input.field.zones.length,
    input.day?.offset ?? '',
    scene?.sky ?? '',
    scene?.night ? 'night' : 'day',
    scene ? Math.round(scene.precipitationMm) : '',
    scene ? Math.round(scene.windSpeed) : '',
    scene ? Math.round(scene.snowCover * 10) : '',
    zones,
    growth,
    input.selectedZoneId ?? '',
  ].join('|');
}
