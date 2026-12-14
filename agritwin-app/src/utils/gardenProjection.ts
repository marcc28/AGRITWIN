// utils/gardenProjection.ts
// Turns the saved border and zones of a garden (lat/lon points) into flat shapes for a
// top view. A zone without a saved outline is not drawn on a guessed place: it is
// returned in `unplaced`, so the view can list it beside the drawing.

export type GeoPoint = { lat: number; lon: number };

export type GardenZoneShape = {
  id: number;
  name: string;
  points: GeoPoint[];
  is_virtual: boolean;
};

export type ProjectedZone = {
  id: number;
  name: string;
  /** "x1,y1 x2,y2 …" for an SVG polygon. */
  points: string;
  centroid: { x: number; y: number };
};

export type GardenProjection = {
  width: number;
  height: number;
  border: string | null;
  zones: ProjectedZone[];
  unplaced: { id: number; name: string }[];
};

/** Longest side of the drawing, in view units. */
export const VIEW_SIZE = 1000;
export const VIEW_PADDING = 40;
const EARTH_METERS_PER_DEGREE = 111_320;

function isPolygon(
  points: GeoPoint[] | null | undefined,
): points is GeoPoint[] {
  return (
    Array.isArray(points) &&
    points.length >= 3 &&
    points.every((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon))
  );
}

function toMeters(point: GeoPoint, origin: GeoPoint, lonScale: number) {
  return {
    x: (point.lon - origin.lon) * EARTH_METERS_PER_DEGREE * lonScale,
    // North is up: a larger latitude is a smaller y.
    y: -(point.lat - origin.lat) * EARTH_METERS_PER_DEGREE,
  };
}

function centroidOf(points: { x: number; y: number }[]) {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), {
    x: 0,
    y: 0,
  });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

export function projectGarden(
  border: GeoPoint[] | null | undefined,
  zones: GardenZoneShape[],
): GardenProjection {
  const hasBorder = isPolygon(border);
  const shapes = zones.map((zone) => ({
    zone,
    // The "Whole field" zone is drawn with the garden border.
    outline: zone.is_virtual ? (hasBorder ? border : null) : zone.points,
  }));
  const drawable = shapes.filter((shape) => isPolygon(shape.outline));
  const unplaced = shapes
    .filter((shape) => !isPolygon(shape.outline))
    .map(({ zone }) => ({ id: zone.id, name: zone.name }));

  const allPoints = [
    ...(hasBorder ? border : []),
    ...drawable.flatMap((shape) => shape.outline as GeoPoint[]),
  ];
  if (allPoints.length === 0) {
    return {
      width: VIEW_SIZE,
      height: VIEW_SIZE,
      border: null,
      zones: [],
      unplaced,
    };
  }

  const origin = {
    lat: Math.min(...allPoints.map((p) => p.lat)),
    lon: Math.min(...allPoints.map((p) => p.lon)),
  };
  const lonScale = Math.cos((origin.lat * Math.PI) / 180);
  const meters = allPoints.map((p) => toMeters(p, origin, lonScale));
  const minX = Math.min(...meters.map((p) => p.x));
  const maxX = Math.max(...meters.map((p) => p.x));
  const minY = Math.min(...meters.map((p) => p.y));
  const maxY = Math.max(...meters.map((p) => p.y));
  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = (VIEW_SIZE - 2 * VIEW_PADDING) / Math.max(spanX, spanY);

  const project = (point: GeoPoint) => {
    const m = toMeters(point, origin, lonScale);
    return {
      x: round((m.x - minX) * scale + VIEW_PADDING),
      y: round((m.y - minY) * scale + VIEW_PADDING),
    };
  };
  const asPolygon = (points: GeoPoint[]) => {
    const projected = points.map(project);
    return {
      points: projected.map((p) => `${p.x},${p.y}`).join(' '),
      centroid: centroidOf(projected),
    };
  };

  return {
    width: round(spanX * scale + 2 * VIEW_PADDING),
    height: round(spanY * scale + 2 * VIEW_PADDING),
    border: hasBorder ? asPolygon(border).points : null,
    zones: drawable.map(({ zone, outline }) => ({
      id: zone.id,
      name: zone.name,
      ...asPolygon(outline as GeoPoint[]),
    })),
    unplaced,
  };
}
