import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useFrame } from '@react-three/fiber';

import type { GrowthStage, ZoneGrowth } from '@/digital-twin/growth';
import type {
  DayWeather,
  SceneWeather,
  TwinDayView,
} from '@/digital-twin/twinForecast';
import {
  LOOK_COLORS,
  NIGHT_LOOK,
  SKY_LOOK,
  mixColor,
  moistureColor,
  soilColor,
} from '@/digital-twin/twinLook';
import { botanicalModel } from '@/field-visualization/botanical';
import type { TwinField, TwinZone } from '@/digital-twin/twinGeometry';
import {
  SCENE_COLORS,
  TwinScene,
  fencePosts,
  swayOf,
  zoneAnchor,
} from '@/digital-twin/TwinScene';

const mockRotations: number[][] = [];
jest.mock('@react-three/fiber', () => ({
  useFrame: jest.fn(),
  useThree: (select?: (state: { camera: object }) => unknown) => {
    const state = {
      camera: {
        fov: 50,
        aspect: 1,
        position: { length: () => 12, x: 0, y: 4, z: 10 },
        quaternion: {},
      },
    };
    return select ? select(state) : state;
  },
}));
jest.mock('@/field-visualization/botanical', () => ({
  botanicalModel: jest.fn((kind: string, lod: number) => ({
    geometry: { kind, lod },
    generator: kind,
    lod,
  })),
}));
jest.mock('three', () => {
  class Path {
    holes: Path[] = [];
    moveTo() {}
    lineTo() {}
    closePath() {}
  }
  class Geometry {
    rotateX() {
      return this;
    }
    setFromPoints() {
      return this;
    }
    dispose() {}
  }
  return {
    Shape: Path,
    Path,
    ExtrudeGeometry: Geometry,
    BufferGeometry: Geometry,
    Vector3: class {
      x = 0;
      y = 0;
      z = 0;
      set(x: number, y: number, z: number) {
        Object.assign(this, { x, y, z });
        return this;
      }
      applyQuaternion() {
        return this;
      }
      project() {
        this.x = this.x / 20;
        this.y = 0;
        this.z = 0.5;
        return this;
      }
    },
    LineBasicMaterial: class {
      dispose() {}
    },
    Line: class {
      geometry: Geometry;
      material: { dispose: () => void };
      constructor(geometry: Geometry, material: { dispose: () => void }) {
        this.geometry = geometry;
        this.material = material;
      }
    },
    Object3D: class {
      position = {
        set() {},
        copy() {
          return this;
        },
        add() {
          return this;
        },
      };
      quaternion = { copy() {} };
      rotation = {
        set: (...values: number[]) => mockRotations.push(values),
      };
      scale = { set() {}, setScalar() {} };
      rotateZ() {}
      matrix = {};
      updateMatrix() {}
      lookAt() {}
    },
    DoubleSide: 2,
    BackSide: 1,
  };
});

const square = (from: number, to: number) => [
  { x: from, z: from },
  { x: to, z: from },
  { x: to, z: to },
  { x: from, z: to },
];

const zone = (values: Partial<TwinZone> = {}): TwinZone => ({
  id: 'a',
  name: 'North',
  ring: square(-10, 10),
  status: 'planted',
  cropName: 'Tomate',
  cropKind: 'tomato',
  plantedAt: '2026-06-01',
  harvestAt: '2026-09-19',
  ...values,
});

const field = (zones: TwinZone[]): TwinField => ({
  id: 8,
  name: 'Hort',
  boundary: square(-10, 10),
  excluded: [square(-1, 1)],
  zones,
  width: 20,
  depth: 20,
});

const staged = (stage: GrowthStage, progress: number): ZoneGrowth => ({
  kind: 'staged',
  stage,
  progress,
  plantedAt: '2026-06-01',
  harvestAt: '2026-09-19',
  estimatedHarvest: false,
  overdue: false,
});

