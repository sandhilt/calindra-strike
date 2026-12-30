import {
  ERUPTION_BASE_HALF_UNITS, ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_FRONT_EASE, ERUPTION_MIN_GAP_SECONDS, ERUPTION_SPREAD_SECONDS, ERUPTION_TAIL_SECONDS, ERUPTION_WARNING_SECONDS, ERUPTION_WINDOW_END, ERUPTION_WINDOW_START, ERUPTION_SCORE_SHARES, TICK_RATE,
} from './constants.ts';
import { slicedEventTicks } from './event-schedule.ts';
import type { MapDef } from './maps/types.ts';

/** The volcano: quiet, warning everyone to climb, then flooding the floor with lava. */
export type EruptionState = { kind: 'quiet' } | { kind: 'warning'; untilTick: number } | { kind: 'flood'; untilTick: number };
/** `until` is the server time in ms when the phase ends. */
export type EruptionEvent = { k: 'eruption'; phase: 'warning' | 'flood'; until: number } | { k: 'eruption'; phase: 'quiet' };

export const QUIET: EruptionState = { kind: 'quiet' };

const WARNING_TICKS = ERUPTION_WARNING_SECONDS * TICK_RATE;
const FLOOD_TICKS = ERUPTION_FLOOD_SECONDS * TICK_RATE;
const TAIL_TICKS = ERUPTION_TAIL_SECONDS * TICK_RATE;
/** One eruption with the quiet after it: the room a slice of the match needs. */
const SLOT_TICKS = WARNING_TICKS + FLOOD_TICKS + ERUPTION_MIN_GAP_SECONDS * TICK_RATE;

/**
 * Start ticks of the match's eruptions, one per ERUPTION_SCORE_SHARES entry. Each is drawn in its own slice of the window, with ERUPTION_MIN_GAP_SECONDS of quiet
 * after it, and the window ends TAIL_SECONDS before the match does. A match too short for an eruption gets fewer of them,
 * so a very short one may get none. `rolls` are uniform in 0..1, one for each eruption the table allows.
 */
export function eruptionAtTicks(start: number, duration: number, rolls: readonly number[]): number[] {
  const windowStart = duration * ERUPTION_WINDOW_START;
  const windowEnd = Math.min(duration * ERUPTION_WINDOW_END, duration - TAIL_TICKS);
  const fit = Math.max(0, Math.floor((windowEnd - windowStart) / SLOT_TICKS));
  const count = Math.min(ERUPTION_SCORE_SHARES.length, rolls.length, fit);
  if (count === 0) return [];
  return slicedEventTicks(start, duration, rolls.slice(0, count), {
    from: windowStart / duration, to: windowEnd / duration, eventTicks: SLOT_TICKS,
  });
}

/** How many of the match's eruptions the score owes at `share` (0 to 1) of its limit: one for each entry of ERUPTION_SCORE_SHARES it has reached. */
export function eruptionsOwed(share: number): number {
  return ERUPTION_SCORE_SHARES.filter((at) => share >= at).length;
}

/** The tick the flood ends, counted from a warning or a flood; undefined while the volcano is quiet. */
export function floodEndTick(state: EruptionState): number | undefined {
  switch (state.kind) {
    case 'quiet':
      return undefined;
    case 'warning':
      return state.untilTick + FLOOD_TICKS;
    case 'flood':
      return state.untilTick;
  }
}

/** The tick the flood begins, from a warning (when it is due) or a flood (when it began); undefined while the volcano is quiet. */
export function floodStartTick(state: EruptionState): number | undefined {
  switch (state.kind) {
    case 'quiet':
      return undefined;
    case 'warning':
      return state.untilTick;
    case 'flood':
      return state.untilTick - FLOOD_TICKS;
  }
}

/** Whether an eruption starting at `startTick` still ends its flood with TAIL_SECONDS of match left. */
export function eruptionFits(startTick: number, endTick: number): boolean {
  return startTick + WARNING_TICKS + FLOOD_TICKS + TAIL_TICKS <= endTick;
}

