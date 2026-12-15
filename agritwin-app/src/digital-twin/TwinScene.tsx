import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

import { botanicalModel } from '@/field-visualization/botanical';
import {
  plantPositions as botanicalPositions,
  visualPlantScale,
  type CropKind as BotanicalKind,
} from '@/field-visualization/geometry';

import { growthVisual, type GrowthVisual, type ZoneGrowth } from './growth';
import type { SceneWeather, TwinDayView } from './twinForecast';
import {
  LOOK_COLORS,
  mixColor,
  moistureColor,
  wetness,
  swayOf,
  wiltOf,
} from './twinLook';
import { TwinWeather, skyExtent } from './TwinWeather';
import {
  plantPositions,
  plantScale,
  pointInRing,
  type CropKind,
  type LocalPoint,
  type PlantForm,
  type TwinField,
  type TwinZone,
} from './twinGeometry';
import { ringShape } from './twinShape';

type FruitShape = 'ball' | 'cone' | 'disc';

type Species = {
  form: PlantForm;
  leaf: string;
  /** Metres of an adult plant, before the garden scale. */
  height: number;
  radius: number;
  fruit?: { color: string; shape: FruitShape; size: number; y: number };
  woody?: boolean;
};

const SPECIES: Record<CropKind, Species> = {
  tomato: {
    form: 'bush',
    leaf: '#397c3b',
    height: 1.15,
    radius: 0.22,
    fruit: { color: '#db4735', shape: 'ball', size: 0.1, y: 0.62 },
  },
  pepper: {
    form: 'bush',
    leaf: '#417f3f',
    height: 0.75,
    radius: 0.24,
    fruit: { color: '#d8492f', shape: 'cone', size: 0.08, y: 0.5 },
  },
  eggplant: {
    form: 'bush',
    leaf: '#4a8a45',
    height: 0.85,
    radius: 0.26,
    fruit: { color: '#5a2f6e', shape: 'cone', size: 0.1, y: 0.45 },
  },
  corn: {
    form: 'tall',
    leaf: '#4a8a3e',
    height: 2,
    radius: 0.18,
    fruit: { color: '#e8c65a', shape: 'cone', size: 0.09, y: 0.6 },
  },
  sunflower: {
    form: 'tall',
    leaf: '#437d39',
    height: 1.7,
    radius: 0.2,
    fruit: { color: '#f0c53a', shape: 'disc', size: 0.22, y: 1 },
  },
  wheat: {
    form: 'grain',
    leaf: '#c4b062',
    height: 1,
    radius: 0.08,
    fruit: { color: '#dfbb68', shape: 'cone', size: 0.05, y: 0.95 },
  },
  barley: {
    form: 'grain',
    leaf: '#b9a463',
    height: 0.95,
    radius: 0.08,
    fruit: { color: '#d8be75', shape: 'cone', size: 0.05, y: 0.95 },
  },
  rice: {
    form: 'grain',
    leaf: '#8aa95c',
    height: 0.9,
    radius: 0.08,
    fruit: { color: '#d3be7a', shape: 'cone', size: 0.05, y: 0.95 },
  },
  lettuce: { form: 'leafy', leaf: '#6cae55', height: 0.3, radius: 0.26 },
  cabbage: { form: 'leafy', leaf: '#7aaf63', height: 0.35, radius: 0.3 },
  broccoli: {
    form: 'leafy',
    leaf: '#3f7d46',
    height: 0.6,
    radius: 0.26,
    fruit: { color: '#3c6b40', shape: 'ball', size: 0.16, y: 0.75 },
  },
  cauliflower: {
    form: 'leafy',
    leaf: '#6f9f63',
    height: 0.55,
    radius: 0.26,
    fruit: { color: '#ece5cb', shape: 'ball', size: 0.16, y: 0.75 },
  },
  carrot: {
    form: 'root',
    leaf: '#58a04c',
    height: 0.45,
    radius: 0.12,
    fruit: { color: '#e07b31', shape: 'cone', size: 0.07, y: 0.05 },
  },
  onion: {
    form: 'root',
    leaf: '#74a957',
    height: 0.5,
    radius: 0.09,
    fruit: { color: '#d8bb86', shape: 'ball', size: 0.11, y: 0.06 },
  },
  potato: {
    form: 'bush',
    leaf: '#4d8b46',
    height: 0.6,
    radius: 0.24,
    fruit: { color: '#b99a6b', shape: 'ball', size: 0.1, y: 0.05 },
  },
  pumpkin: {
    form: 'vine',
    leaf: '#4f8a45',
    height: 0.35,
    radius: 0.3,
    fruit: { color: '#e48a35', shape: 'ball', size: 0.26, y: 0.4 },
  },
  cucumber: {
    form: 'vine',
    leaf: '#4c8d44',
    height: 0.5,
    radius: 0.26,
    fruit: { color: '#3f7f45', shape: 'cone', size: 0.1, y: 0.4 },
  },
  strawberry: {
    form: 'vine',
    leaf: '#378544',
    height: 0.25,
    radius: 0.18,
    fruit: { color: '#cf3a44', shape: 'ball', size: 0.06, y: 0.5 },
  },
  grape: {
    form: 'bush',
    leaf: '#5a8a43',
    height: 1.6,
    radius: 0.32,
    woody: true,
    fruit: { color: '#604b85', shape: 'ball', size: 0.12, y: 0.5 },
  },
  soy: {
    form: 'bush',
    leaf: '#4f8c4a',
    height: 0.7,
    radius: 0.22,
    fruit: { color: '#8bb05a', shape: 'ball', size: 0.06, y: 0.55 },
  },
  apple: {
    form: 'tree',
    leaf: '#4a8645',
    height: 3,
    radius: 0.8,
    woody: true,
    fruit: { color: '#c2433a', shape: 'ball', size: 0.14, y: 0.68 },
  },
  orange: {
    form: 'tree',
    leaf: '#3f7a3d',
    height: 3,
    radius: 0.75,
    woody: true,
    fruit: { color: '#e6952f', shape: 'ball', size: 0.14, y: 0.68 },
  },
  lemon: {
    form: 'tree',
    leaf: '#4f8441',
    height: 2.8,
    radius: 0.7,
    woody: true,
    fruit: { color: '#ecd658', shape: 'ball', size: 0.13, y: 0.68 },
  },
  generic: { form: 'bush', leaf: '#6f8f6a', height: 0.7, radius: 0.22 },
};

