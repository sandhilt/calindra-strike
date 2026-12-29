import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';
import { insideBox, type BarrierBox } from '../barriers.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/**
 * A hazard that seals one room for a while: the short circuit's fire, the radiation spill. Both warn, shut the doors,
 * and open them again by themselves. Times are ticks; `age` counts from the warning.
 */
export interface SealTiming {
  readonly warnTicks: number;
  /** Age at which the doors open again. */
  readonly endTicks: number;
  /** Ticks until the first automatic start, counted while the timer runs. */
  readonly firstTicks: number;
  readonly gapMinTicks: number;
  readonly gapSpreadTicks: number;
}

export type RoomSeal =
  | { readonly phase: 'idle'; readonly next: number }
  | { readonly phase: 'warning' | 'sealed'; readonly next: number; readonly room: number; readonly age: number };

export type RoomSealEvent =
  | { readonly kind: 'warned'; readonly room: number }
  | { readonly kind: 'sealed'; readonly room: number }
  | { readonly kind: 'opened'; readonly room: number }
  | { readonly kind: 'refused'; readonly why: 'running' | 'power' | 'blocked' };

export interface RoomSealStep {
  readonly state: RoomSeal;
  readonly events: readonly RoomSealEvent[];
}

export interface RoomSealInput {
  /** The timer runs this tick: the first zombie is up and somebody is on foot. */
  readonly active: boolean;
  readonly powered: boolean;
  /** Another hazard is running. It refuses a start. */
  readonly blocked: boolean;
  /** The valve is open. It stops automatic starts only, as the preview does. */
  readonly flooding: boolean;
  readonly rooms: readonly BarrierBox[];
  readonly random: () => number;
}

export const restingSeal = (timing: SealTiming): RoomSeal => ({ phase: 'idle', next: timing.firstTicks });

/** The room whose doors stay shut, or null. */
export function sealedRoom(state: RoomSeal): number | null {
  return state.phase === 'sealed' ? state.room : null;
}

/** Whether a body at `at` stands in the room the hazard is running in. */
export const inSealedRoom = (state: RoomSeal, rooms: readonly BarrierBox[], at: Vec3): boolean =>
  state.phase !== 'idle' && insideBox(rooms[state.room], at);

const gapTicks = (timing: SealTiming, random: () => number): number =>
  timing.gapMinTicks + Math.round(random() * timing.gapSpreadTicks);

/** A person starts it by hand. Refused while it runs, without power, or while another hazard does. */
export function startRoomSeal(
  state: RoomSeal,
  room: number,
  input: Pick<RoomSealInput, 'powered' | 'blocked'>,
): RoomSealStep {
  const refuse = (why: 'running' | 'power' | 'blocked'): RoomSealStep => ({ state, events: [{ kind: 'refused', why }] });
  if (state.phase !== 'idle') return refuse('running');
  if (!input.powered) return refuse('power');
  if (input.blocked) return refuse('blocked');
  return { state: { phase: 'warning', next: state.next, room, age: 0 }, events: [{ kind: 'warned', room }] };
}

/**
 * One tick. The automatic timer only counts while `active`. When it runs out it draws the next gap and tries to start,
 * and an attempt that cannot start (no power, a flood, another hazard) is simply dropped until the next gap.
 */
export function stepRoomSeal(timing: SealTiming, state: RoomSeal, input: RoomSealInput): RoomSealStep {
  const due = input.active && state.next <= 1;
  const next = due ? gapTicks(timing, input.random) : input.active ? state.next - 1 : state.next;
  if (state.phase === 'idle') {
    const canStart = due && input.powered && !input.blocked && !input.flooding && input.rooms.length > 0;
    if (!canStart) return { state: { phase: 'idle', next }, events: [] };
    const room = Math.floor(input.random() * input.rooms.length);
    return { state: { phase: 'warning', next, room, age: 0 }, events: [{ kind: 'warned', room }] };
  }
  return advance(timing, state, next);
}

function advance(timing: SealTiming, state: Exclude<RoomSeal, { phase: 'idle' }>, next: number): RoomSealStep {
  const age = state.age + 1;
  if (age >= timing.endTicks) return { state: { phase: 'idle', next }, events: [{ kind: 'opened', room: state.room }] };
  if (state.phase === 'warning' && age >= timing.warnTicks) {
    return { state: { phase: 'sealed', next, room: state.room, age }, events: [{ kind: 'sealed', room: state.room }] };
  }
  return { state: { ...state, next, age }, events: [] };
}

/** Preview: 75 s to the first short, then 100 to 150 s apart. Warning 6 s, sealed until 28 s. */
export const SHORT_TIMING: SealTiming = {
  warnTicks: ticks(6),
  endTicks: ticks(28),
  firstTicks: ticks(75),
  gapMinTicks: ticks(100),
  gapSpreadTicks: ticks(50),
};

/** Damage per second at full heat, from the preview. Zombies take far more, and a crouched person barely any. */
export const FIRE_HPS_STANDING = 14;
export const FIRE_HPS_CROUCHED = 5;
export const FIRE_HPS_ZOMBIE = 170;

/** The fire's heat, 0 to 1, `age` ticks after the warning: it builds, holds, then dies down. */
export function fireHeat(age: number): number {
  const seconds = age / TICK_RATE;
  if (seconds < 2) return 0;
  if (seconds < 8) return (seconds - 2) / 6;
  if (seconds < 17) return 1;
  if (seconds < 26) return (26 - seconds) / 9;
  return 0;
}

export interface FireHarm {
  readonly kind: 'fire';
  readonly hps: number;
}

/** Fire damage per second for a body at `at` in the sealed room, or null. Burns only once the doors are shut. */
export function fireDamage(
  state: RoomSeal,
  rooms: readonly BarrierBox[],
  at: Vec3,
  crouched: boolean,
  zombie: boolean,
): FireHarm | null {
  if (state.phase !== 'sealed' || !insideBox(rooms[state.room], at)) return null;
  const heat = fireHeat(state.age);
  if (heat <= 0) return null;
  const full = zombie ? FIRE_HPS_ZOMBIE : crouched ? FIRE_HPS_CROUCHED : FIRE_HPS_STANDING;
  return { kind: 'fire', hps: full * heat };
}

/** The short circuit: the same timer as the others, with the fire's own timing. */
export const stepShort = (state: RoomSeal, input: RoomSealInput): RoomSealStep => stepRoomSeal(SHORT_TIMING, state, input);
export const startShort = (state: RoomSeal, room: number, input: Pick<RoomSealInput, 'powered' | 'blocked'>): RoomSealStep =>
  startRoomSeal(state, room, input);
