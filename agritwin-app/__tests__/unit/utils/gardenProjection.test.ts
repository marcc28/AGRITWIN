import {
  projectGarden,
  VIEW_PADDING,
  VIEW_SIZE,
  type GardenZoneShape,
} from '@/utils/gardenProjection';

// About 34 m east-west and 22 m north-south near Lleida.
const BORDER = [
  { lat: 41.6176, lon: 0.62 },
  { lat: 41.6176, lon: 0.6204 },
  { lat: 41.6178, lon: 0.6204 },
  { lat: 41.6178, lon: 0.62 },
];
const WEST_HALF = [
  { lat: 41.6176, lon: 0.62 },
  { lat: 41.6176, lon: 0.6202 },
  { lat: 41.6178, lon: 0.6202 },
  { lat: 41.6178, lon: 0.62 },
];

function zone(
  id: number,
  points = WEST_HALF,
  isVirtual = false,
): GardenZoneShape {
  return { id, name: `Zone ${id}`, points, is_virtual: isVirtual };
}

function parse(points: string) {
  return points.split(' ').map((pair) => pair.split(',').map(Number));
}

describe('projectGarden', () => {
  it('fits the garden in the view, north up and the long side on the view size', () => {
    const result = projectGarden(BORDER, [zone(1)]);

    expect(result.width).toBeCloseTo(VIEW_SIZE, 0);
    expect(result.height).toBeLessThan(result.width);
    const border = parse(result.border as string);
    const xs = border.map(([x]) => x);
    const ys = border.map(([, y]) => y);
    expect(Math.min(...xs)).toBeCloseTo(VIEW_PADDING, 0);
    expect(Math.max(...xs)).toBeCloseTo(VIEW_SIZE - VIEW_PADDING, 0);
    // The southern points (smaller latitude) are at the bottom.
    expect(border[0][1]).toBeGreaterThan(border[2][1]);
    expect(Math.min(...ys)).toBeCloseTo(VIEW_PADDING, 0);
  });

  it('draws a section inside the border and gives its centre', () => {
    const result = projectGarden(BORDER, [zone(1)]);
    const [section] = result.zones;

    expect(section.id).toBe(1);
    const xs = parse(section.points).map(([x]) => x);
    expect(Math.max(...xs)).toBeCloseTo(VIEW_SIZE / 2, -1);
    expect(section.centroid.x).toBeLessThan(VIEW_SIZE / 2);
    expect(result.unplaced).toEqual([]);
  });

  it('draws the whole-field zone with the border', () => {
    const result = projectGarden(BORDER, [zone(9, [], true)]);
    expect(result.zones[0].points).toBe(result.border);
  });

  it('does not place a zone without an outline on a guessed point', () => {
    const result = projectGarden(BORDER, [
      zone(1),
      zone(2, []),
      zone(3, [{ lat: 1, lon: 1 }]),
    ]);
    expect(result.zones.map((z) => z.id)).toEqual([1]);
    expect(result.unplaced).toEqual([
      { id: 2, name: 'Zone 2' },
      { id: 3, name: 'Zone 3' },
    ]);
  });

  it('lists the whole-field zone when the garden has no border', () => {
    const result = projectGarden(null, [zone(9, [], true), zone(1)]);
    expect(result.border).toBeNull();
    expect(result.zones.map((z) => z.id)).toEqual([1]);
    expect(result.unplaced).toEqual([{ id: 9, name: 'Zone 9' }]);
  });

  it('returns an empty drawing when nothing has a shape', () => {
    const result = projectGarden(undefined, [zone(2, [])]);
    expect(result).toEqual({
      width: VIEW_SIZE,
      height: VIEW_SIZE,
      border: null,
      zones: [],
      unplaced: [{ id: 2, name: 'Zone 2' }],
    });
  });
});