export const SCENE_COLORS = {
  sky: '#dbe7ec',
  soilSide: '#6a4a2f',
  soilTop: '#a3845c',
  tilled: '#94704a',
  grass: '#a7c07f',
  excluded: '#c2bcae',
  outline: '#5b7656',
  selected: '#f2cf5b',
  mound: '#6e4f33',
  unripe: '#86a84c',
  trunk: '#7b5a3e',
  stem: '#5b7a3c',
  noData: '#c9c9c4',
};

/** Radians a fully wilted plant leans. The plant itself stays the generated one. */
const WILT_LEAN = 0.6;
const FENCE_POSTS = { high: 160, low: 70 };

/** Where the label of a zone is on the canvas, in pixels. */
export type ZoneLabel = { id: string; x: number; y: number; visible: boolean };

export { swayOf } from './twinLook';

function ringLine(points: LocalPoint[], y: number) {
  return [...points, points[0]].map((p) => new THREE.Vector3(p.x, y, p.z));
}

function Outline({
  points,
  color,
  y,
}: {
  points: LocalPoint[];
  color: string;
  y: number;
}) {
  const line = useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints(
      ringLine(points, y),
    );
    return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color }));
  }, [points, y, color]);
  useEffect(
    () => () => {
      line.geometry.dispose();
      line.material.dispose();
    },
    [line],
  );
  return <primitive object={line} />;
}

/** Centre of a zone, where its label goes. */
export function zoneAnchor(zone: Pick<TwinZone, 'ring'>): LocalPoint {
  const count = Math.max(1, zone.ring.length);
  return {
    x: zone.ring.reduce((sum, point) => sum + point.x, 0) / count,
    z: zone.ring.reduce((sum, point) => sum + point.z, 0) / count,
  };
}

