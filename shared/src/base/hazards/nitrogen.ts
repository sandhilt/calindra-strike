import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';
import { insideBox, type BarrierBox } from '../barriers.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** Preview: 80 s to the first leak, then 90 to 150 s apart (tuning). */
export const NITROGEN_FIRST_TICKS = ticks(80);
export const NITROGEN_GAP_MIN_TICKS = ticks(90);
export const NITROGEN_GAP_SPREAD_TICKS = ticks(60);

/** The cloud ramps in from 1.5 s to 4.5 s, is full until 15 s, ramps out to 18 s, and the leak is over. */
const RAMP_IN_START_S = 1.5;
const RAMP_IN_END_S = 4.5;
const RAMP_OUT_START_S = 15;
const LEAK_END_S = 18;
export const NITROGEN_LEAK_TICKS = ticks(LEAK_END_S);
/** A cloud below this strength does not freeze the cold on a person (preview). */
export const NITROGEN_CLOUD_MIN = 0.3;

/** Cold rises 16 a second in the cloud and falls 9 a second outside it, and the top is 100. */
const COLD_RISE_PER_SECOND = 16;
const COLD_FALL_PER_SECOND = 9;
const COLD_TOP = 100;
/** At full cold a person takes this much per second, and has lost this share of the walking speed. */
export const NITROGEN_COLD_HPS = 28;
export const NITROGEN_COLD_SLOW = 0.55;
/** A zombie in the cloud is frozen for 7 s after its last frame in it, and takes this many times the damage while frozen. */
export const NITROGEN_FREEZE_TICKS = ticks(7);
export const NITROGEN_BRITTLE_FACTOR = 4;

export interface NitrogenLeak {
  readonly age: number;
  readonly room: number;
}

export type NitrogenState = {
  /** Ticks until the next automatic leak, counted while active. */
  readonly next: number;
  readonly leak: NitrogenLeak | null;
};

export const RESTING_NITROGEN: NitrogenState = { next: NITROGEN_FIRST_TICKS, leak: null };

export type NitrogenEvent =
  | { readonly kind: 'leaked'; readonly room: number }
  | { readonly kind: 'ended' }
  | { readonly kind: 'refused' };

export interface NitrogenStep {
  readonly state: NitrogenState;
  readonly events: readonly NitrogenEvent[];
}

export interface NitrogenInput {
  readonly active: boolean;
  readonly rooms: readonly BarrierBox[];
  /** Everybody standing: a leak starts in the room where somebody is, if one is. */
  readonly bodies: readonly Vec3[];
  readonly random: () => number;
}

/** How strong the cloud is `age` ticks into a leak, 0 to 1. */
export function cloudLevel(age: number): number {
  const seconds = age / TICK_RATE;
  if (seconds < RAMP_IN_START_S) return 0;
  if (seconds < RAMP_IN_END_S) return (seconds - RAMP_IN_START_S) / (RAMP_IN_END_S - RAMP_IN_START_S);
  if (seconds < RAMP_OUT_START_S) return 1;
  if (seconds < LEAK_END_S) return (LEAK_END_S - seconds) / (LEAK_END_S - RAMP_OUT_START_S);
  return 0;
}

/** Whether the point is in the cloud: inside the leaking room while the cloud is strong. Callers add the on-foot rule. */
export function inCloud(state: NitrogenState, rooms: readonly BarrierBox[], at: Vec3): boolean {
  if (state.leak === null || cloudLevel(state.leak.age) <= NITROGEN_CLOUD_MIN) return false;
  return insideBox(rooms[state.leak.room], at);
}

/** Whether a leak can start: a rest or a shot at a tank. Refused while one runs. */
export function startLeak(state: NitrogenState, room: number): NitrogenStep {
  if (state.leak !== null) return { state, events: [{ kind: 'refused' }] };
  return { state: { ...state, leak: { age: 0, room } }, events: [{ kind: 'leaked', room }] };
}

/** One tick. The timer runs while `active`, and a leak it fires while one runs does nothing. */
export function stepNitrogen(state: NitrogenState, input: NitrogenInput): NitrogenStep {
  const due = input.active && state.next <= 1;
  const next = due ? NITROGEN_GAP_MIN_TICKS + Math.round(input.random() * NITROGEN_GAP_SPREAD_TICKS)
    : input.active ? state.next - 1 : state.next;
  if (state.leak === null) {
    if (!due || input.rooms.length === 0) return { state: { ...state, next }, events: [] };
    const occupied = input.rooms.findIndex((room) => input.bodies.some((at) => insideBox(room, at)));
    const room = occupied >= 0 ? occupied : Math.floor(input.random() * input.rooms.length);
    return { state: { next, leak: { age: 0, room } }, events: [{ kind: 'leaked', room }] };
  }
  const age = state.leak.age + 1;
  if (age >= NITROGEN_LEAK_TICKS) return { state: { next, leak: null }, events: [{ kind: 'ended' }] };
  return { state: { next, leak: { age, room: state.leak.room } }, events: [] };
}

export interface ColdState {
  /** 0 to 100. */
  readonly cold: number;
}

export interface ColdStep {
  readonly state: ColdState;
  /** Damage this tick, per second, at full cold. */
  readonly hps: number;
}

/** One tick of a person's cold, given whether they stand in the cloud on foot. */
export function stepCold(state: ColdState, inCloudNow: boolean): ColdStep {
  const cold = inCloudNow
    ? Math.min(COLD_TOP, state.cold + COLD_RISE_PER_SECOND / TICK_RATE)
    : Math.max(0, state.cold - COLD_FALL_PER_SECOND / TICK_RATE);
  return { state: { cold }, hps: cold >= COLD_TOP ? NITROGEN_COLD_HPS : 0 };
}

/** The share of normal walking speed the cold leaves a person. */
export const coldSpeed = (cold: number): number => 1 - (NITROGEN_COLD_SLOW * cold) / 100;

export interface FreezeState {
  /** Ticks of freezing left. */
  readonly ice: number;
}

/** One tick of a zombie's freeze: refreshed in the cloud, runs down outside it. */
export function stepFreeze(state: FreezeState, inCloudNow: boolean): FreezeState {
  return { ice: inCloudNow ? NITROGEN_FREEZE_TICKS : Math.max(0, state.ice - 1) };
}
