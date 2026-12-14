import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

/** Reduces scene complexity if sustained frame rate is too low. */
export default function FrameMonitor({
  onSlow,
  active,
}: {
  onSlow: () => void;
  active: boolean;
}) {
  const sample = useRef({ start: 0, frames: 0, reported: false });
  useFrame(({ clock }) => {
    if (!active || sample.current.reported) return;
    const now = clock.elapsedTime;
    if (!sample.current.start) sample.current.start = now;
    sample.current.frames++;
    const elapsed = now - sample.current.start;
    if (elapsed < 4) return;
    if (sample.current.frames / elapsed < 25) {
      sample.current.reported = true;
      onSlow();
    } else {
      sample.current.start = now;
      sample.current.frames = 0;
    }
  });
  return null;
}
