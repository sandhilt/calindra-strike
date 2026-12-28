import { type ReloadCursor, type ReloadTiming, reloadCursor } from '@calindra-strike/shared';

export type PistolHand = 0 | 1;

export function firingPistol(shotNumber: number): PistolHand {
  return shotNumber % 2 === 0 ? 0 : 1;
}

export function pistolPlacement(hand: PistolHand, leftOffset: readonly [number, number, number]) {
  return { offset: hand === 0 ? [0, 0, 0] : leftOffset, mirrorX: hand === 0 ? 1 : -1 };
}

/**
 * The Corvos reload one gun after the other. Each gun's exchange (its out and in phases) takes half of the out and in time, so
 * the first gun is loaded while the second waits at rest, and the second follows. The bolt phase is shared: both slides close
 * together. Outside its own exchange a gun shows its rest pose, or the seated magazine once its exchange is done. Look only, so
 * the reload time and its cues stay as the table has them.
 */
export function pairCursor(timing: ReloadTiming, elapsed: number, lane: PistolHand): ReloadCursor | null {
  if (timing.kind !== 'magazine') return null;
  const exchange = (timing.outTicks + timing.inTicks) / 2;
  const boltAt = 2 * exchange;
  if (elapsed >= boltAt) return reloadCursor(timing, elapsed, 0);
  const local = elapsed - lane * exchange;
  if (local < 0) return null;
  if (local >= exchange) return { phase: 'in', t: 1, shell: 0 };
  const outLen = exchange * timing.outTicks / (timing.outTicks + timing.inTicks);
  return local < outLen
    ? { phase: 'out', t: local / outLen, shell: 0 }
    : { phase: 'in', t: (local - outLen) / (exchange - outLen), shell: 0 };
}
