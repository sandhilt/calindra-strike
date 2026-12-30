import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

/**
 * Satellite dish link and two-axis alignment mini-game. While down, rescue calls wait until the link is restored.
 * One survivor aligns the dish at a time.
 */
export type SatelliteStatus = 'ok' | 'down';
export type SatelliteDownReason = 'storm' | 'signal' | 'crash' | 'manual';
export type SatelliteCancelReason = 'left' | 'range' | 'dead' | 'zombie' | 'falling';

export interface SatelliteState {
  readonly status: SatelliteStatus;
  readonly reason: SatelliteDownReason | null;
  /** Countdown to the next outage while `status === 'ok'`. */
  readonly nextDownTicks: number;
  /** True when a rescue call arrived while the satellite was down and is waiting for restoration. */
  readonly pendingCall: boolean;
  /** Player currently aligning the dish, or null. */
  readonly aligningBy: string | null;
  readonly axis: 1 | 2;
  /** Sweep position within [0, SATELLITE_SWEEP_TICKS). */
  readonly phaseTicks: number;
}

export interface SatelliteActor extends Vec3 {
  readonly id: string;
  readonly isZombie: boolean;
  readonly alive: boolean;
  /** True when infected and falling before rising as a zombie. */
  readonly falling?: boolean;
}

export interface SatelliteStepInput {
  readonly tick: number;
  /** False during the calm before the first zombie rises: the outage timer pauses. */
  readonly active: boolean;
  /** Bad weather doubles the outage countdown speed. */
  readonly storm: boolean;
  readonly actors: readonly SatelliteActor[];
  readonly random: () => number;
}

export type SatelliteEvent =
  | { readonly type: 'satelliteDown'; readonly reason: SatelliteDownReason }
  | { readonly type: 'callQueued' }
  | { readonly type: 'alignmentStarted'; readonly actorId: string }
  | { readonly type: 'alignmentCancelled'; readonly actorId: string; readonly reason: SatelliteCancelReason }
  | { readonly type: 'axisLocked'; readonly actorId: string; readonly axis: 1 | 2; readonly signal: number }
  | { readonly type: 'lockFailed'; readonly actorId: string; readonly signal: number }
  | { readonly type: 'satelliteRestored'; readonly actorId: string }
  | { readonly type: 'releasePendingCall' };

export interface SatelliteStep {
  readonly state: SatelliteState;
  readonly events: readonly SatelliteEvent[];
}

export type SatelliteUseResult =
  | { readonly kind: 'ok'; readonly state: SatelliteState; readonly events: readonly SatelliteEvent[] }
  | { readonly kind: 'refused'; readonly why: 'ineligible' | 'range' | 'operational' | 'busy' };

/** Outage countdown bounds (240–400 s, tuning). */
export const SATELLITE_MIN_TICKS = 240 * TICK_RATE;
export const SATELLITE_MAX_TICKS = 400 * TICK_RATE;
/** Dish reach and floor tolerance (units, tuning). */
export const SATELLITE_REACH_UNITS = 120;
export const SATELLITE_FLOOR_UNITS = 60;
/** Distance at which the dish status screen is readable (units, tuning). */
export const SATELLITE_SCREEN_RANGE_UNITS = 500;
/** Full sweep period (2.6 s, tuning). Signal peaks at 1 in the middle of the sweep. */
export const SATELLITE_SWEEP_TICKS = Math.round(2.6 * TICK_RATE);
/** Axis lock succeeds strictly above this signal level (tuning). */
export const SATELLITE_LOCK_THRESHOLD = 0.8;
/** Countdown multiplier during storms (tuning). */
export const SATELLITE_STORM_RATE = 2;
/** Chance an inside-base aircraft crash knocks out the satellite (tuning). */
export const SATELLITE_CRASH_DOWN_CHANCE = 0.35;

export const rollSatelliteOutageTicks = (random: () => number): number =>
  Math.round(SATELLITE_MIN_TICKS + random() * (SATELLITE_MAX_TICKS - SATELLITE_MIN_TICKS));

export function initialSatelliteState(random: () => number): SatelliteState {
  return {
    status: 'ok',
    reason: null,
    nextDownTicks: rollSatelliteOutageTicks(random),
    pendingCall: false,
    aligningBy: null,
    axis: 1,
    phaseTicks: 0,
  };
}

/** Triangle wave in [0, 1] over `SATELLITE_SWEEP_TICKS`. */
export function satelliteSignal(state: SatelliteState): number {
  const phase = (state.phaseTicks % SATELLITE_SWEEP_TICKS) / SATELLITE_SWEEP_TICKS;
  return 1 - Math.abs(2 * phase - 1);
}

