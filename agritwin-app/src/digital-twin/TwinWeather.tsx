import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import { ignoreRaycast } from '@/utils/ignoreRaycast';

import type { SceneWeather, Sky } from './twinForecast';
import type { TwinField } from './twinGeometry';
import { LOOK_COLORS, NIGHT_LOOK, SKY_LOOK, mixColor } from './twinLook';

/** Puffs of each cloud: x, y, z and radius, in cloud units. */
const PUFFS: [number, number, number, number][] = [
  [0, 0.15, 0, 1],
  [1.05, 0, 0.2, 0.8],
  [-1.05, 0, -0.15, 0.78],
  [0.45, 0.55, -0.1, 0.72],
  [-0.5, 0.45, 0.15, 0.66],
  [1.8, -0.1, -0.1, 0.55],
  [-1.75, -0.1, 0.1, 0.5],
];
const MAX_DROPS = { high: 880, low: 300 };
const MAX_FLAKES = { high: 520, low: 200 };
const STARS = 110;
const BOLT_SEGMENTS = 12;
/** Clouds float this high (× garden size), always above the camera. */
const CLOUD_HEIGHT = 0.5;
const SKY_RADIUS = 10;
const DEG = Math.PI / 180;
const FOG_RANGE: Record<Sky, [number, number]> = {
  clear: [2.2, 8],
  clouds: [2, 7.5],
  rain: [1.4, 5.5],
  storm: [1.1, 4.5],
  snow: [1.3, 5],
  fog: [0.5, 2.6],
};

