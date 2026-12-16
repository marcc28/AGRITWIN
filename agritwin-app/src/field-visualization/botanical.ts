import * as THREE from 'three';
import type { CropKind } from './geometry';
import type { PlantProfile } from './botanicalProfiles';

export type BotanicalModel = {
  geometry: THREE.BufferGeometry;
  generator: string;
  lod: number;
};
const cache = new Map<string, BotanicalModel>();

// Every surface is generated here. Vertex colors allow a whole plant to share one material.
export function botanicalModel(
  kind: CropKind,
  lod = 1,
  seed = 0,
  profile?: PlantProfile,
): BotanicalModel {
  const key = `${profile?.id ?? kind}:${lod}:${seed}`;
  const cached = cache.get(key);
  if (cached) return cached;
  let state = (seed + 1) * 12347;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const parts: THREE.BufferGeometry[] = [];
  const detail = lod === 0 ? 12 : lod === 1 ? 7 : 4;
  const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  function add(geometry: THREE.BufferGeometry, color: string) {
    const g = geometry.toNonIndexed();
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.deleteAttribute('uv');
    parts.push(g);
    geometry.dispose();
  }
  function stem(points: THREE.Vector3[], radius: number, color = '#527c39') {
    add(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points),
        detail,
        radius,
        lod === 2 ? 4 : 6,
        false,
      ),
      color,
    );
  }
  function leaf(
    base: THREE.Vector3,
    angle: number,
    length: number,
    width: number,
    rise: number,
    type: 'smooth' | 'serrated' | 'ruffle' | 'blade' = 'smooth',
    color = '#508744',
  ) {
    const vertices: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    const c = new THREE.Color(color);
    const rows = detail * 2,
      cols = lod === 2 ? 2 : 4;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const envelope = Math.pow(
        Math.max(0.001, Math.sin(Math.PI * t)),
        type === 'blade' ? 0.7 : 0.65,
      );
      const edge =
        type === 'serrated' ? 1 + 0.16 * Math.sin(t * Math.PI * 16) : 1;
      for (let j = 0; j <= cols; j++) {
        const s = (2 * j) / cols - 1;
        const lateral = s * width * envelope * edge;
        const forward = length * t;
        const curl =
          type === 'ruffle'
            ? Math.pow(Math.abs(s), 3) * Math.sin(t * 25) * width * 0.23
            : 0;
        const y =
          rise * t +
          length * 0.23 * Math.sin(Math.PI * t) -
          Math.abs(s) * width * 0.18 +
          curl;
        vertices.push(
          base.x + Math.cos(angle) * forward - Math.sin(angle) * lateral,
          base.y + y,
          base.z + Math.sin(angle) * forward + Math.cos(angle) * lateral,
        );
        const shade = j === cols / 2 ? 1.18 : 0.82 + 0.16 * t;
        colors.push(c.r * shade, c.g * shade, c.b * shade);
        if (i < rows && j < cols) {
          const n = i * (cols + 1) + j;
          indices.push(
            n,
            n + cols + 1,
            n + 1,
            n + 1,
            n + cols + 1,
            n + cols + 2,
          );
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(indices);
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    parts.push(g.toNonIndexed());
    g.dispose();
  }
  function fruit(
    p: THREE.Vector3,
    radius: number,
    color: string,
    elongation = 1,
  ) {
    const g = new THREE.SphereGeometry(radius, detail + 2, detail);
    g.scale(1, elongation, 1);
    g.translate(p.x, p.y, p.z);
    add(g, color);
  }
  const turn = Math.PI * (3 - Math.sqrt(5));
  const detailedProfiles: Record<string, CropKind> = {
    'Solanum lycopersicum': 'tomato',
    'Zea mays': 'corn',
    'Triticum aestivum': 'wheat',
    'Hordeum vulgare': 'barley',
    'Oryza sativa': 'rice',
    'Lactuca sativa': 'lettuce',
    'Olea europaea': 'olive',
    'Allium cepa': 'onion',
    'Malus domestica': 'apple',
    'Citrus sinensis': 'orange',
    'Citrus limon': 'lemon',
  };
  if (profile && detailedProfiles[profile.id])
    kind = detailedProfiles[profile.id];
  if (profile && !detailedProfiles[profile.id]) {
    const { form, height: h, spread: w, leaf: green, produce, shape } = profile;
    if (form === 'rosette' || form === 'bulb' || form === 'root') {
      for (let i = 0; i < 18; i++) {
        const t = i / 18,
          a = i * turn;
        leaf(
          vec(0, 0.025 + t * 0.05, 0),
          a,
          w * (1 - t * 0.55),
          form === 'bulb' ? w * 0.09 : w * 0.3,
          h * (0.2 + t * 0.65),
          form === 'bulb' ? 'blade' : form === 'root' ? 'serrated' : 'ruffle',
          green,
        );
      }
      if (form === 'bulb') fruit(vec(0, 0.055, 0), w * 0.4, produce, 0.85);
    } else if (form === 'grain') {
      for (let i = 0; i < 5; i++) {
        const a = i * turn,
          x = Math.cos(a) * w * 0.45,
          z = Math.sin(a) * w * 0.45;
        stem(
          [vec(x, 0, z), vec(x * 0.8, h * 0.6, z), vec(x * 1.2, h, z)],
          0.009,
          green,
        );
        leaf(vec(x, h * 0.3, z), a, w, 0.025, h * 0.25, 'blade', green);
        for (let j = 0; j < 5; j++)
          fruit(vec(x * 1.2, h + j * 0.025, z), 0.025, produce, 1.5);
      }
    } else if (form === 'flower') {
      stem([vec(0, 0, 0), vec(0.04, h * 0.55, 0), vec(0, h, 0)], 0.025, green);
      for (let i = 0; i < 6; i++)
        leaf(
          vec(0, h * (0.16 + i * 0.1), 0),
          i * turn,
          w * 0.65,
          w * 0.18,
          h * 0.1,
          'ruffle',
          green,
        );
      for (let i = 0; i < 18; i++)
        leaf(
          vec(0, h, 0),
          (i * Math.PI) / 9,
          w * 0.55,
          w * 0.1,
          0,
          'smooth',
          produce,
        );
      fruit(vec(0, h + 0.025, 0), w * 0.22, '#74562d', 0.5);
    } else if (form === 'cactus') {
      stem(
        [vec(0, 0, 0), vec(0, h * 0.4, 0), vec(0.02, h * 0.75, 0)],
        w * 0.13,
        green,
      );
      for (let i = 0; i < 5; i++) {
        const a = i * turn,
          p = vec(
            Math.cos(a) * w * 0.5,
            h * (0.35 + i * 0.09),
            Math.sin(a) * w * 0.5,
          );
        stem([vec(0, p.y - 0.2, 0), p], w * 0.08, green);
        fruit(p, w * 0.19, green, 2);
        fruit(vec(p.x, p.y + w * 0.34, p.z), w * 0.07, produce);
      }
    } else if (form === 'palm') {
      stem(
        [vec(0, 0, 0), vec(0.08, h * 0.5, 0), vec(0, h * 0.8, 0)],
        w * 0.13,
        '#89724f',
      );
      for (let i = 0; i < 12; i++) {
        const a = i * turn;
        for (let j = 1; j <= 6; j++) {
          const t = j / 6,
            p = vec(
              Math.cos(a) * w * t,
              h * 0.8 + w * 0.3 * Math.sin(t * Math.PI),
              Math.sin(a) * w * t,
            );
          for (const s of [-1, 1])
            leaf(
              p,
              a + s * 0.85,
              w * 0.34,
              w * 0.045,
              -w * 0.12,
              'blade',
              green,
            );
        }
      }
    } else {
      const tree = form === 'tree',
        base = tree ? h * 0.4 : 0;
      if (tree)
        stem(
          [vec(0, 0, 0), vec(-w * 0.08, base * 0.5, 0), vec(0, base, 0)],
          w * 0.1,
          '#79654d',
        );
      const count = lod === 2 ? 5 : 9;
      for (let i = 0; i < count; i++) {
        const a = i * turn,
          y = base + (h - base) * (0.25 + (0.65 * i) / count);
        const p = vec(Math.cos(a) * w * 0.65, y, Math.sin(a) * w * 0.65);
        stem(
          [vec(0, base, 0), vec(p.x * 0.5, y * 0.85, p.z * 0.5), p],
          tree ? w * 0.035 : 0.012,
          tree ? '#79654d' : green,
        );
        for (let j = 0; j < 4; j++) {
          const t = (j + 1) / 4,
            b = vec(p.x * t, base + (y - base) * t, p.z * t);
          for (const s of [-1, 1])
            leaf(
              b,
              a + s * 0.95,
              w * 0.38,
              w * 0.13,
              h * 0.06,
              form === 'vine' ? 'ruffle' : 'smooth',
              green,
            );
        }
        if (shape !== 'none' && i % 2 === 0) {
          const n = shape === 'cluster' ? 4 : 1;
          for (let j = 0; j < n; j++) {
            const q = vec(
              p.x + Math.cos(j * 2.1) * w * 0.1,
              p.y - j * w * 0.08,
              p.z + Math.sin(j * 2.1) * w * 0.1,
            );
            stem([p, q.clone().add(vec(0, 0.03, 0))], 0.006, green);
            fruit(
              q,
              w * (shape === 'pod' ? 0.045 : shape === 'long' ? 0.075 : 0.11),
              produce,
              shape === 'pod' ? 3 : shape === 'long' ? 2 : 1,
            );
          }
        }
      }
    }
  } else if (kind === 'tomato') {
    stem([vec(0, 0, 0), vec(0.035, 0.55, 0), vec(-0.04, 1.15, 0.02)], 0.025);
    const branches = lod === 2 ? 5 : 8;
    for (let i = 0; i < branches; i++) {
      const a = i * turn + random() * 0.2,
        y = 0.22 + i * 0.105,
        end = vec(Math.cos(a) * 0.38, y + 0.18, Math.sin(a) * 0.38);
      stem(
        [
          vec(0, y, 0),
          vec(Math.cos(a) * 0.18, y + 0.15, Math.sin(a) * 0.18),
          end,
        ],
        0.012,
      );
      for (let k = 0; k < 3; k++)
        for (const side of [-1, 1]) {
          const t = (k + 1) / 4,
            b = vec(end.x * t, y + 0.18 * t, end.z * t);
          leaf(
            b,
            a + side * 0.9,
            0.17 + random() * 0.05,
            0.055,
            0.025,
            'serrated',
          );
        }
      leaf(end, a, 0.2, 0.06, 0.02, 'serrated');
      if (i % 2 === 0) {
        const cluster = vec(end.x * 0.8, y - 0.04, end.z * 0.8);
        stem([end, cluster], 0.008);
        for (let k = 0; k < 3; k++) {
          const p = vec(
            cluster.x + Math.cos(k * 2.1) * 0.075,
            cluster.y - 0.04 * k,
            cluster.z + Math.sin(k * 2.1) * 0.075,
          );
          fruit(p, 0.068, '#d94a32');
          leaf(vec(p.x, p.y + 0.065, p.z), k * 2, 0.055, 0.017, 0.005);
        }
      }
    }
  } else if (kind === 'corn') {
    stem([vec(0, 0, 0), vec(0.025, 1.1, 0), vec(0.06, 2.1, 0)], 0.034);
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI + random() * 0.25;
      leaf(
        vec(0.02, i * 0.19 + 0.22, 0),
        a,
        0.62 + random() * 0.22,
        0.06,
        0.16 - i * 0.012,
        'blade',
        '#568d3e',
      );
    }
    for (const side of [-1, 1]) {
      const p = vec(side * 0.12, 1.08 + side * 0.12, 0);
      stem([vec(0, p.y - 0.15, 0), p], 0.015);
      fruit(p, 0.068, '#82a548', 2.8);
      leaf(p, side > 0 ? 0 : Math.PI, 0.17, 0.052, 0.25, 'blade');
    }
    for (let i = 0; i < 6; i++) {
      const a = i * turn;
      stem(
        [
          vec(0.06, 2.02, 0),
          vec(0.06 + Math.cos(a) * 0.17, 2.25, Math.sin(a) * 0.17),
        ],
        0.008,
        '#c7aa62',
      );
    }
  } else if (kind === 'lettuce') {
    for (let i = 0; i < 22; i++) {
      const t = i / 22;
      leaf(
        vec(0, 0.035 + t * 0.16, 0),
        i * turn,
        0.42 * (1 - t * 0.65),
        0.15 * (1 - t * 0.35),
        0.06 + t * 0.23,
        'ruffle',
        i % 3 === 0 ? '#84b354' : '#629c43',
      );
    }
  } else if (kind === 'wheat' || kind === 'barley' || kind === 'rice') {
    for (let i = 0; i < 5; i++) {
      const a = i * turn,
        x = Math.cos(a) * 0.12,
        z = Math.sin(a) * 0.12,
        h = 0.78 + random() * 0.19;
      stem(
        [vec(x, 0, z), vec(x * 0.8, h * 0.6, z), vec(x * 1.3, h, z)],
        0.009,
        '#b5a15b',
      );
      leaf(vec(x, h * 0.35, z), a, 0.24, 0.024, 0.18, 'blade');
      for (let k = 0; k < 5; k++)
        for (const s of [-1, 1]) {
          const p = vec(x * 1.3 + s * 0.022, h + k * 0.033, z);
          fruit(p, 0.024, '#d6b66b', 1.65);
          if (lod === 0)
            stem([p, vec(p.x + s * 0.025, p.y + 0.07, p.z)], 0.002, '#c3a45b');
        }
    }
  } else if (
    kind === 'olive' ||
    kind === 'apple' ||
    kind === 'orange' ||
    kind === 'lemon'
  ) {
    const olive = kind === 'olive';
    stem(
      [vec(0, 0, 0), vec(-0.1, 0.65, 0.06), vec(0.07, 1.35, 0)],
      0.15,
      '#79654d',
    );
    for (let i = 0; i < 7; i++) {
      const a = i * turn,
        end = vec(
          Math.cos(a) * 0.95,
          1.8 + random() * 0.65,
          Math.sin(a) * 0.95,
        );
      stem(
        [vec(0.02, 1.05, 0), vec(end.x * 0.45, 1.65, end.z * 0.45), end],
        0.048,
        '#79654d',
      );
      for (let j = 0; j < 4; j++) {
        const b = a + (j - 1.5) * 0.8,
          tip = vec(
            end.x + Math.cos(b) * 0.38,
            end.y + 0.22 + random() * 0.22,
            end.z + Math.sin(b) * 0.38,
          );
        stem([end, tip], 0.012, '#82734f');
        for (let k = 0; k < 4; k++)
          for (const side of [-1, 1]) {
            const t = (k + 1) / 4;
            leaf(
              vec(
                end.x + (tip.x - end.x) * t,
                end.y + (tip.y - end.y) * t,
                end.z + (tip.z - end.z) * t,
              ),
              b + side * 1.05,
              olive ? 0.17 : 0.21,
              olive ? 0.026 : 0.075,
              0.045,
              'smooth',
              olive ? '#788e70' : '#508744',
            );
          }
        if (j % 2 === 0)
          fruit(
            vec(tip.x, tip.y - 0.12, tip.z),
            olive ? 0.045 : 0.13,
            olive
              ? '#788044'
              : kind === 'apple'
                ? '#bd4138'
                : kind === 'lemon'
                  ? '#ead75a'
                  : '#e39336',
            olive ? 1.4 : 1,
          );
      }
    }
  } else if (kind === 'onion') {
    fruit(vec(0, 0.07, 0), 0.095, '#cfb385', 0.8);
    for (let i = 0; i < 9; i++) {
      const a = i * turn;
      leaf(
        vec(Math.cos(a) * 0.025, 0.11, Math.sin(a) * 0.025),
        a,
        0.12 + random() * 0.2,
        0.018,
        0.38 + random() * 0.25,
        'blade',
        '#61964d',
      );
    }
  } else {
    // Broadleaf fallback retains a leafy silhouette without claiming a different species.
    for (let i = 0; i < 8; i++) {
      const a = i * turn,
        y = 0.12 + i * 0.07;
      const p = vec(Math.cos(a) * 0.18, y + 0.13, Math.sin(a) * 0.18);
      stem([vec(0, 0, 0), vec(0, y, 0), p], 0.012);
      leaf(p, a, 0.24, 0.095, 0.07, kind === 'cabbage' ? 'ruffle' : 'smooth');
    }
  }
  const geometry = new THREE.BufferGeometry();
  for (const attribute of ['position', 'normal', 'color']) {
    const buffers = parts.map((part) => part.getAttribute(attribute).array);
    const combined = new Float32Array(
      buffers.reduce((sum, buffer) => sum + buffer.length, 0),
    );
    let offset = 0;
    for (const buffer of buffers) {
      combined.set(buffer, offset);
      offset += buffer.length;
    }
    geometry.setAttribute(attribute, new THREE.BufferAttribute(combined, 3));
  }
  parts.forEach((p) => p.dispose());
  const model = {
    geometry,
    generator:
      profile?.id ??
      ([
        'tomato',
        'corn',
        'lettuce',
        'wheat',
        'barley',
        'rice',
        'olive',
        'onion',
        'apple',
        'orange',
        'lemon',
      ].includes(kind)
        ? kind
        : 'broadleaf-fallback'),
    lod,
  };
  cache.set(key, model);
  return model;
}
