import {
  buildTwinField,
  cropKindOf,
  plantPositions,
  plantScale,
  pointInRing,
  projectPoint,
  signedArea,
} from '@/digital-twin/twinGeometry';
import type { Crop } from '@/services/api_crops';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';

const boundary = [
  { lat: 41, lon: 2 },
  { lat: 41, lon: 2.0008 },
  { lat: 41.0008, lon: 2.0008 },
  { lat: 41.0008, lon: 2 },
];
const field = {
  id: 8,
  name: 'Hort',
  boundary,
  excluded_zones: [
    [
      { lat: 41.0001, lon: 2.0001 },
      { lat: 41.0001, lon: 2.0002 },
      { lat: 41.0002, lon: 2.0002 },
      { lat: 41.0002, lon: 2.0001 },
    ],
  ],
};
const zones: FieldZone[] = [
  {
    id: 11,
    field_id: 8,
    name: 'North',
    points: [
      { lat: 41.0004, lon: 2 },
      { lat: 41.0004, lon: 2.0008 },
      boundary[2],
      boundary[3],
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
  {
    id: 13,
    field_id: 8,
    name: 'Broken',
    points: [boundary[0], boundary[1]],
    is_virtual: false,
  },
];
const tomato: Crop = {
  id: 3,
  name: 'Tomate',
  scientific_name: 'Solanum lycopersicum',
  category: '',
  fao_id: '0356',
};
const entry = (values: Partial<FieldCrop>): FieldCrop => ({
  id: 1,
  field_id: 8,
  crop_id: 3,
  crop_name: 'Tomate',
  field_name: 'Hort',
  status: 'planted',
  ...values,
});

describe('twin geometry', () => {
  it('projects GPS points to metres keeping north and east', () => {
    const east = projectPoint({ lat: 41, lon: 2.001 }, { lat: 41, lon: 2 });
    const north = projectPoint({ lat: 41.001, lon: 2 }, { lat: 41, lon: 2 });
    expect(east.x).toBeGreaterThan(80);
    expect(east.x).toBeLessThan(90);
    expect(north.z).toBeLessThan(-110);
    const square = [
      { x: 0, z: 0 },
      { x: 2, z: 0 },
      { x: 2, z: 2 },
      { x: 0, z: 2 },
    ];
    expect(Math.abs(signedArea(square))).toBe(4);
    expect(pointInRing({ x: 1, z: 1 }, square)).toBe(true);
    expect(pointInRing({ x: 3, z: 1 }, square)).toBe(false);
  });

  it('recognises crops by FAO id or by name in every language', () => {
    expect(cropKindOf(tomato, 'Tomate')).toBe('tomato');
    expect(cropKindOf(undefined, 'Tomàquet de penjar')).toBe('tomato');
    expect(cropKindOf({ fao_id: null }, 'Enciam')).toBe('lettuce');
    expect(cropKindOf(undefined, 'Pomodoro')).toBe('tomato');
    expect(cropKindOf(undefined, 'Something new')).toBe('generic');
    expect(cropKindOf(undefined, null)).toBe('generic');
  });

  it('builds the zones with their crop, dates and status', () => {
    const twin = buildTwinField(
      field,
      zones,
      [
        entry({
          zone_id: 11,
          planted_at: '2026-06-01',
          expected_harvest_at: '2026-09-19',
        }),
        entry({ id: 2, zone_id: 12, status: 'planned', planted_at: null }),
        entry({ id: 3, zone_id: 13, status: 'harvested' }),
      ],
      [tomato],
    )!;
    expect(twin.zones.map((zone) => zone.name)).toEqual(['North', 'South']);
    expect(twin.zones[0]).toMatchObject({
      status: 'planted',
      cropName: 'Tomate',
      cropKind: 'tomato',
      plantedAt: '2026-06-01',
      harvestAt: '2026-09-19',
    });
    expect(twin.zones[0].profile?.id).toBe('Solanum lycopersicum');
    expect(twin.zones[1]).toMatchObject({ status: 'planned', plantedAt: null });
    expect(twin.excluded).toHaveLength(1);
    expect(twin.width).toBeGreaterThan(60);
  });

  it('ignores harvested crops and shows the whole garden without zones', () => {
    const twin = buildTwinField(
      field,
      [],
      [entry({ zone_id: -1, status: 'harvested' })],
      [tomato],
    )!;
    expect(twin.zones).toHaveLength(1);
    expect(twin.zones[0]).toMatchObject({
      id: '-1',
      name: 'Hort',
      status: 'empty',
      cropName: null,
    });
  });

  it('does not draw a garden without a valid boundary', () => {
    expect(buildTwinField({ ...field, boundary: null }, [], [], [])).toBeNull();
    expect(
      buildTwinField({ ...field, boundary: boundary.slice(0, 2) }, [], [], []),
    ).toBeNull();
    expect(
      buildTwinField(
        { ...field, boundary: [boundary[0], boundary[0], boundary[0]] },
        [],
        [],
        [],
      ),
    ).toBeNull();
  });

  it('places the same plants inside the zone and outside the holes', () => {
    const twin = buildTwinField(
      field,
      zones,
      [entry({ zone_id: 12 })],
      [tomato],
    )!;
    const south = twin.zones[1];
    const first = plantPositions(twin.id, south, twin.excluded, 120);
    expect(first.length).toBeGreaterThan(20);
    expect(first.length).toBeLessThanOrEqual(120);
    expect(plantPositions(twin.id, south, twin.excluded, 120)).toEqual(first);
    expect(
      first.every(
        (point) =>
          pointInRing(point, south.ring) &&
          !twin.excluded.some((hole) => pointInRing(point, hole)),
      ),
    ).toBe(true);
    expect(plantPositions(twin.id, south, twin.excluded, 0)).toEqual([]);
  });

  it('draws plants as clumps that fill big gardens', () => {
    expect(plantScale({ width: 10, depth: 8 })).toBe(1.5);
    // 6000 m² over 600 plants: 10 m² each, about 3.2 m across.
    expect(plantScale({ width: 100, depth: 60 })).toBeCloseTo(
      Math.sqrt(10) / 0.5,
    );
    expect(plantScale({ width: 900, depth: 400 })).toBe(40);
  });

  it('keeps the soil type and latitude for the soil water balance', () => {
    const twin = buildTwinField({ ...field, soil_type: 'clay' }, [], [], [])!;
    expect(twin.soilType).toBe('clay');
    expect(twin.latitude).toBeCloseTo(41.0004, 3);
  });

  it('projects a placed sensor and skips one without coordinates', () => {
    const twin = buildTwinField(
      {
        ...field,
        devices: [
          { id: 'placed', lat: 41.0004, lon: 2.0004 },
          { id: 'loose', lat: null, lon: null },
        ],
      },
      [],
      [],
      [],
    )!;
    expect(twin.devices?.map((device) => device.id)).toEqual(['placed']);
    expect(Number.isFinite(twin.devices?.[0].x)).toBe(true);
  });
});
