import * as THREE from 'three';

/** Tileable pixel data generated locally, supported without a DOM or canvas. */
export function createSoilTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  let seed = 193;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      seed = (seed * 16807) % 2147483647;
      const noise = seed / 2147483647;
      const furrow = Math.cos((x / size) * Math.PI * 16);
      const variation = 0.83 + noise * 0.22 + furrow * 0.08;
      const i = (y * size + x) * 4;
      data.set(
        [
          Math.round(151 * variation),
          Math.round(120 * variation),
          Math.round(83 * variation),
          255,
        ],
        i,
      );
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.18, 0.18);
  texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
