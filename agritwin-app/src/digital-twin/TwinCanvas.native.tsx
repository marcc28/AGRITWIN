import { Canvas, useThree } from '@react-three/fiber/native';
import { useEffect } from 'react';
import type { PerspectiveCamera } from 'three';

import SlowFrameWatch from './SlowFrameWatch';
import { placeTwinCamera } from './twinCamera';
import type { TwinField } from './twinGeometry';
import { TwinScene } from './TwinScene';
import type { TwinCanvasProps } from './TwinCanvas.web';

function CameraRig({
  field,
  angle,
  zoom,
}: {
  field: TwinField;
  angle: number;
  zoom: number;
}) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    placeTwinCamera(camera as PerspectiveCamera, field, angle, zoom);
    invalidate();
  }, [camera, field, angle, zoom, invalidate]);
  return null;
}

export default function TwinCanvas({
  angle,
  zoom,
  onSlow,
  allowPageGesture: _allowPageGesture,
  ...scene
}: TwinCanvasProps) {
  return (
    <Canvas
      frameloop={scene.animate ? 'always' : 'demand'}
      shadows={scene.quality === 'high'}
      camera={{ position: [10, 12, 10], fov: 42 }}
      gl={{ antialias: scene.quality === 'high' }}
      style={{ flex: 1 }}
    >
      <CameraRig field={scene.field} angle={angle} zoom={zoom} />
      <SlowFrameWatch active={scene.animate} onSlow={onSlow} />
      <TwinScene {...scene} />
    </Canvas>
  );
}
