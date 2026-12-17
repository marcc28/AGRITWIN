import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

import {
  nearestPlantIndex,
  plantPositions,
  pointInRing,
  visualPlantScale,
  type FieldSceneData,
  type LocalPoint,
  type VisualZone,
} from './geometry';
import { plantBudget } from './sceneLimits';
import { makeShape } from './shape';
import { botanicalModel } from './botanical';
import { createSoilTexture } from './soil';
import { ignoreRaycast } from '@/utils/ignoreRaycast';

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
  wind,
  budget,
  quality,
}: {
  zone: VisualZone;
  field: FieldSceneData;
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
      raycast={ignoreRaycast}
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
  const plantedCount = field.zones.filter(
    (zone) => zone.status === 'planted',
  ).length;
  const proceduralBudget = plantBudget(quality, plantedCount);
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
                const point = event.point;
                if (!point || zone.status !== 'planted') return;
                const positions = plantPositions(
                  field.id,
                  zone,
                  field.excluded,
                  proceduralBudget,
                );
                if (!positions.length) return;
                onSelectPlant(
                  zone,
                  nearestPlantIndex(positions, point.x, point.z),
                );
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
      {(field.devices ?? []).map((device) => {
        const size = Math.min(
          4,
          Math.max(0.7, Math.max(field.width, field.depth) * 0.025),
        );
        return (
          <group key={device.id} position={[device.x, 0, device.z]}>
            <mesh position={[0, size * 0.22, 0]} name="device-marker">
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
        );
      })}
    </>
  );
}
