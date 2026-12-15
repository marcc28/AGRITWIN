import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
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
import ModelPlants from './ModelPlants';
import { modelAssets } from './modelAssets';

class CropModelBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn(
      '3D crop model unavailable; using procedural plants:',
      error.message,
    );
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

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
}: {
  zone: VisualZone;
  field: FieldSceneData;
  onSelectPlant: (zone: VisualZone, index: number) => void;
  wind: boolean;
  budget: number;
}) {
  const positions = useMemo(
    () =>
      plantPositions(
        field.id,
        zone,
        field.excluded,
        SPECIES[zone.cropKind ?? 'generic'].form === 'tree'
          ? Math.max(12, Math.floor(budget / 3))
          : budget,
      ),
    [field, zone, budget],
  );
  const kind = zone.cropKind ?? 'generic';
  const species = SPECIES[kind];
  const scale = visualPlantScale(field);
  const foliageY =
    species.form === 'tree'
      ? species.height * 0.75
      : species.form === 'vine'
        ? species.height * 0.65
        : species.height * 0.8;
  const fruitY = species.fruitY ?? species.height * 0.85;
  const fruitOffset = species.fruitOffset ?? species.radius * 0.7;
  const stems = useRef<THREE.InstancedMesh>(null);
  const foliage = useRef<THREE.InstancedMesh>(null);
  const fruit = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    positions.forEach((point, index) => {
      dummy.position.set(point.x, (species.height * scale) / 2, point.z);
      dummy.scale.set(scale, species.height * scale, scale);
      dummy.updateMatrix();
      stems.current?.setMatrixAt(index, dummy.matrix);
      dummy.position.set(point.x, foliageY * scale, point.z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      foliage.current?.setMatrixAt(index, dummy.matrix);
      dummy.position.set(
        point.x + fruitOffset * scale,
        fruitY * scale,
        point.z,
      );
      dummy.updateMatrix();
      fruit.current?.setMatrixAt(index, dummy.matrix);
    });
    for (const mesh of [stems.current, foliage.current, fruit.current]) {
      if (mesh) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }
  }, [positions, species, dummy, foliageY, fruitY, fruitOffset, scale]);
  useFrame(({ clock }) => {
    if (!wind || !foliage.current) return;
    positions.forEach((point, index) => {
      const sway =
        Math.sin(clock.elapsedTime * 1.5 + index * 0.31) *
        Math.min(0.09, species.height * 0.06);
      dummy.position.set(point.x + sway * scale, foliageY * scale, point.z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      foliage.current?.setMatrixAt(index, dummy.matrix);
      if (fruit.current) {
        dummy.position.set(
          point.x + (sway + fruitOffset) * scale,
          fruitY * scale,
          point.z,
        );
        dummy.updateMatrix();
        fruit.current.setMatrixAt(index, dummy.matrix);
      }
    });
    foliage.current.instanceMatrix.needsUpdate = true;
    if (fruit.current) fruit.current.instanceMatrix.needsUpdate = true;
  });
  if (!positions.length) return null;
  const pick = (event: {
    stopPropagation: () => void;
    instanceId?: number;
  }) => {
    event.stopPropagation();
    onSelectPlant(zone, event.instanceId ?? 0);
  };
  return (
    <group>
      <instancedMesh
        ref={stems}
        args={[undefined, undefined, positions.length]}
        onClick={pick}
      >
        <cylinderGeometry
          args={[
            species.form === 'tree' ? 0.12 : 0.035,
            species.form === 'tree' ? 0.16 : 0.045,
            1,
            5,
          ]}
        />
        <meshStandardMaterial
          color={species.form === 'tree' ? '#805c40' : '#59793d'}
        />
      </instancedMesh>
      <instancedMesh
        ref={foliage}
        args={[undefined, undefined, positions.length]}
        onClick={pick}
      >
        {species.form === 'grain' || kind === 'carrot' || kind === 'onion' ? (
          <coneGeometry args={[species.radius, species.height * 0.5, 5]} />
        ) : (
          <sphereGeometry args={[species.radius * 1.8, 6, 4]} />
        )}
        <meshStandardMaterial color={species.leaf} />
      </instancedMesh>
      {!species.noFruit && (
        <instancedMesh
          ref={fruit}
          args={[undefined, undefined, positions.length]}
          onClick={pick}
        >
          {kind === 'carrot' || kind === 'pepper' || kind === 'cucumber' ? (
            <coneGeometry
              args={[
                species.fruitSize ?? species.radius * 0.55,
                (species.fruitSize ?? species.radius * 0.55) * 2.2,
                6,
              ]}
            />
          ) : (
            <sphereGeometry
              args={[species.fruitSize ?? species.radius * 0.55, 6, 4]}
            />
          )}
          <meshStandardMaterial color={species.fruit} />
        </instancedMesh>
      )}
    </group>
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
  useEffect(() => () => surface.dispose(), [surface]);
  const plantedCount = Math.max(
    1,
    field.zones.filter((zone) => zone.status === 'planted').length,
  );
  const proceduralBudget = Math.min(
    600,
    Math.max(80, Math.floor((quality === 'high' ? 2200 : 800) / plantedCount)),
  );
  const modelBudget = Math.min(
    250,
    Math.max(15, Math.floor(500 / plantedCount)),
  );
  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[30, 60, 25]} intensity={1.2} />
      <mesh geometry={surface} receiveShadow>
        <meshStandardMaterial color="#a18a62" side={THREE.DoubleSide} />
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
                opacity={0.88}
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
            {zone.status === 'planted' &&
              (quality === 'high' && modelAssets[zone.cropKind ?? 'generic'] ? (
                <CropModelBoundary fallback={procedural}>
                  <Suspense fallback={procedural}>
                    <ModelPlants
                      zone={zone}
                      field={field}
                      onSelectPlant={onSelectPlant}
                      wind={wind}
                      budget={modelBudget}
                    />
                  </Suspense>
                </CropModelBoundary>
              ) : (
                procedural
              ))}
          </group>
        );
      })}
    </>
  );
}
