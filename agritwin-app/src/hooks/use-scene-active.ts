import { useEffect, useId, useSyncExternalStore } from 'react';
import { usePathname } from 'expo-router';

/** Which screen is allowed to mount the single 3D view. */
export type ScenePlace =
  'home' | 'forecast' | 'crops' | 'recommendations' | 'field';

let owner: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function claim(id: string) {
  if (owner === id) return;
  owner = id;
  emit();
}

function release(id: string) {
  if (owner !== id) return;
  owner = null;
  emit();
}

/** Test isolation. The owner lives for the whole app session. */
export function resetSceneOwner() {
  owner = null;
  emit();
}

export function scenePlaceMatches(
  place: ScenePlace,
  pathname: string,
): boolean {
  const path = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  switch (place) {
    case 'home':
      return path.endsWith('/home');
    case 'forecast':
      return path.endsWith('/twin-forecast');
    case 'crops':
      return path.endsWith('/crops');
    case 'recommendations':
      return /\/recommendations\/[^/]+$/.test(path);
    case 'field':
      return /\/field-visualization\/[^/]+$/.test(path);
    default:
      return false;
  }
}

/**
 * True only for the screen currently on top.
 * A tab that stays mounted does not keep its own 3D view.
 */
export function useSceneActive(place: ScenePlace): boolean {
  const pathname = usePathname() ?? '';
  const id = useId();
  const eligible = scenePlaceMatches(place, pathname);
  const current = useSyncExternalStore(
    subscribe,
    () => owner,
    () => owner,
  );

  useEffect(() => {
    if (!eligible) {
      release(id);
      return;
    }
    claim(id);
    return () => release(id);
  }, [eligible, id]);

  return eligible && current === id;
}
