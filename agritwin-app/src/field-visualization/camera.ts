import type { PerspectiveCamera } from 'three';
import type { FieldSceneData } from './geometry';

export function positionFieldCamera(
  camera: PerspectiveCamera,
  field: Pick<FieldSceneData, 'width' | 'depth'>,
  angle: number,
  zoom: number,
) {
  const extent = Math.max(field.width, field.depth, 12);
  const radius = (extent * 1.05) / zoom;
  camera.position.set(
    Math.sin(angle) * radius,
    radius * 0.85,
    Math.cos(angle) * radius,
  );
  camera.lookAt(0, 0, 0);
  camera.near = Math.max(0.5, extent / 150);
  camera.far = Math.max(200, extent * 12);
  camera.updateProjectionMatrix();
}