/** `held` keeps a due eruption waiting (a planted bug could not be defused under lava). One that has started always runs to its end. */
export function stepEruption(state: EruptionState, tick: number, at: number | undefined, held: boolean): EruptionState {
  switch (state.kind) {
    case 'quiet':
      return at === undefined || tick < at || held ? state : { kind: 'warning', untilTick: tick + WARNING_TICKS };
    case 'warning':
      return tick < state.untilTick ? state : { kind: 'flood', untilTick: tick + FLOOD_TICKS };
    case 'flood':
      return tick < state.untilTick ? state : QUIET;
  }
}

/** Whether feet at this height stand in the flood's level. Every crate, ledge and roof is above it. Private: callers ask floodReaches. */
function underFlood(state: EruptionState, feetY: number): boolean {
  return state.kind === 'flood' && feetY < ERUPTION_FLOOD_HEIGHT_UNITS;
}

/** How far a spot lies from the foot of the volcano's square platform; 0 on it. The lava's front is measured in this. */
export function distanceFromVolcano(bounds: MapDef['bounds'], x: number, z: number): number {
  const outX = Math.abs(x - (bounds.minX + bounds.maxX) / 2) - ERUPTION_BASE_HALF_UNITS;
  const outZ = Math.abs(z - (bounds.minZ + bounds.maxZ) / 2) - ERUPTION_BASE_HALF_UNITS;
  return Math.hypot(Math.max(0, outX), Math.max(0, outZ));
}

/**
 * How far from the volcano's foot the lava has run, `seconds` after the flood began (see `distanceFromVolcano`): from
 * nothing to the farthest corner, slow at first. The server burns inside it and the client draws its edge there, so what
 * looks like bare floor never burns.
 */
export function floodFrontUnits(bounds: MapDef['bounds'], seconds: number): number {
  const farthest = distanceFromVolcano(bounds, bounds.maxX, bounds.maxZ);
  const share = Math.min(1, Math.max(0, seconds / ERUPTION_SPREAD_SECONDS));
  return farthest * share ** ERUPTION_FRONT_EASE;
}

/** Seconds after the flood began until the front reaches a spot `distance` units from the volcano's foot: the inverse of `floodFrontUnits`. */
export function floodArrivalSeconds(bounds: MapDef['bounds'], distance: number): number {
  const farthest = distanceFromVolcano(bounds, bounds.maxX, bounds.maxZ);
  if (distance <= 0) return 0;
  if (distance >= farthest) return ERUPTION_SPREAD_SECONDS;
  return ERUPTION_SPREAD_SECONDS * (distance / farthest) ** (1 / ERUPTION_FRONT_EASE);
}

/** Whether feet at this spot stand in the flood at `tick`: low enough, and inside the front. */
export function floodReaches(map: Pick<MapDef, 'bounds'>, state: EruptionState, tick: number, feet: { x: number; y: number; z: number }): boolean {
  if (!underFlood(state, feet.y) || state.kind !== 'flood') return false;
  const seconds = (tick - (state.untilTick - FLOOD_TICKS)) / TICK_RATE;
  return distanceFromVolcano(map.bounds, feet.x, feet.z) <= floodFrontUnits(map.bounds, seconds);
}

/**
 * The snapshot field `er` as a client reads it: [flood 0 or 1, server ms the phase ends]. Anything else (absent, another
 * shape, a non-number) is undefined, so a malformed field counts as no eruption.
 */
export function eruptionField(raw: unknown): [0 | 1, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const [flood, until] = raw as unknown[];
  if ((flood !== 0 && flood !== 1) || typeof until !== 'number' || !Number.isFinite(until)) return undefined;
  return [flood, until];
}

export function mapErupts(map: Pick<MapDef, 'erupts'>): boolean {
  return map.erupts === true;
}