function Plants({
  field,
  zone,
  visual,
  wilt,
  budget,
  animate,
  windSpeed,
  quality,
  onSelect,
}: {
  field: TwinField;
  zone: TwinZone;
  visual: GrowthVisual;
  /** 0-1: water stress leans the generated plant. */
  wilt: number;
  budget: number;
  animate: boolean;
  windSpeed: number;
  quality: 'low' | 'high';
  onSelect: () => void;
}) {
  const kind = (zone.cropKind ?? 'generic') as BotanicalKind;
  const lod = quality === 'high' ? 1 : 2;
  const grown = visualPlantScale(field) * Math.max(0.08, visual.size);
  const model = useMemo(
    () => botanicalModel(kind, lod, 0, zone.profile),
    [kind, lod, zone.profile],
  );
  const positions = useMemo(
    () =>
      botanicalPositions(
        field.id,
        {
          id: zone.id,
          name: zone.name,
          ring: zone.ring,
          cropName: zone.cropName,
          cropKind: kind,
          profile: zone.profile,
          status: 'planted',
        },
        field.excluded,
        budget,
      ),
    [field, zone, kind, budget],
  );
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const sway = swayOf(windSpeed);

  const place = (time: number) => {
    positions.forEach((point, index) => {
      const swing = animate ? Math.sin(time * 1.4 + index * 0.3) * sway : 0;
      dummy.position.set(point.x, 0, point.z);
      dummy.rotation.set(wilt * WILT_LEAN, index * 2.39996, swing);
      dummy.scale.setScalar(grown * (0.9 + (index % 7) * 0.03));
      dummy.updateMatrix();
      ref.current?.setMatrixAt(index, dummy.matrix);
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    }
  };

  useEffect(() => {
    place(0);
    // place reads the latest positions, scale and wilt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positions, grown, wilt, dummy]);

  useFrame(({ clock }) => {
    if (!animate || !positions.length) return;
    place(clock.elapsedTime);
  });

  if (!positions.length) return null;
  return (
    <instancedMesh
      ref={ref}
      name="plant-botanical"
      args={[model.geometry, undefined, positions.length]}
      castShadow={quality === 'high'}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <meshStandardMaterial
        vertexColors
        side={THREE.DoubleSide}
        roughness={0.78}
      />
    </instancedMesh>
  );
}

/** Water standing on a soaked zone. */
function Puddles({
  field,
  zone,
  size,
}: {
  field: TwinField;
  zone: TwinZone;
  size: number;
}) {
  const spots = useMemo(
    () =>
      plantPositions(field.id + 7, zone, field.excluded, 42, size * 2.5)
        .filter((_, index) => index % 7 === 3)
        .slice(0, 6),
    [field, zone, size],
  );
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    spots.forEach((spot, index) => {
      dummy.position.set(spot.x, 0.045, spot.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(size * (0.8 + (index % 3) * 0.35), size * 0.7, 1);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(index, dummy.matrix);
    });
    if (mesh.current) {
      mesh.current.instanceMatrix.needsUpdate = true;
      mesh.current.computeBoundingSphere();
    }
  }, [spots, size, dummy]);
  if (!spots.length) return null;
  return (
    <instancedMesh
      ref={mesh}
      name="puddles"
      args={[undefined, undefined, spots.length]}
    >
      <circleGeometry args={[1, 20]} />
      <meshStandardMaterial
        color={LOOK_COLORS.puddle}
        roughness={0.08}
        metalness={0.3}
        transparent
        opacity={0.8}
      />
    </instancedMesh>
  );
}

/** Posts along a ring, about `spacing` apart, with a corner post at each vertex. */
export function fencePosts(ring: LocalPoint[], spacing: number) {
  const posts: LocalPoint[] = [];
  ring.forEach((from, index) => {
    const to = ring[(index + 1) % ring.length];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.max(1, Math.round(length / spacing));
    for (let step = 0; step < steps; step++)
      posts.push({
        x: from.x + ((to.x - from.x) * step) / steps,
        z: from.z + ((to.z - from.z) * step) / steps,
      });
  });
  return posts;
}

/** Meadow to the horizon and a wooden fence along the garden boundary. */
function Surroundings({
  field,
  extent,
  snowCover,
  dry,
  quality,
}: {
  field: TwinField;
  extent: number;
  snowCover: number;
  dry: boolean;
  quality: 'low' | 'high';
}) {
  const scale = plantScale(field);
  const height = scale * 1.1;
  const posts = useMemo(() => {
    const perimeter = field.boundary.reduce((sum, point, index) => {
      const next = field.boundary[(index + 1) % field.boundary.length];
      return sum + Math.hypot(next.x - point.x, next.z - point.z);
    }, 0);
    return fencePosts(
      field.boundary,
      Math.max(scale * 2.5, perimeter / FENCE_POSTS[quality]),
    );
  }, [field, scale, quality]);
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    posts.forEach((post, index) => {
      dummy.position.set(post.x, height / 2, post.z);
      dummy.scale.set(scale * 0.12, height, scale * 0.12);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(index, dummy.matrix);
    });
    if (mesh.current) {
      mesh.current.instanceMatrix.needsUpdate = true;
      mesh.current.computeBoundingSphere();
    }
  }, [posts, height, scale, dummy]);

  const meadow = mixColor(
    dry ? LOOK_COLORS.meadowDry : LOOK_COLORS.meadow,
    LOOK_COLORS.snow,
    snowCover * 0.9,
  );
  const wood = mixColor(LOOK_COLORS.fence, LOOK_COLORS.snow, snowCover * 0.3);
  return (
    <group>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.03, 0]}
        receiveShadow
      >
        <circleGeometry args={[extent * 8, 64]} />
        <meshStandardMaterial color={meadow} roughness={1} />
      </mesh>
      {posts.length > 0 && (
        <instancedMesh
          ref={mesh}
          name="fence-posts"
          args={[undefined, undefined, posts.length]}
          castShadow={quality === 'high'}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial color={wood} roughness={0.9} />
        </instancedMesh>
      )}
      <Outline points={field.boundary} color={wood} y={height * 0.85} />
      <Outline points={field.boundary} color={wood} y={height * 0.45} />
    </group>
  );
}

