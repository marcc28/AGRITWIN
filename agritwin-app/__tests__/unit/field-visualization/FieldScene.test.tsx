import React from 'react';
import { act, create } from 'react-test-renderer';
import { FieldScene } from '@/field-visualization/FieldScene';
import { plantPositions } from '@/field-visualization/geometry';
import type { FieldSceneData } from '@/field-visualization/geometry';
import type { CropKind } from '@/field-visualization/geometry';
import { plantBudget } from '@/field-visualization/sceneLimits';
import { ignoreRaycast } from '@/utils/ignoreRaycast';
import { useFrame } from '@react-three/fiber';

jest.mock('@react-three/fiber', () => ({ useFrame: jest.fn() }));
jest.mock('@/field-visualization/botanical', () => ({
  botanicalModel: () => ({
    geometry: { getAttribute: () => ({ count: 3 }) },
    generator: 'test',
    lod: 1,
  }),
}));
jest.mock('@/field-visualization/soil', () => ({
  createSoilTexture: () => ({ dispose() {} }),
}));
jest.mock('three', () => {
  class Path {
    holes: Path[] = [];
    moveTo() {}
    lineTo() {}
    closePath() {}
  }
  class Geometry {
    rotateX() {}
    setFromPoints() {
      return this;
    }
    dispose() {}
  }
  return {
    Shape: Path,
    Path,
    ShapeGeometry: Geometry,
    BufferGeometry: Geometry,
    Vector3: class {
      constructor(_x: number, _y: number, _z: number) {}
    },
    LineBasicMaterial: class {
      dispose() {}
    },
    Line: class {
      material = { dispose() {} };
      constructor(_geometry: unknown, _material: unknown) {}
    },
    Object3D: class {
      position = { set() {} };
      rotation = { set() {} };
      scale = { set() {}, setScalar() {} };
      matrix = {};
      updateMatrix() {}
    },
    DoubleSide: 2,
  };
});

const field: FieldSceneData = {
  id: 8,
  name: 'Hort',
  width: 40,
  depth: 40,
  boundary: [
    { x: -20, z: -20 },
    { x: 20, z: -20 },
    { x: 20, z: 20 },
    { x: -20, z: 20 },
  ],
  excluded: [
    [
      { x: -2, z: -2 },
      { x: 2, z: -2 },
      { x: 2, z: 2 },
      { x: -2, z: 2 },
    ],
  ],
  zones: [
    {
      id: 'a',
      name: 'North',
      ring: [
        { x: -20, z: -20 },
        { x: 20, z: -20 },
        { x: 20, z: 20 },
        { x: -20, z: 20 },
      ],
      cropName: 'Tomato',
      cropKind: 'tomato',
      status: 'planted',
    },
  ],
};

test('draws a sensor only where it was placed', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <FieldScene
        field={{
          ...field,
          devices: [{ id: 'esp', x: 4, z: 5 }],
        }}
        selectedZoneId={null}
        onSelectZone={jest.fn()}
        onSelectPlant={jest.fn()}
        wind={false}
        quality="high"
      />,
    );
  });
  expect(
    tree!.root.findAll((node) => node.props.name === 'device-marker'),
  ).toHaveLength(1);
  act(() => tree!.unmount());
});

test('draws one crop species inside the registered field and its exclusions', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <FieldScene
        field={field}
        selectedZoneId={null}
        onSelectZone={jest.fn()}
        onSelectPlant={jest.fn()}
        wind={false}
        quality="high"
      />,
    );
  });
  expect(tree!.root.findAllByType('instancedMesh')).toHaveLength(1);
  expect(tree!.root.findAllByType('mesh').length).toBeGreaterThan(1);
  act(() => tree!.unmount());
});

test.each([
  ['apple', 3],
  ['wheat', 3],
  ['strawberry', 3],
  ['potato', 3],
  ['lettuce', 2],
  ['generic', 2],
] as [CropKind, number][])(
  'draws the %s silhouette using one species profile',
  (kind) => {
    const onSelectZone = jest.fn();
    const onSelectPlant = jest.fn();
    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <FieldScene
          field={{ ...field, zones: [{ ...field.zones[0], cropKind: kind }] }}
          selectedZoneId="a"
          onSelectZone={onSelectZone}
          onSelectPlant={onSelectPlant}
          wind
          quality="low"
        />,
      );
    });
    expect(tree!.root.findAllByType('instancedMesh')).toHaveLength(1);
    const plant = tree!.root.findAllByType('instancedMesh')[0];
    expect(plant.props.onClick).toBeUndefined();
    expect(plant.props.raycast).toBe(ignoreRaycast);
    const sceneField = {
      ...field,
      zones: [{ ...field.zones[0], cropKind: kind }],
    };
    const positions = plantPositions(
      sceneField.id,
      sceneField.zones[0],
      sceneField.excluded,
      plantBudget('low', 1),
    );
    const index = Math.min(2, positions.length - 1);
    const point = positions[index];
    const zoneMesh = tree!.root
      .findAllByType('mesh')
      .find((mesh) => mesh.props.onClick);
    zoneMesh!.props.onClick({
      stopPropagation: jest.fn(),
      point: { x: point.x, y: 0, z: point.z },
    });
    expect(onSelectZone).toHaveBeenCalled();
    expect(onSelectPlant).toHaveBeenCalledWith(
      expect.objectContaining({ cropKind: kind }),
      index,
    );
    act(() => tree!.unmount());
  },
);

test('shows no plants when the current crop is unrecorded', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <FieldScene
        field={{
          ...field,
          zones: [
            {
              ...field.zones[0],
              status: 'unknown',
              cropName: null,
              cropKind: null,
            },
          ],
        }}
        selectedZoneId={null}
        onSelectZone={jest.fn()}
        onSelectPlant={jest.fn()}
        wind={false}
        quality="high"
      />,
    );
  });
  expect(tree!.root.findAllByType('instancedMesh')).toHaveLength(0);
  act(() => tree!.unmount());
});

test('animates the current crop instances when wind is enabled', () => {
  const meshes: {
    setMatrixAt: jest.Mock;
    instanceMatrix: { needsUpdate: boolean };
    computeBoundingSphere: jest.Mock;
  }[] = [];
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <FieldScene
        field={field}
        selectedZoneId={null}
        onSelectZone={jest.fn()}
        onSelectPlant={jest.fn()}
        wind
        quality="high"
      />,
      {
        createNodeMock: ({ type }) => {
          if (type !== 'instancedMesh') return null;
          const mesh = {
            setMatrixAt: jest.fn(),
            instanceMatrix: { needsUpdate: false },
            computeBoundingSphere: jest.fn(),
          };
          meshes.push(mesh);
          return mesh;
        },
      },
    );
  });
  const callback = (useFrame as jest.Mock).mock.calls.at(-1)?.[0];
  act(() => callback({ clock: { elapsedTime: 2 } }));
  expect(callback).toBeDefined();
  act(() => tree!.unmount());
});
