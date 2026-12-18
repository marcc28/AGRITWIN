import type { Field } from '@/services/api';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';
import type { Crop } from '@/services/api_crops';
import { botanicalProfile, type PlantProfile } from './botanicalProfiles';

export type GeoPoint = { lat: number; lon: number };
export type LocalPoint = { x: number; z: number };
export type CropKind =
  | 'tomato'
  | 'corn'
  | 'wheat'
  | 'strawberry'
  | 'sunflower'
  | 'lettuce'
  | 'potato'
  | 'pumpkin'
  | 'carrot'
  | 'onion'
  | 'olive'
  | 'eggplant'
  | 'cucumber'
  | 'rice'
  | 'barley'
  | 'soy'
  | 'apple'
  | 'orange'
  | 'lemon'
  | 'grape'
  | 'broccoli'
  | 'cauliflower'
  | 'cabbage'
  | 'pepper'
  | 'generic';
export type VisualZone = {
  id: string;
  name: string;
  ring: LocalPoint[];
  cropName: string | null;
  cropKind: CropKind | null;
  profile?: PlantProfile;
  status: 'planted' | 'unknown';
};
export type FieldSceneData = {
  id: number;
  name: string;
  boundary: LocalPoint[];
  excluded: LocalPoint[][];
  zones: VisualZone[];
  width: number;
  depth: number;
  /** Boards placed on the field, in the same metres as the boundary. */
  devices?: { id: string; x: number; z: number }[];
};

/**
 * Illustrative scale, not a measured plant height. It grows with the field so
 * a crop keeps the same size on screen when the camera steps back.
 */
export function visualPlantScale(
  field: Pick<FieldSceneData, 'width' | 'depth'>,
): number {
  const extent = Math.max(field.width, field.depth, 1);
  return Math.max(1.5, (2.5 * extent) / 90);
}

const RADIUS = 6371008.8;
const RAD = Math.PI / 180;

export function projectPoint(point: GeoPoint, origin: GeoPoint): LocalPoint {
  return {
    x: (point.lon - origin.lon) * RAD * RADIUS * Math.cos(origin.lat * RAD),
    z: -(point.lat - origin.lat) * RAD * RADIUS,
  };
}

/** Inverse of projectPoint, using the same origin the field was drawn with. */
export function unprojectPoint(point: LocalPoint, origin: GeoPoint): GeoPoint {
  const cos = Math.cos(origin.lat * RAD);
  return {
    lon: origin.lon + point.x / (RAD * RADIUS * cos),
    lat: origin.lat - point.z / (RAD * RADIUS),
  };
}

export function pointInRing(point: LocalPoint, ring: LocalPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (
      a.z > point.z !== b.z > point.z &&
      point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x
    )
      inside = !inside;
  }
  return inside;
}

export function signedArea(ring: LocalPoint[]): number {
  return (
    ring.reduce((sum, p, i) => {
      const next = ring[(i + 1) % ring.length];
      return sum + p.x * next.z - next.x * p.z;
    }, 0) / 2
  );
}

