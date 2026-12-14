import { Canvas, useThree } from '@react-three/fiber/native';
import { useEffect } from 'react';

import { FieldScene } from './FieldScene';
import FrameMonitor from './FrameMonitor';
import type { FieldCanvasProps } from './FieldCanvas.web';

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
