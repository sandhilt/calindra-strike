/**
 * The second gun's exchange runs this far behind the first, at the 60 Hz simulation rate: 300 ms, so the two magazines seat one
 * after the other. The largest lag that keeps the second seat before the rack starts is a quarter of the Corvos' in phase (120 ticks).
 */
export const DUAL_RELOAD_LAG_TICKS = 18;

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