function random(seed: number) {
  let value = seed >>> 0 || 1;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

/** Garden size used for the sky, the same as the camera. */
export function skyExtent(field: Pick<TwinField, 'width' | 'depth'>) {
  return Math.max(field.width, field.depth, 8);
}

/** Height of the cloud base, shared by the clouds and what falls from them. */
type CloudBase = { current: number };

const SKY_VERTEX = `
varying vec3 vDirection;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vDirection = normalize(world.xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const SKY_FRAGMENT = `
uniform vec3 zenith;
uniform vec3 horizon;
varying vec3 vDirection;
void main() {
  float up = clamp(vDirection.y, 0.0, 1.0);
  float share = clamp(pow(up * 2.2, 0.55), 0.0, 1.0);
  gl_FragColor = vec4(mix(horizon, zenith, share), 1.0);
}`;

/** Sky gradient: deep colour straight up, light at the horizon. */
function SkyDome({
  extent,
  zenith,
  horizon,
}: {
  extent: number;
  zenith: string;
  horizon: string;
}) {
  const uniforms = useMemo(
    () => ({
      zenith: { value: rgb(zenith) },
      horizon: { value: rgb(horizon) },
    }),
    [zenith, horizon],
  );
  return (
    <mesh name="sky" renderOrder={-1}>
      <sphereGeometry args={[extent * SKY_RADIUS, 32, 16]} />
      {/* A new material per sky: three.js keeps the uniforms it compiled with. */}
      <shaderMaterial
        key={`${zenith}${horizon}`}
        uniforms={uniforms}
        vertexShader={SKY_VERTEX}
        fragmentShader={SKY_FRAGMENT}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}

/**
 * Sun, moon and stars, far away in the upper part of the view, wherever the
 * camera looks from.
 */
function Celestial({
  extent,
  sun,
  moon,
  stars,
}: {
  extent: number;
  sun: boolean;
  moon: boolean;
  stars: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const sunGroup = useRef<THREE.Group>(null);
  const moonMesh = useRef<THREE.Mesh>(null);
  const starGroup = useRef<THREE.Group>(null);
  const starMesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const distance = extent * SKY_RADIUS * 0.7;

  useEffect(() => {
    if (!stars || !starMesh.current) return;
    const next = random(7);
    for (let i = 0; i < STARS; i++) {
      const side = (next() - 0.5) * 1.6;
      dummy.position.set(side * distance, next() * distance, -distance);
      dummy.scale.setScalar(distance * (0.0018 + next() * 0.0024));
      dummy.updateMatrix();
      starMesh.current.setMatrixAt(i, dummy.matrix);
    }
    starMesh.current.instanceMatrix.needsUpdate = true;
  }, [stars, distance, dummy]);

  useFrame(({ camera }) => {
    if (!group.current) return;
    const { x, y, z } = camera.position;
    group.current.position.set(x, y, z);
    group.current.rotation.y = Math.atan2(x, z);
    const { top, halfWidth } = viewOf(camera);
    // Up in the visible sky, clear of the buttons over the corners.
    const elevation = Math.max(2.5 * DEG, top * 0.4);
    const side = Math.tan(halfWidth * 0.3) * distance;
    sunGroup.current?.position.set(
      side,
      Math.tan(elevation) * distance,
      -distance,
    );
    moonMesh.current?.position.set(
      -side * 0.8,
      Math.tan(elevation) * distance,
      -distance,
    );
    if (starGroup.current)
      starGroup.current.scale.y = Math.max(0.02, Math.tan(top));
  });

  return (
    <group ref={group}>
      {sun && (
        <group ref={sunGroup}>
          <mesh>
            <sphereGeometry args={[distance * 0.035, 24, 16]} />
            <meshBasicMaterial color={LOOK_COLORS.sun} fog={false} />
          </mesh>
          <mesh>
            <sphereGeometry args={[distance * 0.07, 24, 16]} />
            <meshBasicMaterial
              color={LOOK_COLORS.sunGlow}
              transparent
              opacity={0.4}
              depthWrite={false}
              fog={false}
            />
          </mesh>
          <mesh>
            <sphereGeometry args={[distance * 0.16, 24, 16]} />
            <meshBasicMaterial
              color={LOOK_COLORS.sunGlow}
              transparent
              opacity={0.14}
              depthWrite={false}
              fog={false}
            />
          </mesh>
        </group>
      )}
      {moon && (
        <mesh ref={moonMesh}>
          <sphereGeometry args={[distance * 0.025, 20, 14]} />
          <meshBasicMaterial color={LOOK_COLORS.moon} fog={false} />
        </mesh>
      )}
      {stars && (
        <group ref={starGroup}>
          <instancedMesh
            ref={starMesh}
            name="stars"
            args={[undefined, undefined, STARS]}
            raycast={ignoreRaycast}
          >
            <icosahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color="#ffffff" fog={false} />
          </instancedMesh>
        </group>
      )}
    </group>
  );
}

/** Angles of the camera view, to keep the sky things in its upper part. */
function viewOf(camera: THREE.Camera) {
  const perspective = camera as THREE.PerspectiveCamera;
  const { x, z } = camera.position;
  // The camera looks along its -Z axis; element 9 is minus its height part.
  const m9 = camera.matrixWorld?.elements?.[9] ?? 0.2;
  const pitch = Math.asin(Math.max(-1, Math.min(1, m9)));
  const halfHeight = ((perspective.fov ?? 50) / 2) * DEG;
  return {
    ground: Math.hypot(x, z),
    /** Elevation of the top edge of the view above the horizon. */
    top: halfHeight - pitch,
    halfWidth: Math.atan(Math.tan(halfHeight) * (perspective.aspect ?? 1)),
  };
}

/**
 * A bank of 3D clouds across the top of the view, behind the garden, drifting
 * with the wind. Rain, snow and lightning start from it.
 */
function CloudLayer({
  field,
  extent,
  count,
  color,
  windSpeed,
  animate,
  base,
  glow,
}: {
  field: TwinField;
  extent: number;
  count: number;
  color: string;
  /** Light of their own, so fair weather clouds stay white. */
  glow: number;
  windSpeed: number;
  animate: boolean;
  base: CloudBase;
}) {
  const clouds = useMemo(() => {
    const next = random(field.id * 13 + count);
    return Array.from({ length: count }, (_, index) => ({
      /** -1 to 1 across the view. */
      across: (index + next() * 0.8) / count,
      /** Distance from the camera, × garden size. */
      distance: 1.7 + next() * 1.6,
      /** Degrees under the top edge of the view. */
      drop: next() * 7 - 1,
      size: 0.13 + next() * 0.07,
      turn: next() * Math.PI,
    }));
  }, [field.id, count]);
  const group = useRef<THREE.Group>(null);
  const shade = mixColor(color, '#3f474f', 0.25);

  useFrame(({ camera, clock }) => {
    const view = viewOf(camera);
    // Rain starts above the top edge of the view over the garden centre.
    base.current = Math.max(
      extent * CLOUD_HEIGHT,
      camera.position.y +
        Math.tan(Math.max(0, view.top)) * view.ground +
        extent * 0.08,
    );
    const layer = group.current;
    if (!layer) return;
    const { x, y, z } = camera.position;
    layer.position.set(x, y, z);
    layer.rotation.y = Math.atan2(x, z);
    const drift = animate
      ? (clock.elapsedTime * 0.006 * (1 + windSpeed / 5)) % 1
      : 0;
    layer.children.forEach((cloud, index) => {
      const item = clouds[index];
      const distance = item.distance * extent;
      const width = Math.tan(view.halfWidth) * distance * 1.5;
      const across = ((item.across + drift) % 1) * 2 - 1;
      const elevation = view.top - item.drop * DEG;
      cloud.position.set(
        across * width,
        Math.tan(elevation) * distance,
        -distance,
      );
      cloud.scale.set(
        item.size * distance * 1.3,
        item.size * distance * 0.55,
        item.size * distance,
      );
    });
  });

  return (
    <group ref={group} name="clouds">
      {clouds.map((cloud, index) => (
        <group key={index} rotation={[0, cloud.turn, 0]}>
          {PUFFS.map(([x, y, z, radius], puff) => (
            <mesh key={puff} position={[x, y, z]} scale={radius}>
              <icosahedronGeometry args={[1, 1]} />
              <meshStandardMaterial
                color={puff < 3 ? shade : color}
                emissive={color}
                emissiveIntensity={glow}
                roughness={1}
                flatShading
                fog={false}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Rain or snow across the whole picture, in front of the camera. */
function Precipitation({
  field,
  extent,
  kind,
  amountMm,
  windSpeed,
  animate,
  quality,
}: {
  field: TwinField;
  extent: number;
  kind: 'rain' | 'snow';
  amountMm: number;
  windSpeed: number;
  animate: boolean;
  quality: 'low' | 'high';
}) {
  const count = kind === 'snow' ? MAX_FLAKES[quality] : MAX_DROPS[quality];
  const camera = useThree((state) => state.camera);
  const drops = useMemo(() => {
    const next = random(field.id * 31 + count);
    return Array.from({ length: count }, () => ({
      // Across and down the whole picture, not only over the garden.
      across: (next() - 0.5) * 2.15,
      y: next(),
      depth: 0.72 + next() * 0.5,
      phase: next() * Math.PI * 2,
    }));
  }, [field.id, count]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const local = useMemo(() => new THREE.Vector3(), []);
  const slant = kind === 'rain' ? Math.min(0.45, windSpeed / 25) : 0;

  const place = (time: number) => {
    const perspective = camera as THREE.PerspectiveCamera;
    const halfHeight = Math.tan(((perspective.fov || 50) / 2) * DEG);
    const halfWidth = halfHeight * (perspective.aspect || 1);
    const distance = Math.max(extent * 0.8, camera.position.length() * 0.62);
    const size = Math.max(0.06, distance / 55);
    drops.forEach((drop, index) => {
      const dist = distance * drop.depth;
      const sideways =
        kind === 'snow' ? Math.sin(time * 0.8 + drop.phase) * size * 2.5 : 0;
      local.set(
        drop.across * halfWidth * dist + sideways,
        (drop.y * 2 - 1) * halfHeight * dist,
        -dist,
      );
      local.applyQuaternion(camera.quaternion);
      dummy.position.copy(camera.position).add(local);
      dummy.quaternion.copy(camera.quaternion);
      dummy.rotateZ(slant);
      if (kind === 'snow') dummy.scale.setScalar(size);
      else dummy.scale.set(size * 0.45, size * 3.2, size * 0.45);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(index, dummy.matrix);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    place(0);
    mesh.current?.computeBoundingSphere();
    // place only reads the values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drops, camera, extent, kind, slant]);

  useFrame(({ clock }, delta) => {
    if (!animate) return;
    // Fraction of the fall per second. Rain crosses the view in about a third of a second.
    const heft = Math.min(1.35, 0.9 + amountMm / 50);
    const speed = (kind === 'snow' ? 0.28 : 3.4) * heft;
    const step = Math.min(delta, 0.2);
    for (const drop of drops) {
      drop.y -= speed * step;
      if (drop.y < 0) drop.y += 1;
    }
    place(clock.elapsedTime);
  });

  return (
    <instancedMesh
      ref={mesh}
      name={kind}
      args={[undefined, undefined, count]}
      frustumCulled={false}
      raycast={ignoreRaycast}
    >
      {kind === 'snow' ? (
        <icosahedronGeometry args={[0.55, 0]} />
      ) : (
        <boxGeometry args={[0.06, 3.2, 0.06]} />
      )}
      <meshBasicMaterial
        color={kind === 'snow' ? '#ffffff' : '#d5e2ee'}
        transparent
        opacity={kind === 'snow' ? 0.95 : 0.6}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

/** Bolts from the clouds to the ground and flashes of light in a storm. */
function Lightning({
  field,
  extent,
  animate,
  base,
}: {
  field: TwinField;
  extent: number;
  animate: boolean;
  base: CloudBase;
}) {
  const light = useRef<THREE.AmbientLight>(null);
  const bolt = useRef<THREE.InstancedMesh>(null);
  const flashAt = useRef(-10);
  const nextAt = useRef(1.5);
  const strikes = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const width = Math.max(0.08, extent * 0.005);

  const drawBolt = () => {
    const mesh = bolt.current;
    if (!mesh) return;
    const next = random(field.id * 101 + strikes.current++);
    const reach = (value: number) => (value - 0.5) * extent * 1.1;
    let from = { x: reach(next()), y: base.current, z: reach(next()) * 0.8 };
    const end = {
      x: from.x + reach(next()) * 0.3,
      z: from.z + reach(next()) * 0.3,
    };
    for (let i = 1; i <= BOLT_SEGMENTS; i++) {
      const share = i / BOLT_SEGMENTS;
      const jitter = i === BOLT_SEGMENTS ? 0 : extent * 0.035;
      const to = {
        x:
          from.x +
          (end.x - from.x) / (BOLT_SEGMENTS - i + 1) +
          (next() - 0.5) * jitter,
        y: base.current * (1 - share),
        z:
          from.z +
          (end.z - from.z) / (BOLT_SEGMENTS - i + 1) +
          (next() - 0.5) * jitter,
      };
      dummy.position.set(
        (from.x + to.x) / 2,
        (from.y + to.y) / 2,
        (from.z + to.z) / 2,
      );
      dummy.scale.set(
        width,
        width,
        Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z),
      );
      dummy.lookAt(to.x, to.y, to.z);
      dummy.updateMatrix();
      mesh.setMatrixAt(i - 1, dummy.matrix);
      from = to;
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    if (animate && time > nextAt.current) {
      flashAt.current = time;
      nextAt.current = time + 2.2 + Math.random() * 3.5;
      drawBolt();
    }
    const since = time - flashAt.current;
    const flash =
      animate &&
      ((since >= 0 && since < 0.09) || (since > 0.16 && since < 0.24));
    if (light.current) light.current.intensity = flash ? 3 : 0;
    if (bolt.current)
      bolt.current.visible = animate && since >= 0 && since < 0.24;
  });

  return (
    <>
      <ambientLight ref={light} intensity={0} color="#e8eeff" />
      <instancedMesh
        ref={bolt}
        name="lightning"
        args={[undefined, undefined, BOLT_SEGMENTS]}
        visible={false}
        raycast={ignoreRaycast}
      >
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={LOOK_COLORS.lightning} fog={false} />
      </instancedMesh>
    </>
  );
}

/**
 * Sky and light of one moment: sky gradient, sun or moon, clouds over the
 * garden with rain, snow or lightning falling from them, fog and lights.
 */
export function TwinWeather({
  field,
  scene,
  animate,
  quality,
  fallbackSky,
}: {
  field: TwinField;
  scene: SceneWeather | null;
  animate: boolean;
  quality: 'low' | 'high';
  fallbackSky: string;
}) {
  const extent = skyExtent(field);
  const base = useRef(extent * CLOUD_HEIGHT);
  const look = scene ? SKY_LOOK[scene.sky] : null;
  const night = scene?.night ?? false;
  const background = night
    ? NIGHT_LOOK.background
    : (look?.background ?? fallbackSky);
  const zenith = night
    ? NIGHT_LOOK.zenith
    : (look?.zenith ?? mixColor(fallbackSky, '#5f9bd0', 0.5));
  const light = (look?.light ?? 1) * (night ? NIGHT_LOOK.light : 1);
  const shadows = quality === 'high';
  const precipitation = look?.precipitation ?? 'none';
  const [fogNear, fogFar] = scene ? FOG_RANGE[scene.sky] : [0, 0];
  const cloudCount = look
    ? Math.round(look.clouds * (quality === 'high' ? 1 : 0.6))
    : 0;
  return (
    <>
      <color attach="background" args={[background]} />
      {scene && (
        <fog
          attach="fog"
          args={[background, extent * fogNear, extent * fogFar]}
        />
      )}
      <SkyDome extent={extent} zenith={zenith} horizon={background} />
      <ambientLight intensity={0.3 + (night ? 0.12 : 0)} />
      <hemisphereLight
        args={[night ? '#8ea2d8' : zenith, '#6f6145', 1.1 * light]}
      />
      <directionalLight
        position={[extent * 0.5, extent * 1.1, extent * 0.35]}
        intensity={(night ? 0.9 : 1.8) * light}
        color={night ? '#a9bcff' : '#fff1d6'}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-extent * 0.8}
        shadow-camera-right={extent * 0.8}
        shadow-camera-top={extent * 0.8}
        shadow-camera-bottom={-extent * 0.8}
        shadow-camera-near={0.5}
        shadow-camera-far={extent * 3.5}
      />
      {look && (
        <Celestial
          extent={extent}
          sun={look.sun && !night}
          moon={night && scene?.sky !== 'storm' && scene?.sky !== 'rain'}
          stars={night && (scene?.sky === 'clear' || scene?.sky === 'clouds')}
        />
      )}
      {cloudCount > 0 && (
        <CloudLayer
          field={field}
          extent={extent}
          count={cloudCount}
          color={night ? '#4d586b' : look!.cloudColor}
          glow={night ? 0.04 : look!.light * 0.3}
          windSpeed={scene?.windSpeed ?? 2}
          animate={animate}
          base={base}
        />
      )}
      {scene?.sky === 'storm' && (
        <Lightning
          field={field}
          extent={extent}
          animate={animate}
          base={base}
        />
      )}
      {scene && precipitation !== 'none' && (
        <Precipitation
          field={field}
          extent={extent}
          kind={precipitation}
          amountMm={scene.precipitationMm}
          windSpeed={scene.windSpeed}
          animate={animate}
          quality={quality}
        />
      )}
    </>
  );
}
