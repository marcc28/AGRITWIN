import { Platform } from 'react-native';

/** Phones start gentler. The quality button can still raise the detail. */
export function startingQuality(): 'low' | 'high' {
  return Platform.OS === 'android' ? 'low' : 'high';
}

/** How many plants to draw. Android's low setting stays lighter. */
export function plantBudget(
  quality: 'low' | 'high',
  plantedZones: number,
): number {
  const count = Math.max(1, plantedZones);
  const cap = quality === 'low' && Platform.OS === 'android' ? 240 : 600;
  return Math.min(
    cap,
    Math.max(80, Math.floor((quality === 'high' ? 2200 : 800) / count)),
  );
}
