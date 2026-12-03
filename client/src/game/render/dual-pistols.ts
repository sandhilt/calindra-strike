/** The second exchange starts 100 ms later at the 60 Hz simulation rate. */
export const DUAL_RELOAD_LAG_TICKS = 6;

export type PistolHand = 0 | 1;

export function firingPistol(shotNumber: number): PistolHand {
  return shotNumber % 2 === 0 ? 0 : 1;
}

export function pistolPlacement(hand: PistolHand, leftOffset: readonly [number, number, number]) {
  return { offset: hand === 0 ? [0, 0, 0] : leftOffset, mirrorX: hand === 0 ? 1 : -1 };
}

/** Catch up during the final rack so the second pistol finishes within the same reload. */
export function secondPistolReloadTick(elapsed: number, rackStart: number, end: number): number {
  const remainingLag = Math.max(0, Math.min(1, (end - elapsed) / (end - rackStart)));
  return elapsed - DUAL_RELOAD_LAG_TICKS * remainingLag;
}
