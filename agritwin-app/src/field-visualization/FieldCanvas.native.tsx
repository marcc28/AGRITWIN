import { Canvas, useThree } from '@react-three/fiber/native';
import { useEffect } from 'react';
import type { PerspectiveCamera } from 'three';

import { FieldScene } from './FieldScene';
import FrameMonitor from './FrameMonitor';
import { positionFieldCamera } from './camera';
import type { FieldCanvasProps } from './FieldCanvas.web';

function CameraRig({
  field,
  angle,
  zoom,
}: Pick<FieldCanvasProps, 'field' | 'angle' | 'zoom'>) {
  const { camera, invalidate } = useThree();
  useEffect(() => {
    positionFieldCamera(camera as PerspectiveCamera, field, angle, zoom);
    invalidate();
  }, [camera, field, angle, zoom, invalidate]);
  return null;
}

export default function FieldCanvas(props: FieldCanvasProps) {
  return (
    <Canvas
      frameloop={props.wind && props.quality === 'high' ? 'always' : 'demand'}
      camera={{ position: [10, 15, 10], fov: 45, near: 0.1, far: 100000 }}
      gl={{ antialias: props.quality === 'high' }}
      style={{ flex: 1 }}
    >
      <color attach="background" args={['#e3e7d8']} />
      <CameraRig field={props.field} angle={props.angle} zoom={props.zoom} />
      <FrameMonitor
        active={props.quality === 'high' && props.wind}
        onSlow={props.onSlow}
      />
      <FieldScene {...props} />
    </Canvas>
  );
}
