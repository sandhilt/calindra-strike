import { MAX_SPEED, STANCE, type Stance } from '@calindra-strike/shared';

/**
 * Bots never sprint in the sim (they move at MAX_SPEED and never press SPRINT),
 * so their snapshots never carry RF_SPRINT. The client draws the run pose for
 * them from how fast they move instead. These are look-only tuning values.
 */
/** Speed at which a standing bot starts the run pose, 80% of its full walk speed. */
export const BOT_RUN_VISUAL_SPEED = MAX_SPEED * 0.8;
/** Speed under which a running bot drops back to the walk pose. Below BOT_RUN_VISUAL_SPEED so a noisy speed does not flicker. */
export const BOT_RUN_LEAVE_SPEED = MAX_SPEED * 0.7;
/** A bot that fired or swung within this many seconds keeps the walk pose: the run pose lowers the weapon. */
export const BOT_FIRING_HOLD_SECONDS = 0.35;

export interface RunPoseInput {
  /** RF_SPRINT from the snapshot. Only players send it. */
  flagged: boolean;
  bot: boolean;
  /** The run pose this bot had on the previous frame, for hysteresis. */
  wasRunning: boolean;
  onGround: boolean;
  /** Horizontal speed, units per second. */
  speed: number;
  stance: Stance;
  /** Fired or swung within BOT_FIRING_HOLD_SECONDS. */
  firing: boolean;
}

/**
 * Whether a remote avatar is drawn in the run pose. Players keep their snapshot
 * flag. A bot runs only when it is on the ground, standing, moving at running
 * speed and not shooting. Pure arithmetic: no meshes, passes or allocations,
 * so it costs nothing extra on any graphics tier.
 */
export function visualSprint(input: RunPoseInput): boolean {
  if (input.flagged) return true;
  if (!input.bot) return false;
  if (!input.onGround || input.stance !== STANCE.STAND || input.firing) return false;
  const threshold = input.wasRunning ? BOT_RUN_LEAVE_SPEED : BOT_RUN_VISUAL_SPEED;
  return input.speed >= threshold;
}
