import React from 'react';
import { act, create } from 'react-test-renderer';
import ModelPlants from '@/field-visualization/ModelPlants';
import type { FieldSceneData } from '@/field-visualization/geometry';
import { useFrame } from '@react-three/fiber';

jest.mock('@react-three/fiber', () => ({ useFrame: jest.fn() }));
jest.mock('@react-three/drei/core/Gltf', () => ({
  useGLTF: () => ({
    scene: {
      updateMatrixWorld() {},
      traverse(callback: (value: unknown) => void) {
        callback(new (jest.requireMock('three').Mesh)());
      },
    },
  }),
}));
jest.mock('expo-asset', () => ({
  Asset: { fromModule: () => ({ uri: 'local-model.glb' }) },
}));
jest.mock('@/field-visualization/modelAssets', () => ({
  modelAssets: { tomato: 1 },
  modelHeights: { tomato: 2 },
}));
jest.mock('three', () => {
  class Vector3 {
    y = 0;
  }
  class Mesh {
    geometry = {};
    material = {};
    matrixWorld = {};
  }
  class Box3 {
    setFromObject() {
      return this;
    }
    getSize() {
      return { y: 1 };
    }
  }
  class Object3D {
    position = { set() {} };
    rotation = { set() {} };
    scale = { setScalar() {} };
    matrix = {};
    updateMatrix() {}
  }
  class Matrix4 {
    multiplyMatrices() {}
  }
  return { Vector3, Mesh, Box3, Object3D, Matrix4 };
});

const ring = [
  { x: -10, z: -10 },
  { x: 10, z: -10 },
  { x: 10, z: 10 },
  { x: -10, z: 10 },
];
const field: FieldSceneData = {
  id: 1,
  name: 'Hort',
  width: 20,
  depth: 20,
  boundary: ring,
  excluded: [],
  zones: [
    {
      id: 'a',
      name: 'Tomatoes',
      ring,
      cropName: 'Tomato',
      cropKind: 'tomato',
      status: 'planted',
    },
  ],
};

test('instances one local model for the current crop without fetching a recommendation', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <ModelPlants
        field={field}
        zone={field.zones[0]}
        onSelectPlant={jest.fn()}
        wind={false}
        budget={20}
      />,
    );
  });
  const meshes = tree!.root.findAllByType('instancedMesh');
  expect(meshes).toHaveLength(1);
  expect(meshes[0].props.args[2]).toBeGreaterThan(0);
  act(() => tree!.unmount());
});

test('updates shared instance matrices during wind without adding another crop', () => {
  const mesh = {
    setMatrixAt: jest.fn(),
    instanceMatrix: { needsUpdate: false },
    computeBoundingSphere: jest.fn(),
  };
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <ModelPlants
        field={field}
        zone={field.zones[0]}
        onSelectPlant={jest.fn()}
        wind
        budget={20}
      />,
      {
        createNodeMock: ({ type }) => (type === 'instancedMesh' ? mesh : null),
      },
    );
  });
  expect(mesh.setMatrixAt).toHaveBeenCalled();
  const callback = (useFrame as jest.Mock).mock.calls.at(-1)?.[0];
  act(() => callback({ clock: { elapsedTime: 2 } }));
  expect(mesh.instanceMatrix.needsUpdate).toBe(true);
  act(() => tree!.unmount());
});