export const inSatelliteReach = (dish: Vec3, at: Vec3): boolean =>
  Math.abs(at.y - dish.y) < SATELLITE_FLOOR_UNITS
  && Math.hypot(at.x - dish.x, at.z - dish.z) < SATELLITE_REACH_UNITS;

const eligible = (actor: SatelliteActor): boolean => actor.alive && !actor.isZombie && !actor.falling;

export function dropSatellite(state: SatelliteState, reason: SatelliteDownReason): SatelliteStep {
  if (state.status === 'down') return { state, events: [] };
  return {
    state: { ...state, status: 'down', reason, nextDownTicks: 0, aligningBy: null, axis: 1, phaseTicks: 0 },
    events: [{ type: 'satelliteDown', reason }],
  };
}

/** Marks a rescue call as waiting when the satellite is down. */
export function queueSatelliteCall(state: SatelliteState): SatelliteStep {
  if (state.status !== 'down' || state.pendingCall) return { state, events: [] };
  return { state: { ...state, pendingCall: true }, events: [{ type: 'callQueued' }] };
}

export function clearSatellitePendingCall(state: SatelliteState): SatelliteState {
  return state.pendingCall ? { ...state, pendingCall: false } : state;
}

/** Starts aligning or tries to lock the active axis at the current signal value. */
export function useSatellite(
  dish: Vec3,
  state: SatelliteState,
  actor: SatelliteActor,
  options: { readonly random: () => number; readonly helicopterGone: boolean },
): SatelliteUseResult {
  if (!eligible(actor)) return { kind: 'refused', why: 'ineligible' };
  if (!inSatelliteReach(dish, actor)) return { kind: 'refused', why: 'range' };
  if (state.status === 'ok') return { kind: 'refused', why: 'operational' };

  if (state.aligningBy === null) {
    return {
      kind: 'ok',
      state: { ...state, aligningBy: actor.id, axis: 1, phaseTicks: 0 },
      events: [{ type: 'alignmentStarted', actorId: actor.id }],
    };
  }
  if (state.aligningBy !== actor.id) return { kind: 'refused', why: 'busy' };

  const signal = satelliteSignal(state);
  if (signal <= SATELLITE_LOCK_THRESHOLD) {
    // A weak lock drops both axes so the operator has to start over at axis 1.
    return {
      kind: 'ok',
      state: { ...state, axis: 1, phaseTicks: 0 },
      events: [{ type: 'lockFailed', actorId: actor.id, signal }],
    };
  }

  if (state.axis === 1) {
    return {
      kind: 'ok',
      state: { ...state, axis: 2, phaseTicks: 0 },
      events: [{ type: 'axisLocked', actorId: actor.id, axis: 1, signal }],
    };
  }

  const events: SatelliteEvent[] = [
    { type: 'axisLocked', actorId: actor.id, axis: 2, signal },
    { type: 'satelliteRestored', actorId: actor.id },
  ];
  if (state.pendingCall && options.helicopterGone) events.push({ type: 'releasePendingCall' });

  return {
    kind: 'ok',
    state: {
      status: 'ok',
      reason: null,
      nextDownTicks: rollSatelliteOutageTicks(options.random),
      pendingCall: false,
      aligningBy: null,
      axis: 1,
      phaseTicks: 0,
    },
    events,
  };
}

function cancelReason(dish: Vec3, actor: SatelliteActor | undefined): SatelliteCancelReason | null {
  if (!actor) return 'left';
  if (!actor.alive) return 'dead';
  if (actor.isZombie) return 'zombie';
  if (actor.falling) return 'falling';
  if (!inSatelliteReach(dish, actor)) return 'range';
  return null;
}

export function stepSatellite(dish: Vec3, state: SatelliteState, input: SatelliteStepInput): SatelliteStep {
  if (state.status === 'ok') {
    if (!input.active) return { state, events: [] };
    const nextDownTicks = state.nextDownTicks - (input.storm ? SATELLITE_STORM_RATE : 1);
    if (nextDownTicks > 0) return { state: { ...state, nextDownTicks }, events: [] };
    const reason: SatelliteDownReason = input.storm ? 'storm' : 'signal';
    return {
      state: { ...state, status: 'down', reason, nextDownTicks: 0, aligningBy: null, axis: 1, phaseTicks: 0 },
      events: [{ type: 'satelliteDown', reason }],
    };
  }

  if (state.aligningBy === null) return { state, events: [] };
  const actor = input.actors.find((a) => a.id === state.aligningBy);
  const why = cancelReason(dish, actor);
  if (why) {
    return {
      state: { ...state, aligningBy: null, axis: 1, phaseTicks: 0 },
      events: [{ type: 'alignmentCancelled', actorId: state.aligningBy, reason: why }],
    };
  }
  const phaseTicks = (state.phaseTicks + 1) % SATELLITE_SWEEP_TICKS;
  return { state: { ...state, phaseTicks }, events: [] };
}
