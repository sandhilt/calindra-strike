import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/**
 * Accidents in the open: a transformer or a cooling unit drops and burns, or a drum tips and leaks. Nothing burns for
 * good: each one goes back up when it is over, so it is never a standing fire.
 */

/** Preview: the first 14 s after the first zombie stands, then 22 to 48 s apart (tuning). */
export const ACCIDENT_FIRST_TICKS = ticks(14);
export const ACCIDENT_GAP_MIN_TICKS = ticks(22);
export const ACCIDENT_GAP_SPREAD_TICKS = ticks(26);
/** Above this height a body counts as above ground, and the accident is a wreck 60% of the time. */
const ABOVE_GROUND_UNITS = -150;
const WRECK_SHARE = 0.6;
/** The most accidents at once: the preview's pool of four blazes. */
export const ACCIDENT_MAX_ACTIVE = 4;
/** No new wreck within this of another; no new tip within this of a burning wreck. Units. */
export const WRECK_SPACING_UNITS = 420;
export const TIP_SPACING_UNITS = 260;
/** The blaze reaches this far, and hurts only in the band of heights below. Units. */
export const BLAZE_UNITS = 42;
const HURT_BELOW_UNITS = -20;
const HURT_ABOVE_UNITS = 60;
/** Damage per second at full flame, to a person and to a zombie (preview). */
export const BLAZE_PLAYER_HPS = 22;
export const BLAZE_ZOMBIE_HPS = 120;

/** When each part of an accident happens, in seconds from its start (preview). */
const FLAME_UP_START_S = 0.8;
const FLAME_UP_END_S = 3.2;
const FLAME_OUT_START_S = 15;
const FLAME_OUT_END_S = 22;
const SMOKE_UP_START_S = 1;
const SMOKE_UP_END_S = 3;
const SMOKE_OUT_START_S = 22;
const SMOKE_OUT_END_S = 29;
const WRECK_END_S = 32.2;
const TIP_END_S = 33.6;

export type AccidentKind = 'wreck' | 'tip';

export interface Accident {
  readonly kind: AccidentKind;
  /** Index into the wrecks or the casks, as `kind` says. */
  readonly spot: number;
  /** Ticks since it began. */
  readonly age: number;
}

export interface AccidentState {
  /** Ticks until the next accident, counted while active. */
  readonly next: number;
  readonly running: readonly Accident[];
}

export const RESTING_ACCIDENTS: AccidentState = { next: ACCIDENT_FIRST_TICKS, running: [] };

export type AccidentEvent =
  | { readonly kind: 'started'; readonly accident: AccidentKind; readonly spot: number }
  | { readonly kind: 'ended'; readonly accident: AccidentKind; readonly spot: number };

export interface AccidentInput {
  /** The timer runs: the first zombie is up. */
  readonly active: boolean;
  /** Everybody standing. An accident picks its place near one of them. */
  readonly bodies: readonly Vec3[];
  /** The landing points of the wrecks: the rule works from the ground, where a wreck comes down. */
  readonly wrecks: readonly Vec3[];
  readonly casks: readonly Vec3[];
  /** Radiation or an active leak here: no fire is started, and no drum tips. */
  readonly hot: (at: Vec3) => boolean;
  readonly random: () => number;
}

export interface AccidentStep {
  readonly state: AccidentState;
  readonly events: readonly AccidentEvent[];
}

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const gapTicks = (random: () => number): number => ACCIDENT_GAP_MIN_TICKS + Math.round(random() * ACCIDENT_GAP_SPREAD_TICKS);

const endTicks = (accident: Accident): number => ticks(accident.kind === 'wreck' ? WRECK_END_S : TIP_END_S);

/** The spots of `kind` an accident may take now, nearest to the anchor first. */
function candidates(kind: AccidentKind, anchor: Vec3, input: AccidentInput, running: readonly Accident[]): number[] {
  const spots = kind === 'wreck' ? input.wrecks : input.casks;
  const burning = running.filter((accident) => accident.kind === 'wreck');
  const spacing = kind === 'wreck' ? WRECK_SPACING_UNITS : TIP_SPACING_UNITS;
  return spots
    .map((at, spot) => ({ at, spot }))
    .filter(({ at, spot }) => !running.some((accident) => accident.kind === kind && accident.spot === spot)
      && !input.hot(at)
      && burning.every((accident) => distance(at, input.wrecks[accident.spot]) >= spacing))
    .toSorted((a, b) => distance(a.at, anchor) - distance(b.at, anchor))
    .map(({ spot }) => spot);
}

