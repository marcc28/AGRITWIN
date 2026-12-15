import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei/core/Gltf';
import { Asset } from 'expo-asset';
import * as THREE from 'three';

import {
  plantPositions,
  visualPlantScale,
  type FieldSceneData,
  type VisualZone,
} from './geometry';
import { modelAssets, modelHeights } from './modelAssets';

/** Instanced, locally bundled glTF plants. One geometry and material per species. */
export default function ModelPlants({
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
  const asset = modelAssets[zone.cropKind ?? 'generic'];
  if (!asset) throw new Error('No bundled crop model');
  const uri = Asset.fromModule(asset).uri;
  const gltf = useGLTF(uri, false, false);
  const source = useMemo(() => {
    gltf.scene.updateMatrixWorld(true);
    let mesh: THREE.Mesh | null = null;
    gltf.scene.traverse((object) => {
      if (!mesh && object instanceof THREE.Mesh) mesh = object;
    });
    if (!mesh) throw new Error('The crop model has no mesh');
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const height = bounds.getSize(new THREE.Vector3()).y;
    if (height <= 0) throw new Error('Invalid crop model dimensions');
    return {
      mesh: mesh as THREE.Mesh,
      scale:
        ((modelHeights[zone.cropKind ?? 'generic'] ?? 1) / height) *
        visualPlantScale(field),
    };
  }, [gltf, zone.cropKind, field]);
  const positions = useMemo(
    () => plantPositions(field.id, zone, field.excluded, budget),
    [field, zone, budget],
  );
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const matrix = useMemo(() => new THREE.Matrix4(), []);
  const updateMatrices = (time = 0) => {
    const instances = meshRef.current;
    if (!instances) return;
    positions.forEach((point, index) => {
      dummy.position.set(point.x, 0, point.z);
      dummy.rotation.set(
        0,
        0,
        wind ? Math.sin(time * 1.3 + index * 0.29) * 0.025 : 0,
      );
      dummy.scale.setScalar(source.scale);
      dummy.updateMatrix();
      matrix.multiplyMatrices(dummy.matrix, source.mesh.matrixWorld);
      instances.setMatrixAt(index, matrix);
    });
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
  };
  useEffect(() => {
    updateMatrices();
  }, [positions, source, wind]);
  useFrame(({ clock }) => {
    if (wind) updateMatrices(clock.elapsedTime);
  });
  if (!positions.length) return null;
  return (
    <instancedMesh
      ref={meshRef}
      args={[source.mesh.geometry, source.mesh.material, positions.length]}
      onClick={(event) => {
        event.stopPropagation();
        onSelectPlant(zone, event.instanceId ?? 0);
      }}
    />
  );
}
