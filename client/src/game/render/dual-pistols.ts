import { type ReloadCueAt, type ReloadCursor, type ReloadTiming, reloadCues, reloadCursor } from '@calindra-strike/shared';

export type PistolHand = 0 | 1;

export function firingPistol(shotNumber: number): PistolHand {
  return shotNumber % 2 === 0 ? 0 : 1;
}

export function pistolPlacement(hand: PistolHand, leftOffset: readonly [number, number, number]) {
  return { offset: hand === 0 ? [0, 0, 0] : leftOffset, mirrorX: hand === 0 ? 1 : -1 };
}

/**
 * The Corvos reload one gun after the other, the left one first. Each gun takes half of the reload time for a whole exchange of its
 * own (magazine out, magazine in, slide closed), so the left gun is finished before the right one starts. Before its turn a gun
 * shows its rest pose (null), after it the end of its own bolt phase (seated and closed). Look only, so the reload time stays as the table
 * has it; `pairCues` gives the sounds that go with it.
 */
export function pairCursor(timing: ReloadTiming, elapsed: number, lane: PistolHand): ReloadCursor | null {
  if (timing.kind !== 'magazine') return null;
  const half = (timing.outTicks + timing.inTicks + timing.boltTicks) / 2;
  if (elapsed >= 2 * half) return null;
  const local = elapsed - (lane === 1 ? 0 : half);
  if (local < 0) return null;
  if (local >= half) return { phase: 'bolt', t: 1, shell: 0 };
  return reloadCursor(timing, local * 2, 0);
}

/** The sounds of a pair's reload: each gun's own magazine out, magazine in and slide, within its half of the time (see `pairCursor`). */
export function pairCues(timing: ReloadTiming): ReloadCueAt[] {
  if (timing.kind !== 'magazine') return reloadCues(timing, 0);
  const half = (timing.outTicks + timing.inTicks + timing.boltTicks) / 2;
  const single = reloadCues(timing, 0);
  return [0, half].flatMap((start) => single.map(({ tick, cue }) => ({ tick: start + tick / 2, cue })));
}

/** The gun of a pair being loaded at this share (0..1) of the reload: the left one first (see `pairCursor`). */
export function pistolLoading(progress: number): PistolHand {
  return progress < 0.5 ? 1 : 0;
}