/** Reports where each zone label goes on the canvas when the view changes. */
function LabelProjector({
  anchors,
  onLabels,
}: {
  anchors: { id: string; x: number; y: number; z: number }[];
  onLabels: (labels: ZoneLabel[]) => void;
}) {
  const last = useRef('');
  const vector = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const labels = anchors.map(({ id, x, y, z }) => {
      vector.set(x, y, z).project(camera);
      return {
        id,
        x: Math.round(((vector.x + 1) / 2) * size.width),
        y: Math.round(((1 - vector.y) / 2) * size.height),
        visible:
          vector.z < 1 && Math.abs(vector.x) <= 1 && Math.abs(vector.y) <= 1,
      };
    });
    const key = JSON.stringify(labels);
    if (key === last.current) return;
    last.current = key;
    onLabels(labels);
  });
  return null;
}

export type TwinSceneProps = {
  field: TwinField;
  growth: Record<string, ZoneGrowth | null>;
  selectedZoneId: string | null;
  onSelectZone: (zone: TwinZone) => void;
  animate: boolean;
  quality: 'low' | 'high';
  /** Weather and soil of the day on the timeline; null without a forecast. */
  day: TwinDayView | null;
  onLabels?: (labels: ZoneLabel[]) => void;
};

function isWetSky(scene: SceneWeather | null) {
  return (
    !!scene &&
    (scene.sky === 'rain' || scene.sky === 'storm') &&
    scene.precipitationMm >= 4
  );
}

/** A small board standing where the device was placed. */
function DeviceMarkers({ field }: { field: TwinField }) {
  const devices = field.devices ?? [];
  if (!devices.length) return null;
  const size = Math.min(
    4,
    Math.max(0.7, Math.max(field.width, field.depth) * 0.025),
  );
  return (
    <>
      {devices.map((device) => (
        <group key={device.id} position={[device.x, 0, device.z]}>
          <mesh position={[0, size * 0.22, 0]} name="device-marker" castShadow>
            <boxGeometry args={[size * 0.7, size * 0.28, size]} />
            <meshStandardMaterial color="#24312b" />
          </mesh>
          <mesh position={[0, size * 0.7, 0]}>
            <cylinderGeometry
              args={[size * 0.04, size * 0.04, size * 0.7, 6]}
            />
            <meshStandardMaterial color="#d5dde0" />
          </mesh>
        </group>
      ))}
    </>
  );
}

