import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/**
 * A cable comes loose from the ceiling. It warns for 3 s, then pulses until 30 s, unless the breaker cuts it first.
 * The cable stays loose until 33 s, then goes back to the ceiling.
 */
export const SHOCK_WARN_TICKS = ticks(3);
export const SHOCK_END_TICKS = ticks(30);
export const SHOCK_BACK_TICKS = ticks(33);
const PULSE_ON_TICKS = ticks(1.7);
const PULSE_OFF_TICKS = ticks(1.1);
const PULSE_PERIOD_TICKS = PULSE_ON_TICKS + PULSE_OFF_TICKS;
/** Reach on dry ground and in standing water, in units. */
export const SHOCK_RADIUS_DRY_UNITS = 105;
export const SHOCK_RADIUS_WET_UNITS = 270;
/** The reach is measured at this share of the radius. */
const REACH_SHARE = 0.9;
/** A person is hit in the pulse, once every 0.45 s, for 10 HP. A hit slows them for 0.5 s to this speed share. */
export const SHOCK_HIT_HP = 10;
export const SHOCK_HIT_GAP_TICKS = ticks(0.45);
export const SHOCK_SLOW_TICKS = ticks(0.5);
export const SHOCK_SLOW_SPEED = 0.38;
/** A zombie in the pulse loses 240 HP a second and is stunned for 0.12 s. */
export const SHOCK_ZOMBIE_HPS = 240;
export const SHOCK_ZOMBIE_STUN_TICKS = ticks(0.12);
/** Preview: 55 s to the first cable, then 50 to 95 s apart (tuning). */
export const SHOCK_FIRST_TICKS = ticks(55);
export const SHOCK_GAP_MIN_TICKS = ticks(50);
export const SHOCK_GAP_SPREAD_TICKS = ticks(45);
/** Zombies in the reach must also be within this height of the cable's floor, in units. */
const ZOMBIE_HEIGHT_UNITS = 40;
/** A person in the reach must stand below the cable's level plus this, and above it less this. */
const PERSON_ABOVE_UNITS = 7;
const PERSON_BELOW_UNITS = 20;

export type ShockState =
  | { readonly phase: 'idle'; readonly next: number }
  | { readonly phase: 'loose'; readonly next: number; readonly spot: number; readonly age: number; readonly cut: boolean };

export const RESTING_SHOCK: ShockState = { phase: 'idle', next: SHOCK_FIRST_TICKS };

export type ShockEvent =
  | { readonly kind: 'loosed'; readonly spot: number }
  | { readonly kind: 'cut' }
  | { readonly kind: 'ended' }
  | { readonly kind: 'refused'; readonly why: 'idle' | 'cut' };

export interface ShockStep {
  readonly state: ShockState;
  readonly events: readonly ShockEvent[];
}

export interface ShockInput {
  readonly active: boolean;
  readonly powered: boolean;
  /** The cable spot an automatic start uses, picked by the caller from the people nearby. */
  readonly spot: number;
  readonly random: () => number;
}

const gapTicks = (random: () => number): number => SHOCK_GAP_MIN_TICKS + Math.round(random() * SHOCK_GAP_SPREAD_TICKS);

/** A person cuts the power at the breaker. Refused when nothing is loose, or the cable already went or was cut. */
export function cutShock(state: ShockState): ShockStep {
  if (state.phase === 'idle') return { state, events: [{ kind: 'refused', why: 'idle' }] };
  if (state.cut || state.age >= SHOCK_END_TICKS) return { state, events: [{ kind: 'refused', why: 'cut' }] };
  return { state: { ...state, age: SHOCK_END_TICKS, cut: true }, events: [{ kind: 'cut' }] };
}

/** One tick. The timer runs whenever `active`. Without power a loose cable stops pulsing but keeps its timeline. */
export function stepShock(state: ShockState, input: ShockInput): ShockStep {
  const due = input.active && state.next <= 1;
  const next = due ? gapTicks(input.random) : input.active ? state.next - 1 : state.next;
  if (state.phase === 'idle') {
    if (!due || !input.powered) return { state: { phase: 'idle', next }, events: [] };
    return { state: { phase: 'loose', next, spot: input.spot, age: 0, cut: false }, events: [{ kind: 'loosed', spot: input.spot }] };
  }
  const age = state.age + 1;
  if (age >= SHOCK_BACK_TICKS) return { state: { phase: 'idle', next }, events: [{ kind: 'ended' }] };
  return { state: { ...state, next, age }, events: [] };
}

/** Whether the cable is pulsing this tick. */
export function shockPulsing(state: ShockState, powered: boolean): boolean {
  if (state.phase !== 'loose' || state.cut || !powered) return false;
  if (state.age <= SHOCK_WARN_TICKS || state.age >= SHOCK_END_TICKS) return false;
  return (state.age - SHOCK_WARN_TICKS) % PULSE_PERIOD_TICKS < PULSE_ON_TICKS;
}

/** The reach of the cable, in units. It grows through the warning, and is full from then on. */
export function shockRadius(state: ShockState, wet: boolean): number {
  if (state.phase !== 'loose') return 0;
  const full = wet ? SHOCK_RADIUS_WET_UNITS : SHOCK_RADIUS_DRY_UNITS;
  return full * Math.min(1, 0.2 + (0.8 * state.age) / SHOCK_WARN_TICKS);
}

/** The cable's place: its floor and, when it lies in standing water, the surface over it. */
export interface ShockSpot extends Vec3 {
  readonly wetSurface: number | null;
}

/** A person is in the reach of the cable at a point, above its puddle or the cable's floor. */
export function reachesPerson(spot: ShockSpot, radius: number, at: Vec3): boolean {
  const level = spot.wetSurface ?? spot.y;
  return Math.hypot(at.x - spot.x, at.z - spot.z) < radius * REACH_SHARE
    && at.y < level + PERSON_ABOVE_UNITS && at.y > spot.y - PERSON_BELOW_UNITS;
}

/** A zombie is in the reach of the cable at a point, on its own floor. */
export function reachesZombie(spot: ShockSpot, radius: number, at: Vec3): boolean {
  return Math.abs(at.y - spot.y) < ZOMBIE_HEIGHT_UNITS && Math.hypot(at.x - spot.x, at.z - spot.z) < radius * REACH_SHARE;
}

export interface ShockVictim {
  /** The first tick it may be hit again. */
  readonly ready: number;
}

export type ShockHit =
  | { readonly kind: 'hit'; readonly damage: number; readonly slowTicks: number }
  | { readonly kind: 'zap'; readonly hps: number; readonly stunTicks: number };

export interface PersonShock {
  readonly victim: ShockVictim;
  readonly hit: ShockHit | null;
}

/** A person in the reach of a pulse is hit, then again every 0.45 s while the pulse lasts. */
export function shockPerson(victim: ShockVictim, inReach: boolean, pulsing: boolean, tick: number): PersonShock {
  if (!inReach || !pulsing || tick < victim.ready) return { victim, hit: null };
  return {
    victim: { ready: tick + SHOCK_HIT_GAP_TICKS },
    hit: { kind: 'hit', damage: SHOCK_HIT_HP, slowTicks: SHOCK_SLOW_TICKS },
  };
}

/** A zombie in the reach of a pulse takes its damage and is stunned, every tick it stays there. */
export function shockZombie(inReach: boolean, pulsing: boolean): ShockHit | null {
  return inReach && pulsing ? { kind: 'zap', hps: SHOCK_ZOMBIE_HPS, stunTicks: SHOCK_ZOMBIE_STUN_TICKS } : null;
}
