import supportsWeb3D from '@/field-visualization/supports3D.web';
import supportsNative3D from '@/field-visualization/supports3D.native';

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'document');
});

test('detects an available browser WebGL context', () => {
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        getContext: (kind: string) => (kind === 'webgl2' ? {} : null),
      }),
    },
  });
  expect(supportsWeb3D()).toBe(true);
});

test('falls back cleanly when WebGL context creation fails', () => {
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => {
        throw new Error('No GPU');
      },
    },
  });
  expect(supportsWeb3D()).toBe(false);
});

test('reports no WebGL during server rendering', () => {
  expect(supportsWeb3D()).toBe(false);
});

test('allows Expo GLView to perform the native GPU check', () => {
  expect(supportsNative3D()).toBe(true);
});
