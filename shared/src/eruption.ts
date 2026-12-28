import {
  ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS, ERUPTION_WINDOW_END, ERUPTION_WINDOW_START, ERUPTIONS_PER_MATCH_MAX, TICK_RATE,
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

export function mapErupts(map: Pick<MapDef, 'erupts'>): boolean {
  return map.erupts === true;
}
