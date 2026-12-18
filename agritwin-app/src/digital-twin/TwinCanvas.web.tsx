import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls';
import { useEffect } from 'react';
import type { PerspectiveCamera } from 'three';

import SlowFrameWatch from './SlowFrameWatch';
import { placeTwinCamera, twinCameraTarget } from './twinCamera';
import type { TwinField } from './twinGeometry';
import { twinFrameloop, twinPictureKey } from './twinMotion';
import { TwinScene, type TwinSceneProps } from './TwinScene';

export type TwinCanvasProps = TwinSceneProps & {
  angle: number;
  zoom: number;
  /** Let the page scroll and the back swipe through the picture. */
  allowPageGesture?: boolean;
  onSlow: () => void;
};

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

/** One frame after the still picture changes. Rain keeps its own loop. */
function RefreshPicture({ picture }: { picture: string }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  }, [picture, invalidate]);
  return null;
}

export default function TwinCanvas({
  angle,
  zoom,
  allowPageGesture = false,
  onSlow,
  ...scene
}: TwinCanvasProps) {
  const frameloop = twinFrameloop(scene.animate, scene.day?.scene);
  return (
    <Canvas
      frameloop={frameloop}
      shadows={scene.quality === 'high'}
      dpr={[1, 1.5]}
      camera={{ position: [10, 12, 10], fov: 42 }}
      gl={{ antialias: scene.quality === 'high' }}
      style={{ flex: 1, touchAction: allowPageGesture ? 'auto' : 'none' }}
    >
      <CameraRig field={scene.field} angle={angle} zoom={zoom} />
      <OrbitControls
        enablePan={false}
        enableZoom={!allowPageGesture}
        enableDamping
        dampingFactor={0.12}
        rotateSpeed={1.35}
        zoomSpeed={0.9}
        target={twinCameraTarget(scene.field, zoom)}
        minDistance={
          (Math.max(scene.field.width, scene.field.depth, 8) * 1.3) / 3.5
        }
        maxDistance={
          (Math.max(scene.field.width, scene.field.depth, 8) * 1.3) / 0.5
        }
        minPolarAngle={0.2}
        maxPolarAngle={1.35}
      />
      <SlowFrameWatch active={frameloop === 'always'} onSlow={onSlow} />
      <TwinScene {...scene} />
      <RefreshPicture picture={twinPictureKey(scene)} />
    </Canvas>
  );
}
