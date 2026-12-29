import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** A duct event: fire, steam, shock, nitrogen or radioactive dust. */
export const DUCT_KINDS = ['fire', 'steam', 'shock', 'cold', 'rad'] as const;
export type DuctKind = (typeof DUCT_KINDS)[number];

/** Damage per second to a person in the pulse (preview). Shock needs power. */
export const DUCT_HPS: Readonly<Record<DuctKind, number>> = { fire: 26, steam: 18, shock: 22, cold: 7, rad: 9 };
/** Cold a person takes per second from nitrogen, and dose per second from radioactive dust. */
export const DUCT_COLD_PER_SECOND = 62;
export const DUCT_DOSE_PER_SECOND = 34;
/** Zombies inside a duct take this much per second, whatever the kind. */
export const DUCT_ZOMBIE_HPS = 190;

/** 2.6 s of warning, then pulses until 20 s, then the duct is quiet again at 21 s (preview). */
export const DUCT_WARN_TICKS = ticks(2.6);
export const DUCT_PULSE_END_TICKS = ticks(20);
export const DUCT_END_TICKS = ticks(21);
/** Pulse: 1.5 s on, 1.9 s off. The gap is long enough to crawl past. */
const PULSE_ON_TICKS = ticks(1.5);
const PULSE_PERIOD_TICKS = ticks(3.4);
/** Automatic start: 7 s of crouching in a duct first, then 9 to 22 s apart (tuning). */
export const DUCT_FIRST_TICKS = ticks(7);
export const DUCT_GAP_MIN_TICKS = ticks(9);
export const DUCT_GAP_SPREAD_TICKS = ticks(13);

/** The box a duct event hurts in, measured along and across the duct and up from its floor. Units. */
const HALF_ALONG_UNITS = 62;
const HALF_ACROSS_UNITS = 34;
const HALF_HEIGHT_UNITS = 44;

/** A place in a duct: its floor, the axis the duct runs along, and how steeply it climbs (slope per unit). */
export interface DuctSpot extends Vec3 {
  readonly along: 'x' | 'z';
  readonly rise: number;
}

export type DuctState =
  | { readonly phase: 'idle'; readonly next: number }
  | { readonly phase: 'running'; readonly next: number; readonly spot: number; readonly kind: DuctKind; readonly age: number };

export type DuctEvent =
  | { readonly kind: 'started'; readonly spot: number; readonly ductKind: DuctKind }
  | { readonly kind: 'ended' }
  | { readonly kind: 'refused'; readonly why: 'running' };

export interface DuctStep {
  readonly state: DuctState;
  readonly events: readonly DuctEvent[];
}

export interface DuctInput {
  /** The timer runs: somebody is crouched in a duct on foot. */
  readonly active: boolean;
  /** The spot an automatic start uses, picked by the caller from the duct ahead of the player. */
  readonly spot: number;
  readonly random: () => number;
}

export const RESTING_DUCT: DuctState = { phase: 'idle', next: DUCT_FIRST_TICKS };

/** Whether `at` stands inside the box of a duct event at `spot`. */
export function ventIn(spot: DuctSpot, at: Vec3): boolean {
  const along = spot.along === 'x' ? at.x - spot.x : at.z - spot.z;
  const across = spot.along === 'x' ? at.z - spot.z : at.x - spot.x;
  const floor = spot.y + spot.rise * along;
  return Math.abs(along) < HALF_ALONG_UNITS && Math.abs(across) < HALF_ACROSS_UNITS && Math.abs(at.y - floor) < HALF_HEIGHT_UNITS;
}

/** Whether the pulse is on this tick. Nothing hurts during the warning or after the pulses. */
export function ductPulsing(state: DuctState): boolean {
  if (state.phase !== 'running' || state.age < DUCT_WARN_TICKS || state.age >= DUCT_PULSE_END_TICKS) return false;
  return (state.age - DUCT_WARN_TICKS) % PULSE_PERIOD_TICKS < PULSE_ON_TICKS;
}

/** A person starts one by hand, at the nearest spot not holding them. Refused while one runs. */
export function startDuct(state: DuctState, spot: number, ductKind: DuctKind): DuctStep {
  if (state.phase !== 'idle') return { state, events: [{ kind: 'refused', why: 'running' }] };
  return { state: { phase: 'running', next: state.next, spot, kind: ductKind, age: 0 }, events: [{ kind: 'started', spot, ductKind }] };
}

/** One tick. The timer runs only while `active`, and a start it fires while one runs does nothing. */
export function stepDuct(state: DuctState, input: DuctInput): DuctStep {
  const due = input.active && state.next <= 1;
  const next = due ? DUCT_GAP_MIN_TICKS + Math.round(input.random() * DUCT_GAP_SPREAD_TICKS)
    : input.active ? state.next - 1 : state.next;
  if (state.phase === 'idle') {
    if (!due) return { state: { phase: 'idle', next }, events: [] };
    const ductKind = DUCT_KINDS[Math.floor(input.random() * DUCT_KINDS.length)];
    return {
      state: { phase: 'running', next, spot: input.spot, kind: ductKind, age: 0 },
      events: [{ kind: 'started', spot: input.spot, ductKind: ductKind }],
    };
  }
  const age = state.age + 1;
  if (age >= DUCT_END_TICKS) return { state: { phase: 'idle', next }, events: [{ kind: 'ended' }] };
  return { state: { ...state, next, age }, events: [] };
}

export interface DuctEffect {
  readonly kind: DuctKind;
  readonly hps: number;
  readonly coldPerSecond: number;
  readonly dosePerSecond: number;
  /** A shock stuns a zombie it hits. */
  readonly stun: boolean;
}

/** What a duct event does to a body at `at` this tick, or null. A shock needs power, for people and zombies alike. */
export function ductEffect(
  state: DuctState,
  spots: readonly DuctSpot[],
  at: Vec3,
  body: { readonly zombie: boolean; readonly powered: boolean },
): DuctEffect | null {
  if (state.phase !== 'running' || !ductPulsing(state) || !ventIn(spots[state.spot], at)) return null;
  const { kind } = state;
  if (kind === 'shock' && !body.powered) return null;
  if (body.zombie) return { kind, hps: DUCT_ZOMBIE_HPS, coldPerSecond: 0, dosePerSecond: 0, stun: kind === 'shock' };
  return {
    kind,
    hps: DUCT_HPS[kind],
    coldPerSecond: kind === 'cold' ? DUCT_COLD_PER_SECOND : 0,
    dosePerSecond: kind === 'rad' ? DUCT_DOSE_PER_SECOND : 0,
    stun: false,
  };
}
