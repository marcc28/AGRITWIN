import * as THREE from 'three';

import { signedArea, type LocalPoint } from './twinGeometry';

/** Three.js needs the outer ring and the holes wound in opposite directions. */
export function ringShape(
  ring: LocalPoint[],
  holes: LocalPoint[][] = [],
): THREE.Shape {
  const outer = signedArea(ring) < 0 ? [...ring].reverse() : ring;
  const shape = new THREE.Shape();
  outer.forEach((point, index) =>
    index ? shape.lineTo(point.x, point.z) : shape.moveTo(point.x, point.z),
  );
  shape.closePath();
  holes.forEach((hole) => {
    const inner = signedArea(hole) > 0 ? [...hole].reverse() : hole;
    const path = new THREE.Path();
    inner.forEach((point, index) =>
      index ? path.lineTo(point.x, point.z) : path.moveTo(point.x, point.z),
    );
    path.closePath();
    shape.holes.push(path);
  });
  return shape;
}