function renderScene(
  zones: TwinZone[],
  growth: Record<string, ZoneGrowth | null>,
  extra: Partial<React.ComponentProps<typeof TwinScene>> = {},
  options?: Parameters<typeof create>[1],
) {
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(
      <TwinScene
        field={field(zones)}
        growth={growth}
        selectedZoneId={null}
        onSelectZone={jest.fn()}
        animate={false}
        quality="high"
        day={null}
        {...extra}
      />,
      options,
    );
  });
  return tree!;
}

const colors = (tree: ReactTestRenderer) =>
  tree.root
    .findAllByType('meshStandardMaterial' as never)
    .map((material) => material.props.color);
const instanced = (tree: ReactTestRenderer) =>
  tree.root.findAllByType('instancedMesh' as never);
const named = (tree: ReactTestRenderer, name: string) =>
  instanced(tree).filter((mesh) => mesh.props.name === name);
/** The generated plant, the same mesh the crops view draws. */
const plantParts = (tree: ReactTestRenderer) =>
  instanced(tree).filter((mesh) => mesh.props.name === 'plant-botanical');

test('draws the garden as a soil block with tilled and grass zones', () => {
  const tree = renderScene(
    [
      zone(),
      zone({ id: 'b', status: 'empty', cropName: null, cropKind: null }),
    ],
    { a: staged('ready', 0.95), b: null },
  );
  const all = colors(tree);
  expect(all).toEqual(
    expect.arrayContaining([
      SCENE_COLORS.soilTop,
      SCENE_COLORS.soilSide,
      SCENE_COLORS.tilled,
      SCENE_COLORS.grass,
      SCENE_COLORS.excluded,
    ]),
  );
  // One generated plant for the tomato zone, and none in the empty zone.
  expect(plantParts(tree)).toHaveLength(1);
  expect(plantParts(tree)[0].props.args[0]).toEqual({
    kind: 'tomato',
    lod: 1,
  });
  expect(botanicalModel).toHaveBeenCalledWith('tomato', 1, 0, undefined);
  act(() => tree.unmount());
});

test('draws a just-sown zone with the same generated plant, only smaller', () => {
  const tree = renderScene([zone()], { a: staged('seed', 0.02) });
  expect(plantParts(tree)).toHaveLength(1);
  expect(plantParts(tree)[0].props.args[0]).toEqual({
    kind: 'tomato',
    lod: 1,
  });
  act(() => tree.unmount());
});

test('keeps the generated plant while the crop is flowering', () => {
  const tree = renderScene([zone()], { a: staged('flowering', 0.7) });
  expect(plantParts(tree)).toHaveLength(1);
  expect(botanicalModel).toHaveBeenCalledWith('tomato', 1, 0, undefined);
  act(() => tree.unmount());
});

test('draws nothing yet in a planned zone and an adult crop without a date', () => {
  const planned = renderScene([zone({ status: 'planned' })], {
    a: { kind: 'planned', plantedAt: '2026-12-20' },
  });
  expect(plantParts(planned)).toHaveLength(0);
  act(() => planned.unmount());

  const undated = renderScene([zone({ plantedAt: null })], {
    a: { kind: 'noDate' },
  });
  expect(plantParts(undated)).toHaveLength(1);
  act(() => undated.unmount());
});

test.each(['lettuce', 'pumpkin', 'corn', 'apple', 'generic'] as const)(
  'draws the generated %s plant',
  (kind) => {
    const tree = renderScene([zone({ cropKind: kind })], {
      a: staged('ready', 0.95),
    });
    expect(plantParts(tree)).toHaveLength(1);
    expect(botanicalModel).toHaveBeenCalledWith(kind, 1, 0, undefined);
    act(() => tree.unmount());
  },
);

test('selects a zone from the ground without raycasting the plants', () => {
  const onSelectZone = jest.fn();
  const tree = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    { onSelectZone, selectedZoneId: 'a' },
  );
  const stopPropagation = jest.fn();
  expect(plantParts(tree)[0].props.onClick).toBeUndefined();
  expect(plantParts(tree)[0].props.raycast).toEqual(expect.any(Function));
  const ground = tree.root
    .findAllByType('mesh' as never)
    .find((mesh) => mesh.props.onClick);
  ground!.props.onClick({ stopPropagation });
  expect(onSelectZone).toHaveBeenCalledTimes(1);
  expect(onSelectZone).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'a' }),
  );
  expect(stopPropagation).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

