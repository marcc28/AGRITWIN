import { useIsFocused } from 'expo-router';

/** False on a tab that stays mounted in the background, so only one 3D view exists. */
export function useSceneActive(): boolean {
  return useIsFocused();
}
