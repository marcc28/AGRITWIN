import * as THREE from 'three';

import { signedArea, type LocalPoint } from './geometry';

/** Three.js requires opposite ring winding for holes. */
export function makeShape(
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
    const clockwise = signedArea(hole) > 0 ? [...hole].reverse() : hole;
    const path = new THREE.Path();
    clockwise.forEach((point, index) =>
      index ? path.lineTo(point.x, point.z) : path.moveTo(point.x, point.z),
    );
    path.closePath();
    shape.holes.push(path);
  });
  return shape;
}