test('sways the plants only while the animation is on', () => {
  const meshes: {
    setMatrixAt: jest.Mock;
    instanceMatrix: { needsUpdate: boolean };
  }[] = [];
  const createNodeMock = ({ type }: { type: unknown }) => {
    if (type !== 'instancedMesh') return null;
    const mesh = {
      setMatrixAt: jest.fn(),
      instanceMatrix: { needsUpdate: false },
      computeBoundingSphere: jest.fn(),
    };
    meshes.push(mesh);
    return mesh;
  };
  const tree = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    { animate: true },
    { createNodeMock },
  );
  const frame = (useFrame as jest.Mock).mock.calls.at(-1)?.[0];
  meshes.forEach((mesh) => {
    mesh.setMatrixAt.mockClear();
    mesh.instanceMatrix.needsUpdate = false;
  });
  act(() => frame({ clock: { elapsedTime: 2 } }));
  expect(meshes.some((mesh) => mesh.instanceMatrix.needsUpdate)).toBe(true);
  act(() => tree.unmount());

  const still = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    { animate: false },
    { createNodeMock },
  );
  const stillFrame = (useFrame as jest.Mock).mock.calls.at(-1)?.[0];
  meshes.forEach((mesh) => mesh.setMatrixAt.mockClear());
  act(() => stillFrame({ clock: { elapsedTime: 2 } }));
  expect(meshes.every((mesh) => mesh.setMatrixAt.mock.calls.length === 0)).toBe(
    true,
  );
  act(() => still.unmount());
});

const weather = (sky: DayWeather['sky'], rainMm = 0): DayWeather => ({
  sky,
  minC: 8,
  maxC: 18,
  rainMm,
  rainProbability: 50,
});
const dayView = (
  values: Partial<TwinDayView> & { soil?: TwinDayView['soil'] } = {},
): TwinDayView => ({
  offset: 1,
  date: '2026-12-15',
  weather: null,
  live: null,
  scene: null,
  soil: {},
  ...values,
});
const sceneOf = (
  sky: SceneWeather['sky'],
  values: Partial<SceneWeather> = {},
): SceneWeather => ({
  sky,
  night: false,
  precipitationMm: sky === 'rain' || sky === 'storm' || sky === 'snow' ? 6 : 0,
  windSpeed: 3,
  snowCover: sky === 'snow' ? 0.9 : 0,
  ...values,
});
const skyDay = (sky: SceneWeather['sky'], values: Partial<SceneWeather> = {}) =>
  dayView({ weather: weather(sky), scene: sceneOf(sky, values) });
const background = (tree: ReactTestRenderer) =>
  tree.root.findAllByType('color' as never)[0].props.args[0];

test('colours each zone by its soil moisture: wet soil is darker', () => {
  const zones = [
    zone(),
    zone({ id: 'b', status: 'empty', cropName: null, cropKind: null }),
  ];
  const growth = { a: staged('growing', 0.4), b: null };
  const tree = renderScene(zones, growth, {
    day: dayView({
      soil: {
        a: { moisture: 65, stress: 0 },
        b: { moisture: 20, stress: null },
      },
    }),
  });
  const all = colors(tree);
  expect(all).toContain(moistureColor(65));
  expect(all).toContain(moistureColor(20));
  expect(all).not.toContain(SCENE_COLORS.tilled);
  act(() => tree.unmount());

  expect(soilColor(70, true, '#000000')).toBe(LOOK_COLORS.tilledWet);
  expect(soilColor(10, true, '#000000')).toBe(LOOK_COLORS.tilledDry);
  expect(soilColor(null, true, '#123456')).toBe('#123456');
});

