import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';
import type { BarrierBox } from '../barriers.ts';
import { inSealedRoom, startRoomSeal, stepRoomSeal, type RoomSeal, type RoomSealInput, type RoomSealStep, type SealTiming } from './fire-seal.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smoothstep = (x: number): number => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/* Spill: the same room seal as the fire, with its own times. Preview: 110 s to the first spill, 120 to 190 s apart. */
export const SPILL_TIMING: SealTiming = {
  warnTicks: ticks(6),
  endTicks: ticks(29),
  firstTicks: ticks(110),
  gapMinTicks: ticks(120),
  gapSpreadTicks: ticks(70),
};
/** Radiation in the spilled room at full strength (preview 1.7), ramping up over 9 s and down from 23 s. */
export const SPILL_PEAK = 1.7;
const SPILL_RAMP_SECONDS = 9;
const SPILL_FALL_SECONDS = 23;
const SPILL_END_SECONDS = 29;

export const stepSpill = (state: RoomSeal, input: RoomSealInput): RoomSealStep => stepRoomSeal(SPILL_TIMING, state, input);
export const startSpill = (state: RoomSeal, room: number, input: Pick<RoomSealInput, 'powered' | 'blocked'>): RoomSealStep =>
  startRoomSeal(state, room, input);

/** Radiation the spill gives at a point: full inside the spilled room, nothing outside it. */
export function spillLevel(state: RoomSeal, rooms: readonly BarrierBox[], at: Vec3): number {
  if (!inSealedRoom(state, rooms, at) || state.phase === 'idle') return 0;
  const seconds = state.age / TICK_RATE;
  const ramp = Math.min(1, seconds / SPILL_RAMP_SECONDS);
  const fall = clamp01((SPILL_END_SECONDS - Math.max(seconds, SPILL_FALL_SECONDS)) / (SPILL_END_SECONDS - SPILL_FALL_SECONDS));
  return SPILL_PEAK * ramp * fall;
}

/* Sources of radiation that stay where they are: a level at a point, from its centre, out to a radius. */
export interface RadSource {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  /** Strength at the centre, 0 to 1, times whatever the source's own timeline says. */
  readonly level: number;
}

/** A source counts only on its own storey, within this height, in units. */
const SOURCE_BAND_UNITS = 120;
const SOURCE_FALLOFF_POWER = 1.3;

/** The strongest radiation from the sources at a point. Sources do not add up. */
export function radiationAt(sources: readonly RadSource[], at: Vec3): number {
  let strongest = 0;
  for (const source of sources) {
    if (Math.abs(at.y - source.y) >= SOURCE_BAND_UNITS) continue;
    const distance = Math.hypot(at.x - source.x, at.z - source.z);
    if (distance >= source.radius) continue;
    strongest = Math.max(strongest, source.level * (1 - distance / source.radius) ** SOURCE_FALLOFF_POWER);
  }
  return strongest;
}

/* The timelines of the sources. A seep runs on the server tick; a cask or a drip counts the ticks since its own event. */

/** A wall seep: its own period, 80 + 7 i seconds, and phase, 23 i seconds. Active for about 24 to 31 s of each period. */
export const SEEP_PEAK = 0.6;
export function seepLevel(index: number, tick: number): number {
  const period = 80 + 7 * index;
  const seconds = (tick / TICK_RATE + 23 * index) % period;
  return smoothstep(seconds / 5) * (1 - smoothstep((seconds - 24) / 7));
}

/** A tipped cask: a puddle that grows over 5 s, and dries from 26 s. */
export const CASK_PEAK = 0.95;
export function caskLevel(sinceTipTicks: number): number {
  const seconds = sinceTipTicks / TICK_RATE;
  return smoothstep((seconds - 0.7) / 5) * (1 - smoothstep((seconds - 26) / 6));
}

/** A drip's puddle: 24 s long, flat for 12 s, then fading out. */
export const DRIP_PEAK = 0.5;
export const DRIP_PUDDLE_SECONDS = 24;
export function dripLevel(sinceLandTicks: number): number {
  const seconds = sinceLandTicks / TICK_RATE;
  if (seconds < 0 || seconds >= DRIP_PUDDLE_SECONDS) return 0;
  return DRIP_PEAK * Math.min(1, (1 - seconds / DRIP_PUDDLE_SECONDS) * 2);
}

/* The dose a person takes, in percent of 100. */

/** Dose per second per unit of radiation, and how fast it falls outside (percent per second). */
const DOSE_PER_SECOND_PER_RAD = 9;
const DOSE_FALL_PER_SECOND = 3;
const DOSE_FULL = 100;
/** At full dose the person takes this many HP per second. */
export const DOSE_HPS = 16;

export interface DoseState {
  /** Percent, 0 to 100. */
  readonly dose: number;
}

export interface RadHarm {
  readonly kind: 'radiation';
  readonly hps: number;
}

export interface DoseStep {
  readonly state: DoseState;
  readonly harm: RadHarm | null;
}

/**
 * One tick of one person's dose. `exposed` is on foot and not a zombie, which is when radiation counts. The caller
 * filters stance and phase for the damage, as the damage path does.
 */
export function stepDose(state: DoseState, rad: number, exposed: boolean): DoseStep {
  const dose = exposed && rad > 0
    ? Math.min(DOSE_FULL, state.dose + (rad * DOSE_PER_SECOND_PER_RAD) / TICK_RATE)
    : Math.max(0, state.dose - DOSE_FALL_PER_SECOND / TICK_RATE);
  return { state: { dose }, harm: dose >= DOSE_FULL ? { kind: 'radiation', hps: DOSE_HPS } : null };
}

/* Illness from the dose. */

/** Above this dose a healthy person on foot may fall ill. */
export const CONTAMINATION_DOSE = 35;
const CONTAMINATION_PER_SECOND = 0.05;
const CONTAMINATION_BASE_DOSE = 30;
const CONTAMINATION_DOSE_SPAN = 70;

/** Whether this tick makes a healthy person on foot ill: about 0.4% a second at 35%, 5% a second at 100%. */
export function contaminated(dose: number, healthyOnFoot: boolean, random: () => number): boolean {
  if (!healthyOnFoot || dose <= CONTAMINATION_DOSE) return false;
  const perSecond = (CONTAMINATION_PER_SECOND * (dose - CONTAMINATION_BASE_DOSE)) / CONTAMINATION_DOSE_SPAN;
  return random() < perSecond / TICK_RATE;
}
