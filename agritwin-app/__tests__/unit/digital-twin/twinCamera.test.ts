import type { PerspectiveCamera } from 'three';

import {
  CAMERA_FOV,
  placeTwinCamera,
  twinCameraTarget,
} from '@/digital-twin/twinCamera';

const camera = () => {
  const position = { x: 0, y: 0, z: 0 };
  return {
    position: {
      ...position,
      set(x: number, y: number, z: number) {
        Object.assign(this, { x, y, z });
      },
    },
    lookAt: jest.fn(),
    updateProjectionMatrix: jest.fn(),
    fov: 0,
    near: 0,
    far: 0,
  };
};

test('looks at the garden from a low angle, with room for the sky', () => {
  const field = { width: 100, depth: 60 };
  const cam = camera();
  placeTwinCamera(cam as unknown as PerspectiveCamera, field, 0, 1);
  expect(cam.position.x).toBeCloseTo(0);
  expect(cam.position.z).toBeCloseTo(130);
  expect(cam.position.y).toBeCloseTo(130 * 0.42);
  expect(cam.lookAt).toHaveBeenCalledWith(...twinCameraTarget(field, 1));
  // About 11° down: the horizon stays in the upper part of the view.
  const [, aimY] = twinCameraTarget(field, 1);
  const pitch = Math.atan((cam.position.y - aimY) / 130) * (180 / Math.PI);
  expect(pitch).toBeGreaterThan(9);
  expect(pitch).toBeLessThan(13);
  expect(cam.fov).toBe(CAMERA_FOV);
  expect(cam.updateProjectionMatrix).toHaveBeenCalled();
});

test('comes closer with zoom and keeps the same angle', () => {
  const field = { width: 100, depth: 60 };
  const far = camera();
  const near = camera();
  placeTwinCamera(far as unknown as PerspectiveCamera, field, Math.PI / 2, 1);
  placeTwinCamera(near as unknown as PerspectiveCamera, field, Math.PI / 2, 2);
  expect(near.position.x).toBeCloseTo(far.position.x / 2);
  expect(near.position.y / near.position.x).toBeCloseTo(
    far.position.y / far.position.x,
  );
  expect(twinCameraTarget(field, 2)[1]).toBeCloseTo(
    twinCameraTarget(field, 1)[1] / 2,
  );
});
