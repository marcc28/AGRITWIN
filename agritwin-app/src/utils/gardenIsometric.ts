// utils/gardenIsometric.ts
// Builds a 3D-looking (isometric) scene of the garden for one simulated day: the field
// as a slab of soil, each zone as a raised bed coloured by its soil moisture, and small
// plants that turn yellow and droop when the zone is short of water.
// Pure function: the component only draws the shapes it returns.

import type { GardenProjection } from './gardenProjection';
import {
  formatNumber,
  moistureColor,
  STRESS_COLOR,
  wetness,
  type ZoneStates,
} from './waterSimulation';

export const BASE_HEIGHT = 18;
export const BED_HEIGHT = 46;
export const MAX_PLANTS_PER_ZONE = 16;
const SCENE_PADDING = 30;
// Room above the beds for the plants and the moisture labels.
const TOP_ROOM = 170;
const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;

export const SOIL_COLOR = '#B99B72';
export const EMPTY_BED_COLOR = '#C9B89A';
const EDGE_COLOR = '#3B2C20';
const SELECTED_COLOR = '#1F3D2B';

export type ScenePolygon = {
  kind: 'polygon';
  key: string;
  points: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  zoneId?: number;
};

export type ScenePlant = {
  kind: 'plant';
  key: string;
  zoneId: number;
  x: number;
  y: number;
  stressed: boolean;
  leafColor: string;
  headColor: string;
  /** Stem height: shorter when the plant is short of water. */
  height: number;
};

export type SceneLabel = {
  kind: 'label';
  key: string;
  zoneId: number;
  x: number;
  y: number;
  text: string;
  stressed: boolean;
};

export type SceneItem = ScenePolygon | ScenePlant | SceneLabel;

export type GardenScene = {
  viewBox: string;
  width: number;
  height: number;
  items: SceneItem[];
};

type Point = { x: number; y: number };

function iso(point: Point, z = 0): Point {
  return { x: (point.x - point.y) * COS30, y: (point.x + point.y) * SIN30 - z };
}

function toPoints(text: string): Point[] {
  return text.split(' ').map((pair) => {
    const [x, y] = pair.split(',').map(Number);
    return { x, y };
  });
}

function asText(points: Point[]): string {
  return points
    .map((p) => `${Math.round(p.x * 10) / 10},${Math.round(p.y * 10) / 10}`)
    .join(' ');
}

