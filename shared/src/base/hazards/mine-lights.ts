import { TICK_RATE } from '../../constants.ts';
import { hashSeed, type Vec3 } from '../../math.ts';

/* The mine's lamps (`v18-lights.js`). Each lamp keeps its own cycle: most hold, some stutter, some die for a while. Now and
   then the whole stretch near a person in the mine fails together: the lamps wait, go dark, and flicker back on. The failure
   is one server event; every client draws it from the same seed and the same clock, so everybody sees the same lamps fail. */

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** The first check comes this long into the round, then one every 35 to 75 s, and only while a person on foot is in the mine. */
export const MINE_LIGHTS_FIRST_TICKS = ticks(40);
export const MINE_LIGHTS_GAP_MIN_TICKS = ticks(35);
export const MINE_LIGHTS_GAP_SPREAD_TICKS = ticks(40);
/** Lamps within this distance of the failure go out (preview 1100). */
export const MINE_LIGHTS_REACH_UNITS = 1100;
/** How fast a failure reaches a lamp: its wait is the distance over this speed, in units/s, plus 0.15 s (preview 520). */
const WAVE_UNITS_PER_S = 520;
const WAIT_BASE_S = 0.15;
/** A failure is over once its last lamp is back (the longest is about 13 s). */
const FAILURE_END_TICKS = ticks(14);

/** A failure running: its age in ticks, where it started, and the seed its lamps take their times from. */
export interface MineLightsFailure {
  readonly age: number;
  readonly x: number;
  readonly z: number;
  readonly seed: number;
}

export interface MineLightsState {
  /** Ticks to the next check, counting only while someone is in the mine. */
  readonly next: number;
  readonly failure: MineLightsFailure | null;
}

export const RESTING_MINE_LIGHTS: MineLightsState = { next: MINE_LIGHTS_FIRST_TICKS, failure: null };

export interface MineLightsInput {
  /** A person on foot in the mine: where they stand. Null when nobody is. */
  readonly inMine: Vec3 | null;
  readonly random: () => number;
}

export interface MineLightsStep {
  readonly state: MineLightsState;
  readonly failed: boolean;
}

/** One tick of the mine's lamps: the failure ages, and the check counts down while somebody is in the mine. */
export function stepMineLights(state: MineLightsState, input: MineLightsInput): MineLightsStep {
  const aged = state.failure && state.failure.age + 1 < FAILURE_END_TICKS ? { ...state.failure, age: state.failure.age + 1 } : null;
  if (input.inMine === null) return { state: { next: state.next, failure: aged }, failed: false };
  if (state.next > 1) return { state: { next: state.next - 1, failure: aged }, failed: false };
  const gap = MINE_LIGHTS_GAP_MIN_TICKS + Math.round(input.random() * MINE_LIGHTS_GAP_SPREAD_TICKS);
  const failure: MineLightsFailure = {
    age: 0,
    x: input.inMine.x,
    z: input.inMine.z,
    seed: Math.floor(input.random() * 4294967296),
  };
  return { state: { next: gap, failure }, failed: true };
}

const unit = (seed: number, salt: number): number => hashSeed(seed, salt) / 4294967296;

/** A lamp's failure timeline, in seconds, from the failure's seed and the lamp's place and index. */
export interface LampFailureTimes {
  /** Waits before it goes out: the distance from the failure over 520 units/s, plus 0.15 s. */
  readonly wait: number;
  /** Stays out: 6 to 9 s. */
  readonly dark: number;
  /** Flickers back on: 0.5 to 1.6 s. */
  readonly back: number;
}

export function lampFailureTimes(failure: Pick<MineLightsFailure, 'x' | 'z' | 'seed'>, lamp: Vec3, index: number): LampFailureTimes {
  const distance = Math.hypot(lamp.x - failure.x, lamp.z - failure.z);
  return {
    wait: WAIT_BASE_S + distance / WAVE_UNITS_PER_S,
    dark: 6 + unit(failure.seed, 2 * index) * 3,
    back: 0.5 + unit(failure.seed, 2 * index + 1) * 1.1,
  };
}

/** The flicker of a lamp coming back, 0 or 0.95 (preview `shaky`). */
function flicker(seconds: number, lamp: Vec3): number {
  const s = Math.sin(seconds * (31 + (lamp.x % 7)) + lamp.z) + Math.sin(seconds * 53 + lamp.x);
  return s > 0.1 ? 0.95 : 0.08;
}

/**
 * The level a lamp shows while a failure reaches it, 0 to 1, or null while it keeps its own cycle: it holds on during its
 * wait and after it is back. `ageTicks` is the failure's age now. Lamps out of reach never change.
 */
export function mineLampFailureLevel(failure: Pick<MineLightsFailure, 'x' | 'z' | 'seed'>, ageTicks: number, lamp: Vec3, index: number): number | null {
  if (Math.hypot(lamp.x - failure.x, lamp.z - failure.z) >= MINE_LIGHTS_REACH_UNITS) return null;
  const seconds = ageTicks / TICK_RATE;
  const times = lampFailureTimes(failure, lamp, index);
  if (seconds < times.wait) return null;
  if (seconds < times.wait + times.dark) return 0;
  if (seconds < times.wait + times.dark + times.back) return flicker(seconds, lamp);
  return null;
}

/** The kind of a lamp by its index: 0 holds, 1 stutters often, 2 dies now and then (preview `kind`). */
export function mineLampKind(index: number): 0 | 1 | 2 {
  const h = (index * 0.618) % 1;
  if (h < 0.25) return 0;
  return h < 0.65 ? 1 : 2;
}

/**
 * A lamp's own cycle, 0 to 1, at `seconds` on the server clock. Each cycle ends with a stutter; a kind 2 lamp may go dark
 * before it. The cycle's length and its stutter come from the lamp's index and the cycle number, so every client agrees.
 */
export function mineLampCycle(index: number, seconds: number): number {
  const kind = mineLampKind(index);
  const offset = unit(index, 101) * 40;
  const share = unit(index, 102);
  const period = kind === 0 ? 12 + 12 * share : kind === 1 ? 2.5 + 6 * share : 14 + 12 * share;
  const t = seconds + offset;
  const cycle = Math.floor(t / period);
  const u = t - cycle * period;
  const stutter = kind === 0 ? 0.12 : 0.35 + 1.3 * unit(index, cycle * 4 + 1);
  if (u >= period - stutter) {
    const s = Math.sin(seconds * (31 + (index % 5)) + index) + Math.sin(seconds * 53 + index * 1.7);
    return s > 0.1 ? 0.95 : 0.08;
  }
  if (kind === 2 && unit(index, cycle * 4 + 2) < 0.7) {
    const dark = 3 + 8 * unit(index, cycle * 4 + 3);
    if (u >= period - stutter - dark) return 0;
  }
  return 0.93 + 0.07 * Math.sin(seconds * 2.3 + index);
}