export function TwinScene({
  field,
  growth,
  selectedZoneId,
  onSelectZone,
  animate,
  quality,
  day,
  onLabels,
}: TwinSceneProps) {
  const extent = skyExtent(field);
  const thickness = Math.min(3, Math.max(0.4, extent * 0.03));
  const slab = useMemo(() => {
    const geometry = new THREE.ExtrudeGeometry(ringShape(field.boundary), {
      depth: thickness,
      bevelEnabled: false,
    });
    geometry.rotateX(Math.PI / 2);
    return geometry;
  }, [field, thickness]);
  useEffect(() => () => slab.dispose(), [slab]);

  const zoneShapes = useMemo(
    () =>
      field.zones.map((zone) =>
        ringShape(
          zone.ring,
          field.excluded.filter((hole) =>
            hole.every((point) => pointInRing(point, zone.ring)),
          ),
        ),
      ),
    [field],
  );
  const holeShapes = useMemo(
    () => field.excluded.map((hole) => ringShape(hole)),
    [field],
  );

  const scene = day?.scene ?? null;
  const snowCover = scene?.snowCover ?? 0;
  const soaking = isWetSky(scene);
  const shadows = quality === 'high';
  const scale = plantScale(field);
  const plantedCount = Math.max(
    1,
    field.zones.filter((zone) => zone.status !== 'empty').length,
  );
  const plantBudget = Math.min(
    600,
    Math.max(80, Math.floor((quality === 'high' ? 2200 : 800) / plantedCount)),
  );
  const moistures = field.zones
    .map((zone) => day?.soil[zone.id]?.moisture)
    .filter((value): value is number => typeof value === 'number');
  const dryMeadow =
    moistures.length > 0 &&
    moistures.reduce((sum, value) => sum + value, 0) / moistures.length < 25;

  const anchors = useMemo(
    () =>
      field.zones.map((zone) => {
        const state = growth[zone.id] ?? null;
        const species = SPECIES[zone.cropKind ?? 'generic'];
        const shown = zone.status !== 'empty' && state?.kind !== 'planned';
        const top = shown
          ? species.height * scale * growthVisual(state).size
          : 0;
        const centre = zoneAnchor(zone);
        return { id: zone.id, x: centre.x, y: top + scale * 0.6, z: centre.z };
      }),
    [field, growth, scale],
  );

  return (
    <>
      <TwinWeather
        field={field}
        scene={scene}
        animate={animate}
        quality={quality}
        fallbackSky={SCENE_COLORS.sky}
      />
      <Surroundings
        field={field}
        extent={extent}
        snowCover={snowCover}
        dry={dryMeadow}
        quality={quality}
      />
      <mesh geometry={slab} receiveShadow={shadows}>
        <meshStandardMaterial
          attach="material-0"
          color={mixColor(
            SCENE_COLORS.soilTop,
            LOOK_COLORS.snow,
            snowCover * 0.85,
          )}
        />
        <meshStandardMaterial
          attach="material-1"
          color={SCENE_COLORS.soilSide}
        />
      </mesh>
      <Outline points={field.boundary} color={SCENE_COLORS.outline} y={0.03} />
      {field.zones.map((zone, index) => {
        const selected = zone.id === selectedZoneId;
        const state = growth[zone.id] ?? null;
        const hasPlants = zone.status !== 'empty' && state?.kind !== 'planned';
        const soil = day?.soil[zone.id];
        const moisture = soil?.moisture ?? null;
        const planted = zone.status !== 'empty';
        // One map: the plants stay, and the soil itself shows how wet it is.
        const tint =
          moisture === null
            ? planted
              ? SCENE_COLORS.tilled
              : SCENE_COLORS.grass
            : moistureColor(moisture);
        const color = mixColor(
          tint,
          LOOK_COLORS.snow,
          snowCover * (moisture === null ? 0.85 : 0.4),
        );
        const wetLook = soaking ? 1 : moisture === null ? 0 : wetness(moisture);
        return (
          <group key={zone.id}>
            <mesh
              position={[0, 0.02 + index * 0.001, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              receiveShadow={shadows}
              onClick={(event) => {
                event.stopPropagation();
                onSelectZone(zone);
              }}
            >
              <shapeGeometry args={[zoneShapes[index]]} />
              <meshStandardMaterial
                color={color}
                roughness={0.95 - 0.45 * wetLook}
                emissive={selected ? SCENE_COLORS.selected : '#000000'}
                emissiveIntensity={selected ? 0.3 : 0}
                side={THREE.DoubleSide}
              />
            </mesh>
            <Outline
              points={zone.ring}
              color={selected ? SCENE_COLORS.selected : SCENE_COLORS.outline}
              y={0.05}
            />
            {(soaking || (moisture !== null && moisture >= 64)) &&
              snowCover < 0.3 && (
                <Puddles field={field} zone={zone} size={scale * 0.9} />
              )}
            {hasPlants && (
              <Plants
                field={field}
                zone={zone}
                visual={growthVisual(state)}
                wilt={wiltOf(soil?.stress ?? null)}
                budget={plantBudget}
                animate={animate}
                windSpeed={scene?.windSpeed ?? 2}
                quality={quality}
                onSelect={() => onSelectZone(zone)}
              />
            )}
          </group>
        );
      })}
      {holeShapes.map((shape, index) => (
        <mesh
          key={`hole-${index}`}
          position={[0, 0.04, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <shapeGeometry args={[shape]} />
          <meshStandardMaterial
            color={SCENE_COLORS.excluded}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      <DeviceMarkers field={field} />
      {onLabels && <LabelProjector anchors={anchors} onLabels={onLabels} />}
    </>
  );
}
