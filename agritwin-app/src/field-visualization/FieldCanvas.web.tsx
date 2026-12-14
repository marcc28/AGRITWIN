import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls';
import { useEffect } from 'react';
import * as THREE from 'three';

import { FieldScene } from './FieldScene';
import FrameMonitor from './FrameMonitor';
import type { FieldSceneData, VisualZone } from './geometry';

export type FieldCanvasProps = {
  field: FieldSceneData;
  angle: number;
  zoom: number;
  selectedZoneId: string | null;
  onSelectZone: (zone: VisualZone) => void;
  onSelectPlant: (zone: VisualZone, index: number) => void;
  wind: boolean;
  quality: 'low' | 'high';
  onSlow: () => void;
};

function CameraRig({
  field,
  angle,
  zoom,
}: Pick<FieldCanvasProps, 'field' | 'angle' | 'zoom'>) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    const extent = Math.max(field.width, field.depth, 12);
    const radius = (extent * 1.05) / zoom;
    camera.position.set(
      Math.sin(angle) * radius,
      radius * 0.85,
      Math.cos(angle) * radius,
    );
    camera.lookAt(0, 0, 0);
    camera.near = Math.max(0.5, extent / 150);
    camera.far = Math.max(200, extent * 12);
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, field, angle, zoom, invalidate]);
  return null;
}

export default function FieldCanvas(props: FieldCanvasProps) {
  return (
    <Canvas
      frameloop={props.wind && props.quality === 'high' ? 'always' : 'demand'}
      dpr={[1, 1.5]}
      camera={{ position: [10, 15, 10], fov: 45, near: 0.1, far: 100000 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      style={{ flex: 1 }}
    >
      <color attach="background" args={['#e3e7d8']} />
      <CameraRig field={props.field} angle={props.angle} zoom={props.zoom} />
      <OrbitControls
        target={new THREE.Vector3(0, 0, 0)}
        enablePan={false}
        minPolarAngle={0.2}
        maxPolarAngle={Math.PI / 2.2}
      />
      <FrameMonitor
        active={props.quality === 'high' && props.wind}
        onSlow={props.onSlow}
      />
      <FieldScene {...props} />
    </Canvas>
  );
}
