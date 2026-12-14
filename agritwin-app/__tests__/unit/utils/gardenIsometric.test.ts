import {
  buildGardenScene,
  EMPTY_BED_COLOR,
  MAX_PLANTS_PER_ZONE,
  plantSpots,
  shade,
  SOIL_COLOR,
  type ScenePlant,
  type ScenePolygon,
} from '@/utils/gardenIsometric';
import { projectGarden } from '@/utils/gardenProjection';
import {
  moistureColor,
  STRESS_COLOR,
  type ZoneStates,
} from '@/utils/waterSimulation';

const BORDER = [
  { lat: 41.6176, lon: 0.62 },
  { lat: 41.6176, lon: 0.6204 },
  { lat: 41.6179, lon: 0.6204 },
  { lat: 41.6179, lon: 0.62 },
];
const BED = [
  { lat: 41.61763, lon: 0.62003 },
  { lat: 41.61763, lon: 0.62017 },
  { lat: 41.61787, lon: 0.62017 },
  { lat: 41.61787, lon: 0.62003 },
];
const ZONES = [{ id: 1, name: 'Tomatoes', points: BED, is_virtual: false }];

function state(moisture: number, stress: boolean): ZoneStates {
  return {
    1: {
      zoneId: 1,
      zoneName: 'Tomatoes',
      cropName: 'Tomate',
      isWholeField: false,
      date: '2026-06-03',
      soilMoisturePercent: moisture,
      waterStress: stress,
      irrigationMm: 0,
      rainMm: 0,
    },
  };
}

function polygons(items: ReturnType<typeof buildGardenScene>['items']) {
  return items.filter((item): item is ScenePolygon => item.kind === 'polygon');
}

function plants(items: ReturnType<typeof buildGardenScene>['items']) {
  return items.filter((item): item is ScenePlant => item.kind === 'plant');
}

describe('gardenIsometric', () => {
  it('shades a colour for the sides of a bed', () => {
    expect(shade('#FFFFFF', 0.5)).toBe('#808080');
    expect(shade('#2F6B45', 1)).toBe('#2F6B45');
  });

  it('spreads plants inside a zone and caps their number', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 300, y: 300 },
      { x: 0, y: 300 },
    ];
    const spots = plantSpots(square);
    expect(spots.length).toBeGreaterThan(4);
    expect(spots.length).toBeLessThanOrEqual(MAX_PLANTS_PER_ZONE);
    expect(
      spots.every((p) => p.x > 0 && p.x < 300 && p.y > 0 && p.y < 300),
    ).toBe(true);

    const triangle = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 0, y: 400 },
    ];
    expect(plantSpots(triangle).every((p) => p.x + p.y < 400)).toBe(true);

    const strip = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 30 },
      { x: 0, y: 30 },
    ];
    expect(plantSpots(strip)).toHaveLength(5);

    const big = [
      { x: 0, y: 0 },
      { x: 4000, y: 0 },
      { x: 4000, y: 30 },
      { x: 0, y: 30 },
    ];
    // A long thin bed still gets a row of plants.
    expect(plantSpots(big)).toHaveLength(5);

    const wide = [
      { x: 0, y: 0 },
      { x: 600, y: 0 },
      { x: 600, y: 600 },
      { x: 0, y: 600 },
    ];
    expect(plantSpots(wide)).toHaveLength(MAX_PLANTS_PER_ZONE);
  });

  it('draws the soil slab first and the bed coloured by moisture with healthy plants', () => {
    const scene = buildGardenScene(
      projectGarden(BORDER, ZONES),
      state(55, false),
    );

    const shapes = polygons(scene.items);
    expect(shapes[0].key).toMatch(/^field-/);
    expect(shapes.find((p) => p.key === 'field-top')?.fill).toBe(SOIL_COLOR);
    const bed = shapes.find((p) => p.key === 'zone-1-top');
    expect(bed?.fill).toBe(moistureColor(55));
    expect(bed?.zoneId).toBe(1);
    // Only the sides that face the viewer are drawn: two of the four.
    expect(shapes.filter((p) => p.key.startsWith('zone-1-side'))).toHaveLength(
      2,
    );

    const healthy = plants(scene.items);
    expect(healthy.length).toBeGreaterThan(0);
    expect(healthy.every((p) => !p.stressed && p.height === 52)).toBe(true);
    // The moisture label is the last item, above everything.
    expect(scene.items[scene.items.length - 1]).toMatchObject({
      kind: 'label',
      text: '55%',
      stressed: false,
    });
    expect(scene.viewBox.split(' ')).toHaveLength(4);
    expect(scene.width).toBeGreaterThan(0);
  });

  it('turns plants yellow and short and outlines the bed in red when short of water', () => {
    const scene = buildGardenScene(
      projectGarden(BORDER, ZONES),
      state(24, true),
    );
    const bed = polygons(scene.items).find((p) => p.key === 'zone-1-top');
    expect(bed?.stroke).toBe(STRESS_COLOR);
    const stressed = plants(scene.items);
    expect(stressed.every((p) => p.stressed && p.height === 34)).toBe(true);
    expect(new Set(stressed.map((p) => p.leafColor)).size).toBe(1);
  });

  it('uses a lighter green for plants on drier soil', () => {
    const wet = plants(
      buildGardenScene(projectGarden(BORDER, ZONES), state(58, false)).items,
    );
    const dry = plants(
      buildGardenScene(projectGarden(BORDER, ZONES), state(35, false)).items,
    );
    expect(wet[0].leafColor).not.toBe(dry[0].leafColor);
  });

  it('draws a zone without a state as an empty bed with no plants', () => {
    const scene = buildGardenScene(projectGarden(BORDER, ZONES), {}, 1);
    const bed = polygons(scene.items).find((p) => p.key === 'zone-1-top');
    expect(bed?.fill).toBe(EMPTY_BED_COLOR);
    // The selected zone gets a thicker outline.
    expect(bed?.strokeWidth).toBe(6);
    expect(plants(scene.items)).toHaveLength(0);
    expect(scene.items.some((item) => item.kind === 'label')).toBe(false);
  });

  it('draws zones without a border and nothing without shapes', () => {
    const noBorder = buildGardenScene(
      projectGarden(null, ZONES),
      state(50, false),
    );
    expect(
      polygons(noBorder.items).some((p) => p.key.startsWith('field')),
    ).toBe(false);
    expect(polygons(noBorder.items).some((p) => p.key === 'zone-1-top')).toBe(
      true,
    );

    expect(buildGardenScene(projectGarden(null, []), {})).toEqual({
      viewBox: '0 0 1 1',
      width: 1,
      height: 1,
      items: [],
    });
  });

  it('draws a zone outlined in the other direction the same way', () => {
    const reversed = [{ ...ZONES[0], points: [...BED].reverse() }];
    const scene = buildGardenScene(
      projectGarden(BORDER, reversed),
      state(50, false),
    );
    expect(
      polygons(scene.items).filter((p) => p.key.startsWith('zone-1-side')),
    ).toHaveLength(2);
  });
});