test('keeps the generated plant when the crop is short of water', () => {
  const thirsty = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    { day: dayView({ soil: { a: { moisture: 18, stress: 0.8 } } }) },
  );
  expect(plantParts(thirsty)).toHaveLength(1);
  expect(
    plantParts(thirsty)[0].findByType('meshStandardMaterial' as never).props,
  ).toEqual(expect.objectContaining({ vertexColors: true }));
  act(() => thirsty.unmount());
});

test('bends a thirsty plant away from the vertical', () => {
  const createNodeMock = ({ type }: { type: unknown }) =>
    type === 'instancedMesh'
      ? {
          setMatrixAt: jest.fn(),
          instanceMatrix: { needsUpdate: false },
          computeBoundingSphere: jest.fn(),
        }
      : null;
  const leaning = () =>
    mockRotations.some(([x, , z]) => Math.abs(x) + Math.abs(z) > 0.3);

  mockRotations.length = 0;
  const healthy = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    { day: dayView({ soil: { a: { moisture: 50, stress: 0 } } }) },
    { createNodeMock },
  );
  expect(mockRotations.length).toBeGreaterThan(0);
  expect(leaning()).toBe(false);
  act(() => healthy.unmount());

  mockRotations.length = 0;
  const thirsty = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    { day: dayView({ soil: { a: { moisture: 18, stress: 0.8 } } }) },
    { createNodeMock },
  );
  expect(leaning()).toBe(true);
  act(() => thirsty.unmount());
});

test('draws the sky of the day: sun, clouds, rain and fog', () => {
  const sunny = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('clear'),
    },
  );
  expect(background(sunny)).toBe(SKY_LOOK.clear.background);
  expect(
    sunny.root
      .findAllByType('meshBasicMaterial' as never)
      .map((material) => material.props.color),
  ).toContain(LOOK_COLORS.sun);
  act(() => sunny.unmount());

  const rainy = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('rain'),
    },
  );
  expect(background(rainy)).toBe(SKY_LOOK.rain.background);
  expect(colors(rainy)).toContain(SKY_LOOK.rain.cloudColor);
  expect(named(rainy, 'rain')).toHaveLength(1);
  expect(named(rainy, 'snow')).toHaveLength(0);
  act(() => rainy.unmount());

  const foggy = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('fog'),
    },
  );
  expect(foggy.root.findAllByType('fog' as never)).toHaveLength(1);
  act(() => foggy.unmount());

  const unknown = renderScene([zone()], { a: staged('ready', 0.95) });
  expect(background(unknown)).toBe(SCENE_COLORS.sky);
  expect(unknown.root.findAllByType('fog' as never)).toHaveLength(0);
  act(() => unknown.unmount());
});

test('lets the rain fall only while the animation is on', () => {
  const drops = {
    setMatrixAt: jest.fn(),
    instanceMatrix: { needsUpdate: false },
    computeBoundingSphere: jest.fn(),
  };
  const createNodeMock = ({ type }: { type: unknown }) =>
    type === 'instancedMesh' ? drops : null;
  const rainy = (animate: boolean) =>
    renderScene(
      [zone({ status: 'empty', cropName: null, cropKind: null })],
      { a: null },
      { animate, day: skyDay('storm') },
      { createNodeMock },
    );
  const frames = () =>
    (useFrame as jest.Mock).mock.calls.map((call) => call[0]);

  (useFrame as jest.Mock).mockClear();
  const moving = rainy(true);
  drops.setMatrixAt.mockClear();
  act(() =>
    frames().forEach((frame) =>
      frame(
        {
          clock: { elapsedTime: 1 },
          camera: { position: { x: 1, y: 2, z: 1 } },
        },
        0.05,
      ),
    ),
  );
  expect(drops.setMatrixAt).toHaveBeenCalled();
  act(() => moving.unmount());

  (useFrame as jest.Mock).mockClear();
  const still = rainy(false);
  drops.setMatrixAt.mockClear();
  act(() =>
    frames().forEach((frame) =>
      frame(
        {
          clock: { elapsedTime: 1 },
          camera: { position: { x: 1, y: 2, z: 1 } },
        },
        0.05,
      ),
    ),
  );
  expect(drops.setMatrixAt).not.toHaveBeenCalled();
  act(() => still.unmount());
});

