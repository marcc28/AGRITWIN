import type { CropKind } from './geometry';

/** Bundled CC0 assets. These require no network request and use Expo's asset cache. */
export const modelAssets: Partial<Record<CropKind, number | string>> = {
  tomato: require('../../assets/models/agritwin-tomato-plant.glb'),
  corn: require('../../assets/models/agritwin-corn-plant.glb'),
  wheat: require('../../assets/models/agritwin-wheat-stalk.glb'),
  strawberry: require('../../assets/models/agritwin-strawberry-plant.glb'),
  sunflower: require('../../assets/models/agritwin-sunflower.glb'),
};

export const modelHeights: Partial<Record<CropKind, number>> = {
  tomato: 2.2,
  corn: 2.8,
  wheat: 1.8,
  strawberry: 0.9,
  sunflower: 2.5,
};
