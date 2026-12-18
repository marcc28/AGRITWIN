import { useEffect, useId, useSyncExternalStore } from 'react';
import { usePathname } from 'expo-router';

/** Which screen is allowed to mount the single 3D view. */
export type ScenePlace =
  'home' | 'forecast' | 'crops' | 'recommendations' | 'field' | 'chat';

let owner: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function currentOwner() {
  return owner;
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

function scenePath(pathname: string): string {
  const query = pathname.indexOf('?');
  const bare = query === -1 ? pathname : pathname.slice(0, query);
  let end = bare.length;
  while (end > 0 && bare.charAt(end - 1) === '/') end -= 1;
  return bare.slice(0, end) || '/';
}

function hasOneChild(path: string, folder: string): boolean {
  const marker = `/${folder}/`;
  const at = path.lastIndexOf(marker);
  if (at < 0) return false;
  return !path.slice(at + marker.length).includes('/');
}

export function scenePlaceMatches(
  place: ScenePlace,
  pathname: string,
): boolean {
  const path = scenePath(pathname);
  switch (place) {
    case 'home':
      return path.endsWith('/home');
    case 'forecast':
      return path.endsWith('/twin-forecast');
    case 'chat':
      return path.endsWith('/garden-chat');
    case 'crops':
      return path.endsWith('/crops');
    case 'recommendations':
      return hasOneChild(path, 'recommendations');
    case 'field':
      return hasOneChild(path, 'field-visualization');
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
  const current = useSyncExternalStore(subscribe, currentOwner, currentOwner);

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
