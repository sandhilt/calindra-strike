import {
  ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_FRONT_START_UNITS, ERUPTION_SPREAD_SECONDS, ERUPTION_WARNING_SECONDS, ERUPTION_WINDOW_END, ERUPTION_WINDOW_START, ERUPTIONS_PER_MATCH_MAX, TICK_RATE,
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

/** Start ticks of the match's eruptions, 1 to ERUPTIONS_PER_MATCH_MAX of them. `countRoll` and `rolls` are uniform in 0..1. */
export function eruptionAtTicks(start: number, duration: number, countRoll: number, rolls: readonly number[]): number[] {
  const count = Math.min(ERUPTIONS_PER_MATCH_MAX, 1 + Math.floor(countRoll * ERUPTIONS_PER_MATCH_MAX));
  return slicedEventTicks(start, duration, rolls.slice(0, count), {
    from: ERUPTION_WINDOW_START, to: ERUPTION_WINDOW_END, eventTicks: WARNING_TICKS + FLOOD_TICKS,
  });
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

/** Whether feet at this height stand in the flood. Every crate, ledge and roof is above it. */
export function underFlood(state: EruptionState, feetY: number): boolean {
  return state.kind === 'flood' && feetY < ERUPTION_FLOOD_HEIGHT_UNITS;
}

/**
 * How far from the middle of the map the lava has run, `seconds` after the flood began: from the volcano's foot to the
 * farthest corner at an even speed. The server burns inside it and the client draws its edge there, so what looks like
 * bare floor never burns.
 */
export function floodFrontUnits(bounds: MapDef['bounds'], seconds: number): number {
  const farthest = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2;
  const share = Math.min(1, Math.max(0, seconds / ERUPTION_SPREAD_SECONDS));
  return ERUPTION_FRONT_START_UNITS + (farthest - ERUPTION_FRONT_START_UNITS) * share;
}

/** Whether feet at this spot stand in the flood at `tick`: low enough, and inside the front. */
export function floodReaches(map: Pick<MapDef, 'bounds'>, state: EruptionState, tick: number, feet: { x: number; y: number; z: number }): boolean {
  if (!underFlood(state, feet.y) || state.kind !== 'flood') return false;
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const seconds = (tick - (state.untilTick - FLOOD_TICKS)) / TICK_RATE;
  return Math.hypot(feet.x - (minX + maxX) / 2, feet.z - (minZ + maxZ) / 2) <= floodFrontUnits(map.bounds, seconds);
}

export function mapErupts(map: Pick<MapDef, 'erupts'>): boolean {
  return map.erupts === true;
}
