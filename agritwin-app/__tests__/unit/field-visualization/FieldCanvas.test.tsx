import React from 'react';
import { act, create } from 'react-test-renderer';
import WebCanvas from '@/field-visualization/FieldCanvas.web';
import NativeCanvas from '@/field-visualization/FieldCanvas.native';
import type { FieldCanvasProps } from '@/field-visualization/FieldCanvas.web';

const mockThreeState = () => ({
  camera: {
    position: { set: jest.fn() },
    lookAt: jest.fn(),
    updateProjectionMatrix: jest.fn(),
  },
  invalidate: jest.fn(),
});
jest.mock('@react-three/fiber', () => ({
  Canvas: 'Canvas',
  useThree: () => mockThreeState(),
}));
jest.mock('@react-three/fiber/native', () => ({
  Canvas: 'Canvas',
  useThree: () => mockThreeState(),
}));
jest.mock('@react-three/drei/core/OrbitControls', () => ({
  OrbitControls: 'OrbitControls',
}));
jest.mock('three', () => ({
  Vector3: class {
    constructor(_x: number, _y: number, _z: number) {}
  },
}));
jest.mock('@/field-visualization/FieldScene', () => ({
  FieldScene: 'FieldScene',
}));
jest.mock('@/field-visualization/FrameMonitor', () => ({
  __esModule: true,
  default: 'FrameMonitor',
}));

const ring = [
  { x: -10, z: -10 },
  { x: 10, z: -10 },
  { x: 10, z: 10 },
  { x: -10, z: 10 },
];
const props: FieldCanvasProps = {
  field: {
    id: 1,
    name: 'Hort',
    width: 20,
    depth: 20,
    boundary: ring,
    excluded: [],
    zones: [],
  },
  angle: 0,
  zoom: 1,
  selectedZoneId: null,
  onSelectZone: jest.fn(),
  onSelectPlant: jest.fn(),
  onSlow: jest.fn(),
  wind: false,
  quality: 'high',
};

test('web renders on demand with capped pixel ratio', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<WebCanvas {...props} />);
  });
  const canvas = tree!.root.findAll(
    (node) => String(node.type) === 'Canvas',
  )[0];
  expect(canvas.props.frameloop).toBe('demand');
  expect(canvas.props.dpr).toEqual([1, 1.5]);
  expect(canvas.props.gl.antialias).toBe(false);
  act(() => tree!.unmount());
});

test('wind animation uses continuous frames on native', () => {
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<NativeCanvas {...props} wind />);
  });
  expect(
    tree!.root.findAll((node) => String(node.type) === 'Canvas')[0].props
      .frameloop,
  ).toBe('always');
  act(() => tree!.unmount());
});
