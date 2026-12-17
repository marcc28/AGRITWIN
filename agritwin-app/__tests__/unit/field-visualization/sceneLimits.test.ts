import { Platform } from 'react-native';

import { nearestPlantIndex } from '@/field-visualization/geometry';
import {
  plantBudget,
  startingQuality,
} from '@/field-visualization/sceneLimits';

describe('scene limits', () => {
  const previous = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: previous,
    });
  });

  it('picks the plant closest to the touch', () => {
    const positions = [
      { x: 0, z: 0 },
      { x: 4, z: 1 },
      { x: 9, z: 9 },
    ];
    expect(nearestPlantIndex(positions, 3.2, 1.1)).toBe(1);
    expect(nearestPlantIndex([], 0, 0)).toBe(0);
  });

  it('starts Android lighter and keeps the full detail on other platforms', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    expect(startingQuality()).toBe('low');
    expect(plantBudget('low', 1)).toBe(240);
    expect(plantBudget('high', 1)).toBe(600);

    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    expect(startingQuality()).toBe('high');
    expect(plantBudget('low', 1)).toBe(600);
  });
});
