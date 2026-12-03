import { JAM_RAP_MIN_TICKS, TICK_MS } from '@calindra-strike/shared';

/**
 * The jammed gun in view: one rap is a quick side slap on the receiver, from the off hand toward the middle of the view, and a jammed gun hangs a little lower while it waits.
 * Pure, so it is testable without WebGL. Times are in seconds, distances in view units.
 */

/** A rap lasts as long as the server needs between two raps, so the slap ends as the next one can start. */
export const JAM_RAP_SECONDS = (JAM_RAP_MIN_TICKS * TICK_MS) / 1000;

const RAP_SIDE_UNITS = 3.4; // tuning value: how far the slap shoves the gun sideways, toward the middle of the view
const RAP_LIFT_UNITS = 0.5; // tuning value: the receiver jumps a little under the palm
const RAP_YAW_RAD = 0.14; // tuning value: the muzzle swings with the slap
const RAP_ROLL_RAD = 0.1; // tuning value: the receiver rocks over on the side that is hit
/** How far a jammed gun hangs below its resting place (tuning value). */
export const JAM_DROOP_UNITS = 2.2;
/** How long the gun takes to hang or lift when the jam starts or clears (tuning value). */
export const JAM_DROOP_SECONDS = 0.25;

export interface JamRapPose {
  /** Shoved sideways toward the middle of the view; the viewmodel mirrors it for a left-handed player. */
  readonly side: number;
  readonly lift: number;
  /** Swing of the muzzle about the vertical axis, toward the middle (already signed for a right-handed gun). */
  readonly yaw: number;
  /** Rocking about the barrel axis. */
  readonly roll: number;
}

const AT_REST: JamRapPose = { side: 0, lift: 0, yaw: 0, roll: 0 };

/**
 * The rap pose `elapsed` seconds after the rap started. A negative or finished elapsed is the resting pose, so a
 * prediction that rewinds, or a rap that never happened, shows nothing. One half sine over the rap: it peaks mid-slap.
 */
export function jamRapPose(elapsed: number): JamRapPose {
  if (elapsed < 0 || elapsed >= JAM_RAP_SECONDS) return AT_REST;
  const bump = Math.sin(Math.PI * (elapsed / JAM_RAP_SECONDS));
  return { side: RAP_SIDE_UNITS * bump, lift: RAP_LIFT_UNITS * bump, yaw: RAP_YAW_RAD * bump, roll: RAP_ROLL_RAD * bump };
}

/** Seconds since the rap at `rapTick`, read from the predicted state; negative when the clock is behind it. */
export function sinceRap(tick: number, rapTick: number): number {
  return (tick - rapTick) * TICK_MS / 1000;
}

/** Advances a viewer rap by `dt` seconds. -1 means no rap is playing; the rap ends once its slap has run. */
export function stepRap(elapsed: number, dt: number): number {
  if (elapsed < 0) return -1;
  const next = elapsed + dt;
  return next >= JAM_RAP_SECONDS ? -1 : next;
}
