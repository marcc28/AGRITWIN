import type { PlantProfile } from '@/field-visualization/botanicalProfiles';
import { botanicalProfile } from '@/field-visualization/botanicalProfiles';
import type { Crop } from '@/services/api_crops';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';

export type GeoPoint = { lat: number; lon: number };
/** Metres on the ground: x to the east, z to the south. */
export type LocalPoint = { x: number; z: number };

export type PlantForm =
  'bush' | 'tall' | 'grain' | 'leafy' | 'root' | 'vine' | 'tree';

export type CropKind =
  | 'tomato'
  | 'pepper'
  | 'eggplant'
  | 'corn'
  | 'sunflower'
  | 'wheat'
  | 'barley'
  | 'rice'
  | 'lettuce'
  | 'cabbage'
  | 'broccoli'
  | 'cauliflower'
  | 'carrot'
  | 'onion'
  | 'potato'
  | 'pumpkin'
  | 'cucumber'
  | 'strawberry'
  | 'grape'
  | 'soy'
  | 'apple'
  | 'orange'
  | 'lemon'
  | 'generic';

export type TwinZone = {
  id: string;
  name: string;
  ring: LocalPoint[];
  status: 'planted' | 'planned' | 'empty';
  cropName: string | null;
  cropKind: CropKind | null;
  /** Same generated plant as the crops 3D view. */
  profile?: PlantProfile;
  plantedAt: string | null;
  harvestAt: string | null;
};

export type TwinField = {
  id: number;
  name: string;
  boundary: LocalPoint[];
  excluded: LocalPoint[][];
  zones: TwinZone[];
  width: number;
  depth: number;
  /** For the soil water balance. */
  soilType?: string | null;
  latitude?: number;
  /** Boards placed on the field, in the same metres as the boundary. */
  devices?: { id: string; x: number; z: number }[];
};

type TwinFieldSource = {
  id: number;
  name: string;
  boundary?: GeoPoint[] | null;
  excluded_zones?: GeoPoint[][] | null;
  soil_type?: string | null;
  devices?: { id: string; lat?: number | null; lon?: number | null }[];
};

const EARTH_RADIUS = 6371008.8;
const RAD = Math.PI / 180;

export function projectPoint(point: GeoPoint, origin: GeoPoint): LocalPoint {
  return {
    x:
      (point.lon - origin.lon) *
      RAD *
      EARTH_RADIUS *
      Math.cos(origin.lat * RAD),
    z: -(point.lat - origin.lat) * RAD * EARTH_RADIUS,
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
  let sum = 0;
  ring.forEach((point, index) => {
    const next = ring[(index + 1) % ring.length];
    sum += point.x * next.z - next.x * point.z;
  });
  return sum / 2;
}

const FAO_KINDS: Record<string, CropKind> = {
  '0356': 'tomato',
  '0340': 'pepper',
  '0132': 'eggplant',
  '0338': 'corn',
  '0113': 'corn',
  '0335': 'sunflower',
  '0372': 'wheat',
  '0024': 'barley',
  '0303': 'rice',
  '0202': 'lettuce',
  '0062': 'cabbage',
  '0065': 'cabbage',
  '0056': 'broccoli',
  '0078': 'cauliflower',
  '0073': 'carrot',
  '0247': 'onion',
  '0283': 'potato',
  '0285': 'pumpkin',
  '0119': 'cucumber',
  '0333': 'strawberry',
  '0151': 'grape',
  '0326': 'soy',
  '0012': 'apple',
  '0249': 'orange',
  '0198': 'lemon',
};

/** Words of the crop name in ca, es, en and it, for crops without a FAO id. */
const NAME_KINDS: [RegExp, CropKind][] = [
  [/tomat|tomàquet|pomodor/i, 'tomato'],
  [/pimient|pebrot|pepper|peperon/i, 'pepper'],
  [/berenjen|albergín|eggplant|melanzan/i, 'eggplant'],
  [/maíz|maiz|blat de moro|corn|mais/i, 'corn'],
  [/girasol|sunflower/i, 'sunflower'],
  [/trigo|blat|wheat|grano|frumento/i, 'wheat'],
  [/cebada|ordi|barley|orzo/i, 'barley'],
  [/arroz|arròs|rice|riso/i, 'rice'],
  [/lechug|enciam|lettuce|lattug/i, 'lettuce'],
  [/brócoli|brocoli|bròquil|broccol/i, 'broccoli'],
  [/coliflor|cauliflower|cavolfior/i, 'cauliflower'],
  [/col\b|repollo|cabbage|cavolo/i, 'cabbage'],
  [/zanahori|pastanag|carrot|carot/i, 'carrot'],
  [/cebolla|ceba|onion|cipoll/i, 'onion'],
  [/patata|potato/i, 'potato'],
  [/calabaz|carabass|pumpkin|zucc/i, 'pumpkin'],
  [/pepino|cogombre|cucumber|cetriol/i, 'cucumber'],
  [/fresa|maduixa|strawberr|fragol/i, 'strawberry'],
  [/uva|raïm|grape|vid\b|vinya/i, 'grape'],
  [/soja|soy/i, 'soy'],
  [/manzan|poma|apple|mela|melo/i, 'apple'],
  [/naranj|taronj|orange|arancia/i, 'orange'],
  [/limón|limon|llimon|lemon/i, 'lemon'],
];

export function cropKindOf(
  crop: Pick<Crop, 'fao_id'> | undefined,
  name: string | null,
): CropKind {
  const byFao = crop?.fao_id ? FAO_KINDS[crop.fao_id] : undefined;
  if (byFao) return byFao;
  const byName = name
    ? NAME_KINDS.find(([pattern]) => pattern.test(name))
    : undefined;
  return byName ? byName[1] : 'generic';
}

function validGeoPoint(point: GeoPoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lon) &&
    Math.abs(point.lat) <= 90 &&
    Math.abs(point.lon) <= 180
  );
}

