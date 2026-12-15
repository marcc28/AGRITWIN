import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

import {
  plantPositions,
  pointInRing,
  visualPlantScale,
  type CropKind,
  type FieldSceneData,
  type LocalPoint,
  type VisualZone,
} from './geometry';
import { makeShape } from './shape';
import { botanicalModel } from './botanical';
import { createSoilTexture } from './soil';

type Species = {
  leaf: string;
  fruit: string;
  height: number;
  radius: number;
  form: 'tree' | 'grain' | 'head' | 'vine' | 'root' | 'upright';
  fruitSize?: number;
  fruitY?: number;
  fruitOffset?: number;
  noFruit?: boolean;
};

const SPECIES: Record<CropKind, Species> = {
  olive: {
    leaf: '#718363',
    fruit: '#788044',
    height: 3,
    radius: 0.7,
    form: 'tree',
  },
  tomato: {
    leaf: '#397c3b',
    fruit: '#db4735',
    height: 1.15,
    radius: 0.18,
    form: 'upright',
  },
  corn: {
    leaf: '#438640',
    fruit: '#e5c25c',
    height: 2.1,
    radius: 0.2,
    form: 'grain',
    fruitY: 1.15,
  },
  wheat: {
    leaf: '#bdaa61',
    fruit: '#deb663',
    height: 1.1,
    radius: 0.1,
    form: 'grain',
    fruitY: 1.05,
    fruitOffset: 0,
  },
  strawberry: {
    leaf: '#348342',
    fruit: '#ca3b43',
    height: 0.5,
    radius: 0.17,
    form: 'vine',
    fruitY: 0.25,
  },
  sunflower: {
    leaf: '#407e3b',
    fruit: '#edc640',
    height: 1.6,
    radius: 0.26,
    form: 'head',
    fruitY: 1.6,
    fruitOffset: 0,
    fruitSize: 0.3,
  },
  lettuce: {
    leaf: '#68a851',
    fruit: '#90bd71',
    height: 0.45,
    radius: 0.26,
    form: 'head',
    noFruit: true,
  },
  potato: {
    leaf: '#488645',
    fruit: '#bd9a6d',
    height: 0.65,
    radius: 0.22,
    form: 'root',
    fruitY: 0.07,
    fruitSize: 0.18,
  },
  pumpkin: {
    leaf: '#4d8945',
    fruit: '#e28b38',
    height: 0.35,
    radius: 0.23,
    form: 'vine',
    fruitY: 0.18,
    fruitSize: 0.38,
  },
  carrot: {
    leaf: '#529849',
    fruit: '#dd7933',
    height: 0.55,
    radius: 0.12,
    form: 'root',
    fruitY: 0.1,
    fruitSize: 0.12,
  },
  onion: {
    leaf: '#69a251',
    fruit: '#d5b883',
    height: 0.55,
    radius: 0.1,
    form: 'root',
    fruitY: 0.09,
    fruitSize: 0.17,
  },
  eggplant: {
    leaf: '#4b9148',
    fruit: '#58306c',
    height: 0.9,
    radius: 0.2,
    form: 'upright',
    fruitY: 0.58,
    fruitSize: 0.2,
  },
  cucumber: {
    leaf: '#4b8d44',
    fruit: '#42834a',
    height: 0.65,
    radius: 0.2,
    form: 'vine',
    fruitY: 0.29,
    fruitSize: 0.2,
  },
  rice: {
    leaf: '#87a65a',
    fruit: '#d1bc78',
    height: 1.0,
    radius: 0.11,
    form: 'grain',
    fruitY: 0.98,
    fruitOffset: 0,
  },
  barley: {
    leaf: '#b7a05f',
    fruit: '#d6bb73',
    height: 1.0,
    radius: 0.11,
    form: 'grain',
    fruitY: 0.98,
    fruitOffset: 0,
  },
  soy: {
    leaf: '#4c8b49',
    fruit: '#83aa55',
    height: 0.75,
    radius: 0.17,
    form: 'upright',
    fruitY: 0.48,
  },
  apple: {
    leaf: '#478343',
    fruit: '#bd4138',
    height: 3.0,
    radius: 0.7,
    form: 'tree',
    fruitY: 2.15,
    fruitSize: 0.17,
  },
  orange: {
    leaf: '#3e793d',
    fruit: '#e39336',
    height: 3.0,
    radius: 0.68,
    form: 'tree',
    fruitY: 2.2,
    fruitSize: 0.17,
  },
  lemon: {
    leaf: '#4d8240',
    fruit: '#ead75a',
    height: 2.8,
    radius: 0.6,
    form: 'tree',
    fruitY: 2.05,
    fruitSize: 0.17,
  },
  grape: {
    leaf: '#598443',
    fruit: '#604b85',
    height: 1.7,
    radius: 0.35,
    form: 'vine',
    fruitY: 1.1,
    fruitSize: 0.17,
  },
  broccoli: {
    leaf: '#438249',
    fruit: '#477849',
    height: 0.75,
    radius: 0.22,
    form: 'head',
    fruitY: 0.72,
    fruitOffset: 0,
    fruitSize: 0.28,
  },
  cauliflower: {
    leaf: '#679c60',
    fruit: '#e8e1c7',
    height: 0.65,
    radius: 0.24,
    form: 'head',
    fruitY: 0.6,
    fruitOffset: 0,
    fruitSize: 0.27,
  },
  cabbage: {
    leaf: '#70a95b',
    fruit: '#90bd71',
    height: 0.45,
    radius: 0.3,
    form: 'head',
    noFruit: true,
  },
  pepper: {
    leaf: '#438644',
    fruit: '#d94537',
    height: 0.8,
    radius: 0.18,
    form: 'upright',
    fruitY: 0.49,
    fruitSize: 0.18,
  },
  generic: {
    leaf: '#70877a',
    fruit: '#afbbb2',
    height: 0.8,
    radius: 0.14,
    form: 'upright',
    noFruit: true,
  },
};