export function cropKind(crop: Crop | undefined): CropKind {
  const botanicalName = `${crop?.scientific_name ?? ''} ${crop?.name ?? ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (
    /olea europaea|\bolive\b|\bolivo\b|\bolivera\b|\bolivero\b/.test(
      botanicalName,
    )
  )
    return 'olive';
  if (
    /allium cepa|\bonion\b|\bcebolla\b|\bceba\b|\bcipolla\b/.test(botanicalName)
  )
    return 'onion';
  const id = crop?.fao_id;
  const known: Record<string, CropKind> = {
    '0356': 'tomato',
    '0338': 'corn',
    '0113': 'corn',
    '0372': 'wheat',
    '0333': 'strawberry',
    '0335': 'sunflower',
    '0202': 'lettuce',
    '0283': 'potato',
    '0285': 'pumpkin',
    '0073': 'carrot',
    '0247': 'onion',
    '0132': 'eggplant',
    '0119': 'cucumber',
    '0303': 'rice',
    '0024': 'barley',
    '0326': 'soy',
    '0012': 'apple',
    '0249': 'orange',
    '0198': 'lemon',
    '0151': 'grape',
    '0056': 'broccoli',
    '0078': 'cauliflower',
    '0062': 'cabbage',
    '0065': 'cabbage',
    '0340': 'pepper',
  };
  return id ? (known[id] ?? 'generic') : 'generic';
}

/** Use only the registered geometry and the current zone_crop relation. */
export function adaptField(
  field: Field & {
    devices?: { id: string; lat?: number | null; lon?: number | null }[];
  },
  zones: FieldZone[],
  assignments: FieldCrop[],
  crops: Crop[],
): FieldSceneData | null {
  const boundary = field.boundary;
  if (!boundary) return null;
  if (boundary.length < 3 || !boundary.every(validGeoPoint))
    throw new Error('Invalid field boundary');
  const origin = {
    lat: boundary.reduce((sum, p) => sum + p.lat, 0) / boundary.length,
    lon: boundary.reduce((sum, p) => sum + p.lon, 0) / boundary.length,
  };
  const projected = boundary.map((point) => projectPoint(point, origin));
  if (Math.abs(signedArea(projected)) < 0.01)
    throw new Error('Invalid field boundary');
  const excluded = (field.excluded_zones ?? []).map((ring) => {
    if (ring.length < 3 || !ring.every(validGeoPoint))
      throw new Error('Invalid excluded area');
    const points = ring.map((point) => projectPoint(point, origin));
    if (Math.abs(signedArea(points)) < 0.01)
      throw new Error('Invalid excluded area');
    return points;
  });
  const actualZones = zones.filter((zone) => !zone.is_virtual);
  actualZones.forEach((zone) => {
    if (
      zone.points.length < 3 ||
      !zone.points.every(validGeoPoint) ||
      Math.abs(
        signedArea(zone.points.map((point) => projectPoint(point, origin))),
      ) < 0.01
    )
      throw new Error(`Invalid zone: ${zone.name}`);
  });
  const virtual = zones.find((zone) => zone.is_virtual);
  const sourceZones = actualZones.length
    ? actualZones
    : virtual
      ? [virtual]
      : [{ id: -1, name: field.name, points: boundary, is_virtual: true }];
  const catalog = new Map(crops.map((crop) => [String(crop.id), crop]));
  const visualZones = sourceZones.map((zone) => {
    const assignment = assignments.find(
      (item) => item.zone_id === zone.id && item.status === 'planted',
    );
    const crop = assignment
      ? catalog.get(String(assignment.crop_id))
      : undefined;
    return {
      id: String(zone.id),
      name: zone.name,
      ring: (zone.is_virtual ? boundary : zone.points).map((point) =>
        projectPoint(point, origin),
      ),
      cropName: assignment?.crop_name ?? crop?.name ?? null,
      cropKind: assignment ? cropKind(crop) : null,
      profile: botanicalProfile(
        crop ??
          (assignment?.crop_name
            ? { name: assignment.crop_name, scientific_name: '' }
            : undefined),
      ),
      status: assignment ? ('planted' as const) : ('unknown' as const),
    };
  });
  const xs = projected.map((point) => point.x);
  const zs = projected.map((point) => point.z);
  return {
    id: field.id,
    name: field.name,
    boundary: projected,
    excluded,
    zones: visualZones,
    width: Math.max(...xs) - Math.min(...xs),
    depth: Math.max(...zs) - Math.min(...zs),
    devices: (field.devices ?? [])
      .filter(
        (device): device is { id: string; lat: number; lon: number } =>
          typeof device.lat === 'number' && typeof device.lon === 'number',
      )
      .map((device) => ({
        id: device.id,
        ...projectPoint(device, origin),
      })),
  };
}

function validGeoPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lon) <= 180
  );
}

function hash(value: string): number {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++)
    result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return result >>> 0;
}

/** Stable illustrative row pattern, never a claim about exact planting positions. */
export function plantPositions(
  fieldId: number,
  zone: VisualZone,
  excluded: LocalPoint[][],
  budget = 250,
): LocalPoint[] {
  if (zone.status !== 'planted' || !zone.cropName || zone.ring.length < 3)
    return [];
  const xs = zone.ring.map((point) => point.x);
  const zs = zone.ring.map((point) => point.z);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minZ = Math.min(...zs),
    maxZ = Math.max(...zs);
  const spacing = Math.max(
    1.2,
    Math.sqrt(((maxX - minX) * (maxZ - minZ)) / Math.max(budget, 1)),
  );
  const seed = hash(`${fieldId}:${zone.id}:${zone.cropName}`);
  const shift = ((seed % 1000) / 1000) * spacing;
  const positions: LocalPoint[] = [];
  for (
    let z = minZ + shift;
    z <= maxZ && positions.length < budget;
    z += spacing
  ) {
    for (
      let x = minX + shift;
      x <= maxX && positions.length < budget;
      x += spacing
    ) {
      const point = { x, z };
      if (
        pointInRing(point, zone.ring) &&
        !excluded.some((ring) => pointInRing(point, ring))
      )
        positions.push(point);
    }
  }
  return positions;
}

/** Index of the plant closest to a touch on the field plane. */
export function nearestPlantIndex(
  positions: LocalPoint[],
  x: number,
  z: number,
): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  positions.forEach((point, index) => {
    const distance = (point.x - x) ** 2 + (point.z - z) ** 2;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}
