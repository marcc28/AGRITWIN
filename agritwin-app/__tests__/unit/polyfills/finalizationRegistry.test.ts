import { installFinalizationRegistry } from '@/polyfills/finalizationRegistry';

// three 0.187 needs FinalizationRegistry, which Hermes (Android) does not have.

describe('installFinalizationRegistry', () => {
  it('adds a registry that does nothing where the engine has none', () => {
    const scope: { FinalizationRegistry?: unknown } = {};

    installFinalizationRegistry(scope);

    const Registry = scope.FinalizationRegistry as new (
      cleanup: (value: unknown) => void,
    ) => {
      register: (target: object, value: unknown) => void;
      unregister: (token: object) => boolean;
    };
    const cleanup = jest.fn();
    const registry = new Registry(cleanup);
    registry.register({}, 'geometry-1');
    expect(registry.unregister({})).toBe(false);
    expect(cleanup).not.toHaveBeenCalled();
  });

  it('keeps the engine registry when there is one', () => {
    const own = class {};
    const scope: { FinalizationRegistry?: unknown } = {
      FinalizationRegistry: own,
    };

    installFinalizationRegistry(scope);

    expect(scope.FinalizationRegistry).toBe(own);
  });
});
