import { botanicalModel } from '@/field-visualization/botanical';
import { plantProfiles } from '@/field-visualization/botanicalProfiles';
import { createSoilTexture } from '@/field-visualization/soil';
import type { CropKind } from '@/field-visualization/geometry';

jest.mock('three', () =>
  require('../../../node_modules/three/build/three.core.js'),
);

test('generates finite colored geometry for each botanical form', () => {
  const forms = [...new Set(plantProfiles.map((p) => p.form))];
  for (const form of forms) {
    const profile = plantProfiles.find((p) => p.form === form)!;
    const model = botanicalModel('generic', 2, 1, profile);
    const position = model.geometry.getAttribute('position');
    expect(position.count).toBeGreaterThan(0);
    expect(model.geometry.getAttribute('color').count).toBe(position.count);
    expect(model.geometry.getAttribute('normal').count).toBe(position.count);
    expect(Array.from(position.array).every(Number.isFinite)).toBe(true);
    expect(botanicalModel('generic', 2, 1, profile)).toBe(model);
  }
});

test('generates detailed species and a fallback at different levels of detail', () => {
  const kinds: CropKind[] = [
    'tomato',
    'corn',
    'lettuce',
    'wheat',
    'barley',
    'rice',
    'olive',
    'apple',
    'orange',
    'lemon',
    'onion',
    'cabbage',
    'generic',
  ];
  for (const kind of kinds) {
    const model = botanicalModel(kind, 2, 7);
    expect(model.geometry.getAttribute('position').count).toBeGreaterThan(0);
    expect(model.generator).toBe(
      kind === 'cabbage' || kind === 'generic' ? 'broadleaf-fallback' : kind,
    );
  }
  expect(
    botanicalModel('wheat', 0, 3).geometry.getAttribute('position').count,
  ).toBeGreaterThan(
    botanicalModel('wheat', 2, 3).geometry.getAttribute('position').count,
  );
});

test('creates a repeatable soil texture', () => {
  const texture = createSoilTexture();
  const other = createSoilTexture();
  expect(texture.image.width).toBe(128);
  expect(texture.image.data).toEqual(other.image.data);
  texture.dispose();
  other.dispose();
});