/** A darker shade of a #RRGGBB colour, for the sides of a bed. */
export function shade(color: string, factor: number): string {
  const value = Number.parseInt(color.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 255, value & 255].map((c) =>
    Math.round(c * factor),
  );
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Depth for the painter's order: things further back are drawn first. */
function depth(point: Point): number {
  return point.x + point.y;
}

function signedArea(polygon: Point[]): number {
  return polygon.reduce((sum, a, index) => {
    const b = polygon[(index + 1) % polygon.length];
    return sum + a.x * b.y - b.x * a.y;
  }, 0);
}

function insidePolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

/** Evenly spread planting spots inside a zone, at most MAX_PLANTS_PER_ZONE. */
export function plantSpots(polygon: Point[]): Point[] {
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  // Up to 5 rows and 5 columns, at least 45 units apart, so a long thin bed
  // still gets a row of plants.
  const positions = (min: number, max: number) => {
    const count = Math.max(1, Math.min(5, Math.floor((max - min) / 45)));
    const step = (max - min) / count;
    return Array.from({ length: count }, (_, i) => min + step * (i + 0.5));
  };
  const spots: Point[] = [];
  for (const y of positions(minY, maxY)) {
    for (const x of positions(minX, maxX)) {
      if (insidePolygon({ x, y }, polygon)) {
        spots.push({ x, y });
      }
    }
  }
  if (spots.length <= MAX_PLANTS_PER_ZONE) {
    return spots;
  }
  const every = spots.length / MAX_PLANTS_PER_ZONE;
  return Array.from(
    { length: MAX_PLANTS_PER_ZONE },
    (_, i) => spots[Math.floor(i * every)],
  );
}

type Drawable = { depth: number; order: number; items: SceneItem[] };

/** Sides and top of a raised shape. Only the sides that face the viewer are drawn. */
function prism(
  key: string,
  polygon: Point[],
  height: number,
  top: string,
  stroke: string,
  strokeWidth: number,
  zoneId?: number,
): SceneItem[] {
  const sides: { depth: number; item: ScenePolygon }[] = [];
  const orientation = Math.sign(signedArea(polygon)) || 1;
  polygon.forEach((a, index) => {
    const b = polygon[(index + 1) % polygon.length];
    // Outward normal of the side; the viewer looks from the +x/+y corner.
    const normal = {
      x: orientation * (b.y - a.y),
      y: -orientation * (b.x - a.x),
    };
    if (normal.x + normal.y <= 0) {
      return;
    }
    const face = [iso(a), iso(b), iso(b, height), iso(a, height)];
    sides.push({
      depth: depth({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
      item: {
        kind: 'polygon',
        key: `${key}-side-${index}`,
        points: asText(face),
        // Light comes from the right: sides facing +x are brighter.
        fill: shade(top, normal.x >= normal.y ? 0.78 : 0.62),
        stroke: EDGE_COLOR,
        strokeWidth: 1.5,
      },
    });
  });
  sides.sort((x, y) => x.depth - y.depth);
  return [
    ...sides.map((side) => side.item),
    {
      kind: 'polygon',
      key: `${key}-top`,
      points: asText(polygon.map((p) => iso(p, height))),
      fill: top,
      stroke,
      strokeWidth,
      zoneId,
    },
  ];
}

export function buildGardenScene(
  projection: GardenProjection,
  states: ZoneStates,
  selectedZoneId?: number | null,
): GardenScene {
  const drawables: Drawable[] = [];
  const allPoints: Point[] = [];
  let order = 0;

  if (projection.border) {
    const border = toPoints(projection.border);
    allPoints.push(
      ...border.map((p) => iso(p)),
      ...border.map((p) => iso(p, BASE_HEIGHT)),
    );
    // The soil slab is always behind everything else.
    drawables.push({
      depth: Number.NEGATIVE_INFINITY,
      order: order++,
      items: prism('field', border, BASE_HEIGHT, SOIL_COLOR, '#46614F', 3),
    });
  }

  for (const zone of projection.zones) {
    const polygon = toPoints(zone.points);
    const state = states[zone.id];
    const top = state
      ? moistureColor(state.soilMoisturePercent)
      : EMPTY_BED_COLOR;
    const stressed = Boolean(state?.waterStress);
    const selected = zone.id === selectedZoneId;
    const stroke = stressed
      ? STRESS_COLOR
      : selected
        ? SELECTED_COLOR
        : EDGE_COLOR;
    const strokeWidth = stressed || selected ? 6 : 2;
    allPoints.push(
      ...polygon.map((p) => iso(p, BED_HEIGHT + TOP_ROOM)),
      ...polygon.map((p) => iso(p)),
    );

    drawables.push({
      depth: depth(zone.centroid),
      order: order++,
      items: prism(
        `zone-${zone.id}`,
        polygon,
        BED_HEIGHT,
        top,
        stroke,
        strokeWidth,
        zone.id,
      ),
    });
    if (!state) {
      continue;
    }

    const amount = wetness(state.soilMoisturePercent);
    for (const [index, spot] of plantSpots(polygon).entries()) {
      const base = iso(spot, BED_HEIGHT);
      drawables.push({
        depth: depth(zone.centroid) + 0.001 * (1 + depth(spot)),
        order: order++,
        items: [
          {
            kind: 'plant',
            key: `plant-${zone.id}-${index}`,
            zoneId: zone.id,
            x: base.x,
            y: base.y,
            stressed,
            leafColor: stressed
              ? '#B9A245'
              : amount > 0.55
                ? '#3F8F3A'
                : '#6E9A3A',
            headColor: stressed ? '#C9A63F' : '#D9442E',
            height: stressed ? 34 : 52,
          },
        ],
      });
    }
    const labelAt = iso(zone.centroid, BED_HEIGHT);
    drawables.push({
      // Labels stay on top of every bed and plant.
      depth: Number.POSITIVE_INFINITY,
      order: order++,
      items: [
        {
          kind: 'label',
          key: `label-${zone.id}`,
          zoneId: zone.id,
          x: labelAt.x,
          y: labelAt.y - 110,
          text: `${formatNumber(state.soilMoisturePercent)}%`,
          stressed,
        },
      ],
    });
  }

  if (allPoints.length === 0) {
    return { viewBox: '0 0 1 1', width: 1, height: 1, items: [] };
  }
  const minX = Math.min(...allPoints.map((p) => p.x)) - SCENE_PADDING;
  const maxX = Math.max(...allPoints.map((p) => p.x)) + SCENE_PADDING;
  const minY = Math.min(...allPoints.map((p) => p.y)) - SCENE_PADDING;
  const maxY = Math.max(...allPoints.map((p) => p.y)) + SCENE_PADDING;
  const width = Math.round(maxX - minX);
  const height = Math.round(maxY - minY);

  drawables.sort((a, b) => a.depth - b.depth || a.order - b.order);
  return {
    viewBox: `${Math.round(minX)} ${Math.round(minY)} ${width} ${height}`,
    width,
    height,
    items: drawables.flatMap((drawable) => drawable.items),
  };
}
