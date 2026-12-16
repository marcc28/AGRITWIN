import {
  adaptField,
  cropKind,
  plantPositions,
  pointInRing,
  projectPoint,
  signedArea,
  visualPlantScale,
} from '@/field-visualization/geometry';
import type { Field } from '@/services/api';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';
import type { Crop } from '@/services/api_crops';

const boundary = [
  { lat: 41, lon: 2 },
  { lat: 41, lon: 2.001 },
  { lat: 41.0008, lon: 2.0007 },
  { lat: 41.0008, lon: 2 },
];
const excluded = [
  [
    { lat: 41.0002, lon: 2.0002 },
    { lat: 41.0002, lon: 2.0003 },
    { lat: 41.0003, lon: 2.0003 },
    { lat: 41.0003, lon: 2.0002 },
  ],
];
const field = {
  id: 8,
  name: 'Test field',
  boundary,
  excluded_zones: excluded,
} as Field;
const zones: FieldZone[] = [
  {
    id: 11,
    field_id: 8,
    name: 'North',
    points: [
      boundary[3],
      boundary[2],
      { lat: 41.0004, lon: 2.0008 },
      { lat: 41.0004, lon: 2 },
    ],
    is_virtual: false,
  },
  {
    id: 12,
    field_id: 8,
    name: 'South',
    points: [
      boundary[0],
      boundary[1],
      { lat: 41.0004, lon: 2.0008 },
      { lat: 41.0004, lon: 2 },
    ],
    is_virtual: false,
  },
];
const crops: Crop[] = [
  {
    id: 3,
    name: 'Tomate',
    scientific_name: 'Solanum lycopersicum',
    category: '',
    fao_id: '0356',
  },
];
const assignments: FieldCrop[] = [
  {
    id: 19,
    field_id: 8,
    zone_id: 11,
    crop_id: 3,
    crop_name: 'Tomate',
    field_name: 'Test field',
    status: 'planted',
  },
];

describe('field 3D geometry and current crop adapter', () => {
  it('projects GPS coordinates to local metres while preserving direction', () => {
    const east = projectPoint({ lat: 41, lon: 2.001 }, { lat: 41, lon: 2 });
    const north = projectPoint({ lat: 41.001, lon: 2 }, { lat: 41, lon: 2 });
    expect(east.x).toBeGreaterThan(80);
    expect(east.x).toBeLessThan(90);
    expect(north.z).toBeLessThan(-110);
  });

  it('keeps the registered irregular boundary, zones and exclusions', () => {
    const scene = adaptField(field, zones, assignments, crops)!;
    expect(scene.boundary).toHaveLength(4);
    expect(scene.excluded).toHaveLength(1);
    expect(scene.zones.map((zone) => zone.name)).toEqual(['North', 'South']);
    expect(scene.zones[0].cropKind).toBe('tomato');
    expect(scene.zones[0].profile?.id).toBe('Solanum lycopersicum');
    expect(scene.zones[1].status).toBe('unknown');
    expect(signedArea(scene.boundary)).not.toBe(0);
  });

  it('projects a placed sensor and skips one without coordinates', () => {
    const scene = adaptField(
      {
        ...field,
        devices: [
          { id: 'placed', lat: 41.0004, lon: 2.0004 },
          { id: 'loose', lat: null, lon: null },
        ],
      },
      zones,
      assignments,
      crops,
    )!;
    expect(scene.devices?.map((device) => device.id)).toEqual(['placed']);
    expect(Number.isFinite(scene.devices?.[0].x)).toBe(true);
    expect(Number.isFinite(scene.devices?.[0].z)).toBe(true);
  });

  it('places plants deterministically inside their zone and outside exclusions', () => {
    const scene = adaptField(field, zones, assignments, crops)!;
    const first = plantPositions(scene.id, scene.zones[0], scene.excluded, 75);
    expect(first.length).toBeGreaterThan(0);
    expect(first).toEqual(
      plantPositions(scene.id, scene.zones[0], scene.excluded, 75),
    );
    expect(
      first.every(
        (point) =>
          pointInRing(point, scene.zones[0].ring) &&
          !scene.excluded.some((ring) => pointInRing(point, ring)),
      ),
    ).toBe(true);
    expect(plantPositions(scene.id, scene.zones[1], scene.excluded)).toEqual(
      [],
    );
  });

  it('does not present planned or harvested crops as planted', () => {
    for (const status of ['planned', 'harvested']) {
      const scene = adaptField(
        field,
        zones,
        [{ ...assignments[0], status }],
        crops,
      )!;
      expect(scene.zones[0].status).toBe('unknown');
      expect(scene.zones[0].cropName).toBeNull();
    }
  });

  it('ignores historical crops when a zone has a different current crop', () => {
    const scene = adaptField(
      field,
      zones,
      [
        {
          ...assignments[0],
          historical_crops: [
            { crop_id: 4, crop_name: 'Maize', period: 'last year' },
          ],
        },
      ],
      [...crops, { ...crops[0], id: 4, name: 'Maize', fao_id: '0338' }],
    )!;
    expect(scene.zones[0].cropKind).toBe('tomato');
    expect(scene.zones[0].cropName).toBe('Tomate');
  });

  it('fills a zone more densely within the rendering budget and scales plants for viewing', () => {
    const scene = adaptField(field, zones, assignments, crops)!;
    const sparse = plantPositions(scene.id, scene.zones[0], scene.excluded, 75);
    const dense = plantPositions(scene.id, scene.zones[0], scene.excluded, 600);
    expect(dense.length).toBeGreaterThan(sparse.length);
    expect(dense.length).toBeLessThanOrEqual(600);
    expect(visualPlantScale(scene)).toBeGreaterThan(1);
    expect(visualPlantScale({ width: 10, depth: 8 })).toBe(1.5);
    const near = visualPlantScale({ width: 90, depth: 40 });
    const far = visualPlantScale({ width: 900, depth: 400 });
    expect(far / 900).toBeCloseTo(near / 90);
    expect(far).toBeGreaterThan(near);
  });

  it('uses FAO IDs for specific crops and a named generic fallback', () => {
    expect(cropKind(crops[0])).toBe('tomato');
    expect(cropKind({ ...crops[0], fao_id: '0285' })).toBe('pumpkin');
    expect(cropKind({ ...crops[0], fao_id: '0012' })).toBe('apple');
    expect(cropKind({ ...crops[0], fao_id: '9999' })).toBe('generic');
    expect(
      adaptField({ ...field, boundary: null }, zones, assignments, crops),
    ).toBeNull();
    expect(() =>
      adaptField(
        { ...field, excluded_zones: [[boundary[0]]] },
        zones,
        assignments,
        crops,
      ),
    ).toThrow('Invalid excluded area');
  });
});