function ringLine(points: LocalPoint[], y: number) {
  return [...points, points[0]].map((p) => new THREE.Vector3(p.x, y, p.z));
}

function Outline({
  points,
  color,
  y,
  opacity = 1,
}: {
  points: LocalPoint[];
  color: string;
  y: number;
  opacity?: number;
}) {
  const geometry = useMemo(
    () => new THREE.BufferGeometry().setFromPoints(ringLine(points, y)),
    [points, y],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  const line = useMemo(
    () =>
      new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({ color, transparent: true, opacity }),
      ),
    [geometry, color, opacity],
  );
  useEffect(
    () => () => {
      line.material.dispose();
    },
    [line],
  );
  return <primitive object={line} />;
}

function Plants({
  zone,
  field,
  onSelectPlant,
  wind,
  budget,
  quality,
}: {
  zone: VisualZone;
  field: FieldSceneData;
  onSelectPlant: (zone: VisualZone, index: number) => void;
  wind: boolean;
  budget: number;
  quality: 'low' | 'high';
}) {
  const positions = useMemo(
    () => plantPositions(field.id, zone, field.excluded, budget),
    [field, zone, budget],
  );
  const kind = zone.cropKind ?? 'generic';
  const lod = quality === 'high' ? 1 : 2;
  const scale = visualPlantScale(field);
  const model = useMemo(
    () => botanicalModel(kind, lod, 0, zone.profile),
    [kind, lod, zone.profile],
  );
  useEffect(() => {
    if (__DEV__) {
      console.debug('[botanical]', {
        zone: zone.id,
        species: kind,
        generator: model.generator,
        lod,
        vertices: model.geometry.getAttribute('position').count,
      });
    }
  }, [zone.id, kind, model, lod]);
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    positions.forEach((point, index) => {
      dummy.position.set(point.x, 0, point.z);
      dummy.rotation.set(0, index * 2.39996, 0);
      dummy.scale.setScalar(scale * (0.9 + (index % 7) * 0.03));
      dummy.updateMatrix();
      ref.current?.setMatrixAt(index, dummy.matrix);
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    }
  }, [positions, dummy, scale]);
  useFrame(({ clock }) => {
    if (!wind || !ref.current) return;
    positions.forEach((point, index) => {
      dummy.position.set(point.x, 0, point.z);
      dummy.rotation.set(
        0,
        index * 2.39996,
        Math.sin(clock.elapsedTime * 1.4 + index * 0.3) * 0.018,
      );
      dummy.scale.setScalar(scale * (0.9 + (index % 7) * 0.03));
      dummy.updateMatrix();
      ref.current?.setMatrixAt(index, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  });
  if (!positions.length) return null;
  return (
    <instancedMesh
      ref={ref}
      args={[model.geometry, undefined, positions.length]}
      onClick={(event) => {
        event.stopPropagation();
        onSelectPlant(zone, event.instanceId ?? 0);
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

export function FieldScene({
  field,
  selectedZoneId,
  onSelectZone,
  onSelectPlant,
  wind,
  quality,
}: {
  field: FieldSceneData;
  selectedZoneId: string | null;
  onSelectZone: (zone: VisualZone) => void;
  onSelectPlant: (zone: VisualZone, index: number) => void;
  wind: boolean;
  quality: 'low' | 'high';
}) {
  const surface = useMemo(() => {
    const shape = makeShape(field.boundary, field.excluded);
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(Math.PI / 2);
    return geometry;
  }, [field]);
  const soil = useMemo(createSoilTexture, []);
  useEffect(() => () => soil.dispose(), [soil]);
  useEffect(() => () => surface.dispose(), [surface]);
  const plantedCount = Math.max(
    1,
    field.zones.filter((zone) => zone.status === 'planted').length,
  );
  const proceduralBudget = Math.min(
    600,
    Math.max(80, Math.floor((quality === 'high' ? 2200 : 800) / plantedCount)),
  );
  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[30, 60, 25]} intensity={1.2} />
      <mesh geometry={surface} receiveShadow>
        <meshStandardMaterial
          map={soil}
          roughness={1}
          side={THREE.DoubleSide}
        />
      </mesh>
      <Outline points={field.boundary} color="#386446" y={0.04} />
      {field.excluded.map((ring, index) => (
        <Outline key={`hole-${index}`} points={ring} color="#bb5f52" y={0.05} />
      ))}
      {field.zones.map((zone, index) => {
        const zoneHoles = field.excluded.filter((hole) =>
          hole.every((point) => pointInRing(point, zone.ring)),
        );
        const shape = makeShape(zone.ring, zoneHoles);
        const selected = zone.id === selectedZoneId;
        const procedural = (
          <Plants
            quality={quality}
            zone={zone}
            field={field}
            onSelectPlant={onSelectPlant}
            wind={wind && quality === 'high'}
            budget={proceduralBudget}
          />
        );
        return (
          <group key={zone.id}>
            <mesh
              position={[0, 0.06 + index * 0.001, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              onClick={(event) => {
                event.stopPropagation();
                onSelectZone(zone);
              }}
            >
              <shapeGeometry args={[shape]} />
              <meshStandardMaterial
                color={
                  selected
                    ? '#e5cf7a'
                    : zone.status === 'planted'
                      ? '#86a974'
                      : '#aaa992'
                }
                transparent
                opacity={0.22}
                side={THREE.DoubleSide}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-1}
                polygonOffsetUnits={-1}
              />
            </mesh>
            <Outline
              points={zone.ring}
              color={selected ? '#f5d365' : '#547654'}
              y={0.07}
            />
            {zone.status === 'planted' ? procedural : null}
          </group>
        );
      })}
    </>
  );
}
