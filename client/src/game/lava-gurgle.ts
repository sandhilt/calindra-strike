/**
 * The bubbles of the gurgle under a draining grate, with no WebAudio import: a pop every so often, dense while the lava first
 * pours and thinning out as the fall ends. `random` is injected so the schedule is testable.
 */
import { DRAIN_FALL_MS } from './render/lava-drain-look.ts';

/** How long the gurgle lasts: the lava's fall through the grate (seconds). */
export const GURGLE_SECONDS = DRAIN_FALL_MS / 1000;
/** Most bubbles one gurgle may hold, so a slow random run cannot make an endless schedule (tuning value). */
const GURGLE_MAX_BUBBLES = 80;
/** Gap before the first bubble and its starting size, in seconds (tuning values). */
const FIRST_GAP_SECONDS = 0.1;
/** Each gap grows by this factor, so the bubbles thin out (tuning value). */
const GAP_GROWTH = 1.05;

export interface Bubble {
  /** Start, in seconds from the gurgle's start. */
  readonly at: number;
  /** Pitch the pop starts at, in Hz; it rises by an octave-ish as it bursts. */
  readonly hz: number;
  /** Length of the pop, in seconds. */
  readonly seconds: number;
}

export function gurgleBubbles(random: () => number, seconds = GURGLE_SECONDS): Bubble[] {
  const bubbles: Bubble[] = [];
  let at = FIRST_GAP_SECONDS;
  let gap = FIRST_GAP_SECONDS;
  while (at < seconds && bubbles.length < GURGLE_MAX_BUBBLES) {
    bubbles.push({ at, hz: 180 + 160 * random(), seconds: 0.07 + 0.05 * random() });
    at += gap * (0.6 + 0.8 * random());
    gap *= GAP_GROWTH;
  }
  return bubbles;
}
