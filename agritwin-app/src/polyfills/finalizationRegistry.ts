// Hermes, the JavaScript engine of React Native, has no FinalizationRegistry,
// and three 0.187 creates one in WebGLRenderer: without it the 3D views fail
// on Android. three only uses it to free memory of objects the garbage
// collector removes; the scenes already free theirs with dispose(), so a
// registry that does nothing is enough.

type Scope = { FinalizationRegistry?: unknown };

class NoopFinalizationRegistry {
  register(): void {}

  unregister(): boolean {
    return false;
  }
}

export function installFinalizationRegistry(
  scope: Scope = globalThis as unknown as Scope,
): void {
  if (typeof scope.FinalizationRegistry === 'undefined') {
    scope.FinalizationRegistry = NoopFinalizationRegistry;
  }
}

installFinalizationRegistry();
