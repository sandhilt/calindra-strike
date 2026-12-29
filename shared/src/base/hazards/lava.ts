import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/**
 * The eruption's clock, in ticks, as the preview runs it: it starts at 4.5 s (after the quake), warns until 10 s, rises
 * until 16 s, holds to 26 s, falls to 32 s, then is over.
 */
export const LAVA_START_TICKS = ticks(4.5);
export const LAVA_WARN_TICKS = ticks(10);
export const LAVA_RISE_TICKS = ticks(16);
export const LAVA_HOLD_TICKS = ticks(26);
export const LAVA_END_TICKS = ticks(32);
/** The reach at its height, in units, and the damage per second. The design says 40 for people (tuning); the preview had 46. */
export const LAVA_REACH_UNITS = 320;
export const LAVA_PERSON_HPS = 40;
export const LAVA_ZOMBIE_HPS = 220;
/** Preview: 200 s to the first eruption, then 170 to 300 s apart (tuning). */
export const LAVA_FIRST_TICKS = ticks(200);
export const LAVA_GAP_MIN_TICKS = ticks(170);
export const LAVA_GAP_SPREAD_TICKS = ticks(130);
/** Water above this level, during the warning and the rise, hardens the lava. */
export const LAVA_COOL_FLOOD = 0.15;
/** The lava lies in a band around the floor, and a disc around each drain, shrunk by this much. Units. */
const BAND_BELOW_UNITS = 10;
const BAND_ABOVE_UNITS = 8;
const DISC_INSET_UNITS = 6;

export interface LavaBed {
  readonly floorY: number;
  /** The floor drains the lava comes up through, world units, height ignored. */
  readonly drains: readonly { readonly x: number; readonly z: number }[];
}

export interface LavaState {
  /** Ticks until the next automatic eruption, counted while the timer runs. */
  readonly next: number;
  /** The eruption's clock, or null while calm. */
  readonly clock: number | null;
  /** The water has hardened this eruption: no damage, and it falls early. */
  readonly cooled: boolean;
}

export const RESTING_LAVA: LavaState = { next: LAVA_FIRST_TICKS, clock: null, cooled: false };

export type LavaEvent = { readonly kind: 'erupted' } | { readonly kind: 'cooled' } | { readonly kind: 'ended' };

export interface LavaInput {
  readonly active: boolean;
  /** The flood level, 0 to 1. */
  readonly flood: number;
  readonly random: () => number;
}

export interface LavaStep {
  readonly state: LavaState;
  readonly events: readonly LavaEvent[];
}

/** How far the lava stands out from the floor at an eruption clock, in units. */
export function lavaReach(clock: number | null): number {
  if (clock === null || clock < LAVA_WARN_TICKS) return 0;
  if (clock < LAVA_RISE_TICKS) return LAVA_REACH_UNITS * ((clock - LAVA_WARN_TICKS) / (LAVA_RISE_TICKS - LAVA_WARN_TICKS)) ** 1.5;
  if (clock < LAVA_HOLD_TICKS) return LAVA_REACH_UNITS;
  if (clock < LAVA_END_TICKS) return LAVA_REACH_UNITS * (1 - (clock - LAVA_HOLD_TICKS) / (LAVA_END_TICKS - LAVA_HOLD_TICKS));
  return 0;
}

/**
 * One tick. The timer runs whenever `active`, and an eruption it fires while lava runs does nothing, as in the preview.
 * Water above the cooling level during the warning and the rise jumps the clock to the hold, so the lava falls at once.
 */
export function stepLava(state: LavaState, input: LavaInput): LavaStep {
  const due = input.active && state.next <= 1;
  const next = due ? LAVA_GAP_MIN_TICKS + Math.round(input.random() * LAVA_GAP_SPREAD_TICKS)
    : input.active ? state.next - 1 : state.next;
  const events: LavaEvent[] = [];
  let clock = state.clock;
  let cooled = state.cooled;
  if (clock !== null) {
    clock += 1;
    if (!cooled && clock > LAVA_WARN_TICKS && clock < LAVA_HOLD_TICKS && input.flood > LAVA_COOL_FLOOD) {
      cooled = true;
      clock = LAVA_HOLD_TICKS;
      events.push({ kind: 'cooled' });
    }
    if (clock > LAVA_END_TICKS) {
      clock = null;
      cooled = false;
      events.push({ kind: 'ended' });
    }
  } else if (due) {
    clock = LAVA_START_TICKS;
    events.push({ kind: 'erupted' });
  }
  return { state: { next, clock, cooled }, events };
}

export interface LavaHarm {
  readonly kind: 'lava';
  readonly hps: number;
}

/** Who stands in the lava: zombies burn when awake; people when on foot and not on a steel platform or lift. */
export interface LavaBody {
  readonly zombie: boolean;
  readonly onFoot: boolean;
  readonly sheltered: boolean;
}

/** Lava damage per second for a body at `at`, or null. */
export function lavaDamage(state: LavaState, bed: LavaBed, at: Vec3, body: LavaBody): LavaHarm | null {
  const reach = lavaReach(state.clock);
  if (reach <= 0 || state.cooled) return null;
  const inBand = at.y > bed.floorY - BAND_BELOW_UNITS && at.y < bed.floorY + BAND_ABOVE_UNITS;
  const inDisc = bed.drains.some((drain) => Math.hypot(at.x - drain.x, at.z - drain.z) < reach - DISC_INSET_UNITS);
  if (!inBand || !inDisc) return null;
  if (body.zombie) return { kind: 'lava', hps: LAVA_ZOMBIE_HPS };
  return body.onFoot && !body.sheltered ? { kind: 'lava', hps: LAVA_PERSON_HPS } : null;
}