/**
 * One tick. The timer runs while `active`. When it runs out, an accident picks a place near a random body: a wreck for
 * 60% of the people above ground, a tip otherwise, and always a tip underground. It takes one of the three nearest free
 * places, and does nothing when none is free.
 */
export function stepAccidents(state: AccidentState, input: AccidentInput): AccidentStep {
  const due = input.active && state.next <= 1;
  const next = due ? gapTicks(input.random) : input.active ? state.next - 1 : state.next;
  const events: AccidentEvent[] = [];
  const running: Accident[] = [];
  for (const accident of state.running) {
    const age = accident.age + 1;
    if (age >= endTicks(accident)) {
      events.push({ kind: 'ended', accident: accident.kind, spot: accident.spot });
    } else {
      running.push({ ...accident, age });
    }
  }
  if (due && input.bodies.length > 0 && running.length < ACCIDENT_MAX_ACTIVE) {
    const anchor = input.bodies[Math.floor(input.random() * input.bodies.length)];
    const above = anchor.y > ABOVE_GROUND_UNITS;
    const kind: AccidentKind = above && input.random() < WRECK_SHARE ? 'wreck' : 'tip';
    const free = candidates(kind, anchor, input, running).slice(0, 3);
    if (free.length > 0) {
      const spot = free[Math.floor(input.random() * free.length)];
      running.push({ kind, spot, age: 0 });
      events.push({ kind: 'started', accident: kind, spot });
    }
  }
  return { state: { next, running }, events };
}

/** The flame of an accident `age` ticks in, 0 to 1: it climbs, burns, and dies down by 22 s. */
export function flameLevel(age: number): number {
  const seconds = age / TICK_RATE;
  if (seconds < FLAME_UP_START_S) return 0;
  if (seconds < FLAME_UP_END_S) return (seconds - FLAME_UP_START_S) / (FLAME_UP_END_S - FLAME_UP_START_S);
  if (seconds < FLAME_OUT_START_S) return 1;
  if (seconds < FLAME_OUT_END_S) return (FLAME_OUT_END_S - seconds) / (FLAME_OUT_END_S - FLAME_OUT_START_S);
  return 0;
}

/** The smoke of a wreck, 0 to 1: it rises, and thins out from 22 s to 29 s. */
export function smokeLevel(age: number): number {
  const seconds = age / TICK_RATE;
  if (seconds < SMOKE_UP_START_S) return 0;
  if (seconds < SMOKE_UP_END_S) return (seconds - SMOKE_UP_START_S) / (SMOKE_UP_END_S - SMOKE_UP_START_S);
  if (seconds < SMOKE_OUT_START_S) return 1;
  if (seconds < SMOKE_OUT_END_S) return (SMOKE_OUT_END_S - seconds) / (SMOKE_OUT_END_S - SMOKE_OUT_START_S);
  return 0;
}

export interface BurnHarm {
  readonly kind: 'burn';
  readonly hps: number;
}

/** Burn damage per second from every burning wreck near a body, or null. Zombies burn when awake and above ground. */
export function blazeDamage(state: AccidentState, wrecks: readonly Vec3[], at: Vec3, body: { readonly zombie: boolean; readonly awake: boolean }): BurnHarm | null {
  let hps = 0;
  for (const accident of state.running) {
    if (accident.kind !== 'wreck' || distance(at, wrecks[accident.spot]) >= BLAZE_UNITS) continue;
    const flame = flameLevel(accident.age);
    if (flame <= 0) continue;
    if (body.zombie) {
      if (body.awake && at.y > ABOVE_GROUND_UNITS) hps += BLAZE_ZOMBIE_HPS * flame;
    } else if (at.y > HURT_BELOW_UNITS && at.y < HURT_ABOVE_UNITS) {
      hps += BLAZE_PLAYER_HPS * flame;
    }
  }
  return hps > 0 ? { kind: 'burn', hps } : null;
}