function validRing(ring: GeoPoint[] | undefined | null): ring is GeoPoint[] {
  return !!ring && ring.length >= 3 && ring.every(validGeoPoint);
}

function hasArea(ring: LocalPoint[]): boolean {
  return Math.abs(signedArea(ring)) >= 0.01;
}

/**
 * The twin of a garden: its boundary, holes and zones in metres, each zone with
 * its current or planned crop. Returns null when the boundary was not drawn.
 * Invalid zones or holes are skipped instead of hiding the whole garden.
 */
export function buildTwinField(
  field: TwinFieldSource,
  zones: FieldZone[],
  fieldCrops: FieldCrop[],
  crops: Crop[],
): TwinField | null {
  if (!validRing(field.boundary)) return null;
  const boundaryGeo = field.boundary;
  const origin = {
    lat: boundaryGeo.reduce((sum, p) => sum + p.lat, 0) / boundaryGeo.length,
    lon: boundaryGeo.reduce((sum, p) => sum + p.lon, 0) / boundaryGeo.length,
  };
  const project = (ring: GeoPoint[]) =>
    ring.map((p) => projectPoint(p, origin));
  const boundary = project(boundaryGeo);
  if (!hasArea(boundary)) return null;

  const excluded = (field.excluded_zones ?? [])
    .filter(validRing)
    .map(project)
    .filter(hasArea);

  const drawn = zones
    .filter((zone) => !zone.is_virtual && validRing(zone.points))
    .map((zone) => ({ zone, ring: project(zone.points) }))
    .filter(({ ring }) => hasArea(ring));
  const virtual = zones.find((zone) => zone.is_virtual);
  const sources = drawn.length
    ? drawn
    : [
        {
          zone: virtual ?? { id: -1, name: field.name },
          ring: boundary,
        },
      ];

  const catalog = new Map(crops.map((crop) => [String(crop.id), crop]));
  const current = fieldCrops.filter(
    (entry) => entry.status === 'planted' || entry.status === 'planned',
  );
  const twinZones: TwinZone[] = sources.map(({ zone, ring }) => {
    const entry = current.find((item) => item.zone_id === zone.id);
    const crop = entry ? catalog.get(String(entry.crop_id)) : undefined;
    const cropName = entry ? (entry.crop_name ?? crop?.name ?? null) : null;
    return {
      id: String(zone.id),
      name: zone.name,
      ring,
      status: entry ? (entry.status as 'planted' | 'planned') : 'empty',
      cropName,
      cropKind: entry ? cropKindOf(crop, cropName) : null,
      profile: botanicalProfile(
        crop ??
          (cropName ? { name: cropName, scientific_name: '' } : undefined),
      ),
      plantedAt: entry?.planted_at ?? null,
      harvestAt: entry?.expected_harvest_at ?? null,
    };
  });

  const xs = boundary.map((point) => point.x);
  const zs = boundary.map((point) => point.z);
  return {
    id: field.id,
    name: field.name,
    boundary,
    excluded,
    zones: twinZones,
    width: Math.max(...xs) - Math.min(...xs),
    depth: Math.max(...zs) - Math.min(...zs),
    soilType: field.soil_type ?? null,
    latitude: origin.lat,
    devices: (field.devices ?? [])
      .filter(
        (device) =>
          typeof device.lat === 'number' && typeof device.lon === 'number',
      )
      .map((device) => ({
        id: device.id,
        ...projectPoint(
          { lat: device.lat as number, lon: device.lon as number },
          origin,
        ),
      })),
  };
}

function hash(value: string): number {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++)
    result = Math.imul(result ^ value.charCodeAt(i), 16777619);
  return result >>> 0;
}

/**
 * Rows of plants inside a zone and outside the holes. The same zone always
 * gets the same rows. It shows how the zone looks, not where each plant is.
 */
export function plantPositions(
  fieldId: number,
  zone: Pick<TwinZone, 'id' | 'ring' | 'cropName'>,
  excluded: LocalPoint[][],
  budget: number,
  minSpacing = 0.8,
): LocalPoint[] {
  if (zone.ring.length < 3 || budget <= 0) return [];
  const xs = zone.ring.map((point) => point.x);
  const zs = zone.ring.map((point) => point.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const spacing = Math.max(
    minSpacing,
    Math.sqrt(((maxX - minX) * (maxZ - minZ)) / Math.max(budget, 1)),
  );
  const seed = hash(`${fieldId}:${zone.id}:${zone.cropName ?? ''}`);
  const shift = ((seed % 1000) / 1000) * spacing;
  const positions: LocalPoint[] = [];
  for (
    let z = minZ + shift / 2;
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

/** Plants a whole garden is drawn with, whatever its size. */
export const GARDEN_PLANTS = 600;
/** Ground share of a drawn plant at scale 1, in metres. */
const PLANT_CELL = 0.5;

/**
 * Plants are drawn as clumps that fill the planted ground, so a big garden
 * shows its crops instead of scattered dots. Small gardens keep a readable size.
 */
export function plantScale(field: Pick<TwinField, 'width' | 'depth'>): number {
  const area = Math.max(1, field.width * field.depth);
  return Math.min(
    40,
    Math.max(1.5, Math.sqrt(area / GARDEN_PLANTS) / PLANT_CELL),
  );
}