test('keeps the plants and paints the soil by its moisture', () => {
  const zones = [
    zone(),
    zone({ id: 'b', status: 'empty', cropName: null, cropKind: null }),
  ];
  const tree = renderScene(
    zones,
    { a: staged('ready', 0.95), b: null },
    {
      day: dayView({ soil: { a: { moisture: 30, stress: 0.5 } } }),
    },
  );
  const all = colors(tree);
  expect(all).toContain(moistureColor(30));
  expect(all).toContain(SCENE_COLORS.grass);
  expect(plantParts(tree).length).toBeGreaterThan(0);
  act(() => tree.unmount());
});

test('lets it snow and covers the soil and the plants with snow', () => {
  const tree = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('snow', { snowCover: 1 }),
    },
  );
  expect(named(tree, 'snow')).toHaveLength(1);
  expect(named(tree, 'rain')).toHaveLength(0);
  expect(colors(tree)).toContain(
    mixColor(SCENE_COLORS.tilled, LOOK_COLORS.snow, 0.85),
  );
  expect(plantParts(tree)).toHaveLength(1);
  expect(named(tree, 'puddles')).toHaveLength(0);
  act(() => tree.unmount());
});

test('draws the night with the moon and stars instead of the sun', () => {
  const tree = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('clear', { night: true }),
    },
  );
  expect(background(tree)).toBe(NIGHT_LOOK.background);
  const basic = tree.root
    .findAllByType('meshBasicMaterial' as never)
    .map((material) => material.props.color);
  expect(basic).toContain(LOOK_COLORS.moon);
  expect(basic).not.toContain(LOOK_COLORS.sun);
  expect(named(tree, 'stars')).toHaveLength(1);
  act(() => tree.unmount());
});

test('leaves puddles on soaked soil and in heavy rain', () => {
  const dry = renderScene(
    [zone()],
    { a: staged('growing', 0.4) },
    {
      day: dayView({ soil: { a: { moisture: 40, stress: 0 } } }),
    },
  );
  expect(named(dry, 'puddles')).toHaveLength(0);
  act(() => dry.unmount());

  const soaked = renderScene(
    [zone()],
    { a: staged('growing', 0.4) },
    {
      day: dayView({ soil: { a: { moisture: 66, stress: 0 } } }),
    },
  );
  expect(named(soaked, 'puddles')).toHaveLength(1);
  act(() => soaked.unmount());

  const pouring = renderScene(
    [zone()],
    { a: staged('growing', 0.4) },
    {
      day: skyDay('rain', { precipitationMm: 8 }),
    },
  );
  expect(named(pouring, 'puddles')).toHaveLength(1);
  act(() => pouring.unmount());
});

test('places the garden in a meadow behind a wooden fence', () => {
  const tree = renderScene([zone()], { a: staged('ready', 0.95) });
  expect(named(tree, 'fence-posts')).toHaveLength(1);
  expect(named(tree, 'tree-trunks')).toHaveLength(0);
  expect(colors(tree)).toContain(LOOK_COLORS.meadow);
  expect(colors(tree)).toContain(LOOK_COLORS.fence);
  act(() => tree.unmount());

  const dry = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: dayView({ soil: { a: { moisture: 18, stress: 0.8 } } }),
    },
  );
  expect(colors(dry)).toContain(LOOK_COLORS.meadowDry);
  act(() => dry.unmount());
});

test('reports where each zone label goes on the canvas', () => {
  const onLabels = jest.fn();
  (useFrame as jest.Mock).mockClear();
  const tree = renderScene(
    [zone(), zone({ id: 'b', ring: square(10, 20) })],
    { a: staged('ready', 0.95), b: staged('seed', 0.02) },
    { onLabels },
  );
  const frame = (useFrame as jest.Mock).mock.calls.at(-1)?.[0];
  const state = { camera: {}, size: { width: 400, height: 300 } };
  act(() => frame(state));
  expect(onLabels).toHaveBeenCalledWith([
    { id: 'a', x: 200, y: 150, visible: true },
    { id: 'b', x: 350, y: 150, visible: true },
  ]);
  act(() => frame(state));
  expect(onLabels).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());

  expect(zoneAnchor({ ring: square(10, 20) })).toEqual({ x: 15, z: 15 });
});

