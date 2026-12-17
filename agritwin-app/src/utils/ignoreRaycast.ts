/** Skip GPU picking. Raycasting instanced plants can close the Android app. */
export function ignoreRaycast(): void {}

/** Spread onto a mesh. A JSX `raycast` attribute is unknown to the analyzer. */
export const unpicked = { raycast: ignoreRaycast };
