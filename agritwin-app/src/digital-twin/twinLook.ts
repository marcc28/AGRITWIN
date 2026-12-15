import type { Sky } from './twinForecast';
import type { CropKind } from './twinGeometry';

/** Soil moisture of the backend water balance (twin_soil_water.py). */
const WILTING_POINT_PERCENT = 15;
const FIELD_CAPACITY_PERCENT = 70;

/** Below this water stress the plant does not show it yet. */
const STRESS_VISIBLE_FROM = 0.2;
const STRESS_FULL_AT = 0.8;
/** A plant counts as suffering from this water stress on. */
export const SUFFERING_STRESS = 0.3;

export const LOOK_COLORS = {
  tilledDry: '#c9a877',
  tilledWet: '#5c3f27',
  grassDry: '#cbc488',
  grassWet: '#86b062',
  wiltedLeaf: '#cdb64a',
  sun: '#ffd65c',
  sunGlow: '#fff1b8',
  moon: '#eef2ff',
  snow: '#f5f8fb',
  puddle: '#6f93b3',
  meadow: '#8fae62',
  meadowDry: '#b5b27a',
  fence: '#8a6a48',
  lightning: '#f4f7ff',
};

/** Moisture map: pale dry soil, darker brown as it gets wetter. */
export const MOISTURE_STOPS: [number, string][] = [
  [0, '#d7b48a'],
  [0.3, '#c49262'],
  [0.55, '#a06a3c'],
  [0.8, '#7a4e2b'],
  [1, '#4e3018'],
];

export const CROP_EMOJI: Record<CropKind, string> = {
  tomato: '🍅',
  pepper: '🫑',
  eggplant: '🍆',
  corn: '🌽',
  sunflower: '🌻',
  wheat: '🌾',
  barley: '🌾',
  rice: '🌾',
  lettuce: '🥬',
  cabbage: '🥬',
  broccoli: '🥦',
  cauliflower: '🥦',
  carrot: '🥕',
  onion: '🧅',
  potato: '🥔',
  pumpkin: '🎃',
  cucumber: '🥒',
  strawberry: '🍓',
  grape: '🍇',
  soy: '🫘',
  apple: '🍎',
  orange: '🍊',
  lemon: '🍋',
  generic: '🌱',
};

export const SKY_ICON: Record<
  Sky,
  { day: string; night: string; color: string }
> = {
  clear: { day: 'sunny', night: 'moon', color: '#E9A21B' },
  clouds: { day: 'partly-sunny', night: 'cloudy-night', color: '#7C8A96' },
  rain: { day: 'rainy', night: 'rainy', color: '#3F7FB5' },
  storm: { day: 'thunderstorm', night: 'thunderstorm', color: '#5B5F9E' },
  snow: { day: 'snow', night: 'snow', color: '#6FA8D6' },
  fog: { day: 'cloud', night: 'cloud', color: '#8F969B' },
};

export const NIGHT_LOOK = {
  background: '#1c2a40',
  zenith: '#050b18',
  light: 0.42,
};

function channels(hex: string) {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

/** `from` at 0, `to` at 1. */
export function mixColor(from: string, to: string, share: number) {
  const a = channels(from);
  const b = channels(to);
  const t = clamp01(share);
  return `#${a
    .map((channel, index) =>
      Math.round(channel + (b[index] - channel) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** 0 at the wilting point, 1 at field capacity. */
export function wetness(moisturePercent: number) {
  return clamp01(
    (moisturePercent - WILTING_POINT_PERCENT) /
      (FIELD_CAPACITY_PERCENT - WILTING_POINT_PERCENT),
  );
}

/** Colour of a zone: wet soil is darker. Without a moisture value, `fallback`. */
export function soilColor(
  moisture: number | null,
  planted: boolean,
  fallback: string,
) {
  if (moisture === null) return fallback;
  return planted
    ? mixColor(LOOK_COLORS.tilledDry, LOOK_COLORS.tilledWet, wetness(moisture))
    : mixColor(LOOK_COLORS.grassDry, LOOK_COLORS.grassWet, wetness(moisture));
}

/** Colour of the moisture map for a soil moisture percentage. */
export function moistureColor(moisture: number) {
  const share = wetness(moisture);
  for (let i = 1; i < MOISTURE_STOPS.length; i++) {
    const [to, toColor] = MOISTURE_STOPS[i];
    const [from, fromColor] = MOISTURE_STOPS[i - 1];
    if (share <= to)
      return mixColor(fromColor, toColor, (share - from) / (to - from));
  }
  return MOISTURE_STOPS[MOISTURE_STOPS.length - 1][1];
}

/**
 * How far the plants lean, in radians, for a wind speed in m/s.
 * Calm air leaves them still. Strong wind bends them hard, and it stops
 * growing past 20 m/s.
 */
export function swayOf(windSpeed: number): number {
  const speed = Math.min(Math.max(windSpeed, 0), 20);
  if (speed < 0.5) return 0;
  return Math.pow(speed / 20, 1.2) * 0.7;
}

/** 0-1: how much a plant bends and turns yellow for its water stress. */
export function wiltOf(stress: number | null) {
  if (stress === null) return 0;
  return clamp01(
    (stress - STRESS_VISIBLE_FROM) / (STRESS_FULL_AT - STRESS_VISIBLE_FROM),
  );
}

export type SkyLook = {
  /** Colour of the sky at the horizon; the scene background. */
  background: string;
  /** Colour of the sky straight up. */
  zenith: string;
  /** Multiplies the scene lights. */
  light: number;
  clouds: number;
  cloudColor: string;
  sun: boolean;
  precipitation: 'none' | 'rain' | 'snow';
  fog: boolean;
};

export const SKY_LOOK: Record<Sky, SkyLook> = {
  clear: {
    background: '#d7e9f5',
    zenith: '#4f95d8',
    light: 1,
    clouds: 0,
    cloudColor: '#ffffff',
    sun: true,
    precipitation: 'none',
    fog: false,
  },
  clouds: {
    background: '#dfe6ea',
    zenith: '#86abcb',
    light: 0.85,
    clouds: 7,
    cloudColor: '#f7f8fa',
    sun: true,
    precipitation: 'none',
    fog: false,
  },
  rain: {
    background: '#aab4bb',
    zenith: '#6b7782',
    light: 0.7,
    clouds: 10,
    cloudColor: '#a9b1b8',
    sun: false,
    precipitation: 'rain',
    fog: false,
  },
  storm: {
    background: '#7f8a92',
    zenith: '#353e46',
    light: 0.55,
    clouds: 12,
    cloudColor: '#737c84',
    sun: false,
    precipitation: 'rain',
    fog: false,
  },
  snow: {
    background: '#e4e9ed',
    zenith: '#a6b4bf',
    light: 0.85,
    clouds: 9,
    cloudColor: '#e9edf0',
    sun: false,
    precipitation: 'snow',
    fog: false,
  },
  fog: {
    background: '#d8dbdb',
    zenith: '#c6cbcd',
    light: 0.75,
    clouds: 0,
    cloudColor: '#ffffff',
    sun: false,
    precipitation: 'none',
    fog: true,
  },
};
