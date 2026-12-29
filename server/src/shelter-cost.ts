import { MAX_SPEED, TICK_RATE } from '@calindra-strike/shared';

/**
 * Added to a shelter on the volcano's own rock (the platform, its stairs, the cone), so a bot takes an object in reach
 * first (units, tuning value: about the walk to a crate across the yard).
 */
export const VOLCANO_ROCK_COST_UNITS = 240;
/** Added when the lava front reaches a shelter before the bot could walk there: taken only when no shelter is in time. */
export const LATE_FOR_FRONT_COST = 1e6;
/** Added to a shelter nearer the volcano than the bot once the flood runs: the front is already past it, so outward comes first. */
export const BEHIND_THE_FRONT_COST = 2e6;
/** A bot must reach a shelter this many ticks before the front does (tuning value, 1 s). */
export const FRONT_MARGIN_TICKS = TICK_RATE;

export interface ShelterCostInput {
  /** The walk cost from the bot to the shelter, in the nav field's units. */
  readonly walkUnits: number;
  readonly volcanoRock: boolean;
  /** The tick the flood began (in a warning, when it is due); undefined while the volcano is quiet. */
  readonly floodTick: number | undefined;
  /** The tick the lava front reaches the shelter (see `floodArrivalSeconds`); undefined while the volcano is quiet. */
  readonly frontTick: number | undefined;
  readonly nowTick: number;
  /** The shelter lies nearer the volcano than the bot. */
  readonly nearerThanBot: boolean;
}

/**
 * What a bot pays to walk to a shelter: the walk, the volcano-rock penalty, and the front penalties. Once the flood runs, a
 * shelter nearer the volcano than the bot is the worst (the front is past it); otherwise a shelter the front reaches before
 * the bot could walk there is late. The walk time uses the run speed, so a walk over a jump counts a little longer than it
 * takes, which errs on the safe side.
 */
export function shelterCost(input: ShelterCostInput): number {
  const cost = input.walkUnits + (input.volcanoRock ? VOLCANO_ROCK_COST_UNITS : 0);
  if (input.floodTick === undefined || input.frontTick === undefined) return cost;
  if (input.nowTick >= input.floodTick && input.nearerThanBot) return cost + BEHIND_THE_FRONT_COST;
  const walkTicks = (input.walkUnits / MAX_SPEED) * TICK_RATE;
  const late = input.nowTick + walkTicks + FRONT_MARGIN_TICKS > input.frontTick;
  return late ? cost + LATE_FOR_FRONT_COST : cost;
}
