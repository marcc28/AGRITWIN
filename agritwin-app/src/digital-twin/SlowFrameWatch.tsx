import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

const MIN_FPS = 24;
const SAMPLE_SECONDS = 4;

/** Calls onSlow once when the animation stays under MIN_FPS. */
export default function SlowFrameWatch({
  active,
  onSlow,
}: {
  active: boolean;
  onSlow: () => void;
}) {
  const sample = useRef({ start: 0, frames: 0, reported: false });
  useFrame(({ clock }) => {
    const current = sample.current;
    if (!active || current.reported) return;
    const now = clock.elapsedTime;
    if (!current.start) current.start = now;
    current.frames++;
    const elapsed = now - current.start;
    if (elapsed < SAMPLE_SECONDS) return;
    if (current.frames / elapsed < MIN_FPS) {
      current.reported = true;
      onSlow();
    } else {
      current.start = now;
      current.frames = 0;
    }
  });
  return null;
}
