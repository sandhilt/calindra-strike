import { JAM_RAP_MIN_TICKS, TICK_MS } from '@calindra-strike/shared';

/**
 * The jammed gun in view: one rap is a quick punch on the receiver, and a jammed gun hangs a little lower while it waits.
 * Pure, so it is testable without WebGL. Times are in seconds, distances in view units.
 */

/** A rap lasts as long as the server needs between two raps, so the punch ends as the next one can start. */
export const JAM_RAP_SECONDS = (JAM_RAP_MIN_TICKS * TICK_MS) / 1000;

const RAP_FORWARD_UNITS = 3.2; // tuning value: how far the punch pushes the gun away from the eye
const RAP_LIFT_UNITS = 0.8; // tuning value: the receiver jumps a little under the palm
const RAP_PITCH_RAD = 0.12; // tuning value: the muzzle dips on the punch
/** How far a jammed gun hangs below its resting place (tuning value). */
export const JAM_DROOP_UNITS = 2.2;
/** How long the gun takes to hang or lift when the jam starts or clears (tuning value). */
export const JAM_DROOP_SECONDS = 0.25;

export interface JamRapPose {
  /** Pushed away from the eye (positive moves the gun forward). */
  readonly forward: number;
  readonly lift: number;
  /** Rotation about the x axis of the kick group. */
  readonly pitch: number;
}

const AT_REST: JamRapPose = { forward: 0, lift: 0, pitch: 0 };

/**
 * The rap pose `elapsed` seconds after the rap started. A negative or finished elapsed is the resting pose, so a
 * prediction that rewinds, or a rap that never happened, shows nothing. One half sine over the rap: it peaks mid-punch.
 */
export function jamRapPose(elapsed: number): JamRapPose {
  if (elapsed < 0 || elapsed >= JAM_RAP_SECONDS) return AT_REST;
  const bump = Math.sin(Math.PI * (elapsed / JAM_RAP_SECONDS));
  return { forward: RAP_FORWARD_UNITS * bump, lift: RAP_LIFT_UNITS * bump, pitch: -RAP_PITCH_RAD * bump };
}

/** Seconds since the rap at `rapTick`, read from the predicted state; negative when the clock is behind it. */
export function sinceRap(tick: number, rapTick: number): number {
  return (tick - rapTick) * TICK_MS / 1000;
}

/** Advances a viewer rap by `dt` seconds. -1 means no rap is playing; the rap ends once its punch has run. */
export function stepRap(elapsed: number, dt: number): number {
  if (elapsed < 0) return -1;
  const next = elapsed + dt;
  return next >= JAM_RAP_SECONDS ? -1 : next;
}
