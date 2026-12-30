import { TICK_RATE } from '../constants.ts';

/**
 * The base's power: on, or out for a blackout that lasts a set time. Only a power panel ends it early. Nothing starts a
 * blackout yet; later stages call `startBlackout`.
 */
export type PowerState = { readonly out: false } | { readonly out: true; readonly untilTick: number };

/** A blackout lasts 45 s (the preview's value). */
export const BLACKOUT_TICKS = 45 * TICK_RATE;

export const POWER_ON: PowerState = { out: false };

export const isPowered = (state: PowerState): boolean => !state.out;

/** Cuts the power for a full blackout from `tick`. A blackout that is already on starts again, as the preview's does. */
export function startBlackout(tick: number): PowerState {
  return { out: true, untilTick: tick + BLACKOUT_TICKS };
}

/** Restores the power when it is out, from a power panel. Nothing changes when it is already on. */
export function restorePower(state: PowerState): PowerState {
  return state.out ? POWER_ON : state;
}

/** Ends the blackout once its time is up. `restored` is true on the tick the power comes back by the clock. */
export function stepPower(state: PowerState, tick: number): { readonly state: PowerState; readonly restored: boolean } {
  if (!state.out || tick < state.untilTick) return { state, restored: false };
  return { state: POWER_ON, restored: true };
}

/** Ticks of blackout left; zero when the power is on. */
export function blackoutTicksLeft(state: PowerState, tick: number): number {
  return state.out ? Math.max(0, state.untilTick - tick) : 0;
}