test('draws a sensor only where it was placed', () => {
  let tree: ReactTestRenderer;
  act(() => {
    tree = create(
      <TwinScene
        field={{
          ...field([zone()]),
          devices: [{ id: 'esp', x: 1, z: 2 }],
        }}
        growth={{ a: staged('ready', 0.95) }}
        selectedZoneId={null}
        onSelectZone={jest.fn()}
        animate={false}
        quality="high"
        day={null}
      />,
    );
  });
  expect(
    tree!.root.findAll((node) => node.props.name === 'device-marker'),
  ).toHaveLength(1);
  act(() => tree!.unmount());
});

test('sways the plants more with stronger wind and keeps calm air still', () => {
  expect(swayOf(0)).toBe(0);
  expect(swayOf(-3)).toBe(0);
  expect(swayOf(0.2)).toBe(0);
  expect(swayOf(8)).toBeGreaterThan(0);
  expect(swayOf(8)).toBeLessThan(swayOf(20));
  expect(swayOf(30)).toBe(swayOf(20));
});

test('puts posts all along the boundary, one at each corner', () => {
  const posts = fencePosts(square(0, 10), 2.5);
  expect(posts).toHaveLength(16);
  expect(posts).toEqual(
    expect.arrayContaining([
      { x: 0, z: 0 },
      { x: 10, z: 0 },
      { x: 10, z: 10 },
      { x: 0, z: 10 },
      { x: 2.5, z: 0 },
    ]),
  );
  expect(fencePosts(square(0, 1), 5)).toHaveLength(4);
});

const meshNamed = (tree: ReactTestRenderer, name: string) =>
  tree.root.findAll(
    (node) => node.props.name === name && typeof node.type === 'string',
  );

test('draws the sky dome and clouds only when the sky has them', () => {
  const clear = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('clear'),
    },
  );
  expect(meshNamed(clear, 'sky')).toHaveLength(1);
  expect(meshNamed(clear, 'clouds')).toHaveLength(0);
  act(() => clear.unmount());

  const cloudy = renderScene(
    [zone()],
    { a: staged('ready', 0.95) },
    {
      day: skyDay('clouds'),
    },
  );
  expect(meshNamed(cloudy, 'clouds')).toHaveLength(1);
  expect(colors(cloudy)).toContain(SKY_LOOK.clouds.cloudColor);
  act(() => cloudy.unmount());
});

test('strikes lightning from the clouds to the ground in a storm', () => {
  const bolt = {
    setMatrixAt: jest.fn(),
    instanceMatrix: { needsUpdate: false },
    computeBoundingSphere: jest.fn(),
    visible: false,
  };
  const createNodeMock = ({ type, props }: React.ReactElement) =>
    type === 'instancedMesh' &&
    (props as { name?: string }).name === 'lightning'
      ? bolt
      : null;
  (useFrame as jest.Mock).mockClear();
  const storm = renderScene(
    [zone({ status: 'empty', cropName: null, cropKind: null })],
    { a: null },
    { animate: true, day: skyDay('storm') },
    { createNodeMock },
  );
  expect(named(storm, 'lightning')).toHaveLength(1);
  const state = {
    clock: { elapsedTime: 2 },
    camera: { position: { x: 20, y: 9, z: 20 }, fov: 50, aspect: 1.3 },
  };
  act(() =>
    (useFrame as jest.Mock).mock.calls.forEach(([frame]) => frame(state, 0.05)),
  );
  expect(bolt.setMatrixAt).toHaveBeenCalledTimes(12);
  expect(bolt.visible).toBe(true);
  act(() => storm.unmount());
});
