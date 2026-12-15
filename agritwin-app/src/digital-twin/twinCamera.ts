import type { PerspectiveCamera } from 'three';

import type { TwinField } from './twinGeometry';

export const CAMERA_FOV = 50;
/** Camera height, × its distance to the garden centre. */
const HEIGHT = 0.42;
/**
 * Height of the point it looks at, × the same distance: about 11° down, so the
 * horizon sits in the upper third of the view with the sky over it.
 */
const AIM = 0.22;

function cameraDistance(
  field: Pick<TwinField, 'width' | 'depth'>,
  zoom: number,
) {
  return (Math.max(field.width, field.depth, 8) * 1.3) / zoom;
}

/** Point the camera looks at and turns around. */
export function twinCameraTarget(
  field: Pick<TwinField, 'width' | 'depth'>,
  zoom: number,
): [number, number, number] {
  return [0, cameraDistance(field, zoom) * AIM, 0];
}

/**
 * Looks at the garden like a person on a small hill at `angle` around it,
 * with the landscape and the sky behind; zoom > 1 comes closer.
 */
export function placeTwinCamera(
  camera: PerspectiveCamera,
  field: Pick<TwinField, 'width' | 'depth'>,
  angle: number,
  zoom: number,
) {
  const extent = Math.max(field.width, field.depth, 8);
  const distance = cameraDistance(field, zoom);
  camera.position.set(
    Math.sin(angle) * distance,
    distance * HEIGHT,
    Math.cos(angle) * distance,
  );
  camera.lookAt(...twinCameraTarget(field, zoom));
  camera.fov = CAMERA_FOV;
  camera.near = Math.max(0.1, extent / 200);
  camera.far = Math.max(300, extent * 14);
  camera.updateProjectionMatrix();
}
