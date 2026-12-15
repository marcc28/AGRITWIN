import React from 'react';
import { act, create } from 'react-test-renderer';
import FrameMonitor from '@/field-visualization/FrameMonitor';
import FieldFallback from '@/field-visualization/FieldFallback';
import { positionFieldCamera } from '@/field-visualization/camera';
import type { FieldSceneData } from '@/field-visualization/geometry';
import type { PerspectiveCamera } from 'three';
import { useFrame } from '@react-three/fiber';

jest.mock('@react-three/fiber', () => ({ useFrame: jest.fn() }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Polygon: 'Polygon',
}));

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
      name: 'Tomato',
      ring,
      cropName: 'Tomato',
      cropKind: 'tomato',
      status: 'planted',
    },
  ],
};

test('fallback retains the recorded field, zone and excluded polygon', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<FieldFallback field={field} message="WebGL unavailable" />);
  });
  const polygons = tree!.root.findAll(
    (node) => String(node.type) === 'Polygon',
  );
  expect(polygons).toHaveLength(3);
  expect(polygons[1].props.fill).toBe('#86a974');
  act(() => tree!.unmount());
});

test('frame monitor lowers quality only after sustained slow animation', () => {
  const onSlow = jest.fn();
  act(() => {
    create(<FrameMonitor active onSlow={onSlow} />);
  });
  const callback = (useFrame as jest.Mock).mock.calls[0][0];
  callback({ clock: { elapsedTime: 1 } });
  callback({ clock: { elapsedTime: 5.1 } });
  callback({ clock: { elapsedTime: 10 } });
  expect(onSlow).toHaveBeenCalledTimes(1);
});

test('camera fits the field and clamps clipping planes', () => {
  const camera = {
    position: { set: jest.fn() },
    lookAt: jest.fn(),
    updateProjectionMatrix: jest.fn(),
    near: 0,
    far: 0,
  } as unknown as PerspectiveCamera;
  positionFieldCamera(camera, field, Math.PI / 4, 1);
  expect(camera.position.set).toHaveBeenCalled();
  expect(camera.near).toBeGreaterThanOrEqual(0.5);
  expect(camera.far).toBeGreaterThanOrEqual(200);
  expect(camera.updateProjectionMatrix).toHaveBeenCalledTimes(1);
});
