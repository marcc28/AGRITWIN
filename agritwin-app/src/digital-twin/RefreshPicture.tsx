import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

/** One frame after the still picture changes. Rain keeps its own loop. */
export default function RefreshPicture({ picture }: { picture: string }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  }, [picture, invalidate]);
  return null;
}
