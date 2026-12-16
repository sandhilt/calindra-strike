import { JAM_RAP_MIN_TICKS, TICK_MS } from '@calindra-strike/shared';

/**
 * The jammed gun in view. A jam catches the gun (a short jerk back and up, then a shudder that dies out), then the player
 * brings it in to look at it: the gun comes toward the middle of the view and closer, rolled over so the ejection port faces
 * the eye, with a faint hand wobble. Each rap is a hard blow from the off hand toward the middle of the view, landing
 * fast and kicking the muzzle up, with a rebound after it (a rap is only JAM_RAP_SECONDS long, so it stays a jolt). The rap that clears the gun racks it: the gun is
 * yanked back as the bolt is pulled and springs forward past its rest, while the inspect pose unwinds.
 * Pure, so it is testable without WebGL. Times are in seconds, distances in view units, angles in radians.
 */

/** A rap lasts as long as the server needs between two raps, so the slap ends as the next one can start. */
export const JAM_RAP_SECONDS = (JAM_RAP_MIN_TICKS * TICK_MS) / 1000;

const RAP_SIDE_UNITS = 3.4; // tuning value: how far the slap shoves the gun sideways, toward the middle of the view
const RAP_LIFT_UNITS = 0.5; // tuning value: the receiver jumps a little under the palm
const RAP_YAW_RAD = 0.14; // tuning value: the muzzle swings with the slap
const RAP_ROLL_RAD = 0.1; // tuning value: the receiver rocks over on the side that is hit
const RAP_PITCH_RAD = 0.12; // tuning value: the blow kicks the muzzle up
/** Share of the slap the gun swings back past rest after the hit (tuning value). */
const RAP_REBOUND = 0.28;
/** The slap peaks at RAP_PEAK of the rap, is back at rest at RAP_RETURN and the rebound ends at RAP_REBOUND_END (fractions of the rap, tuning values). */
const RAP_PEAK = 0.18;
const RAP_RETURN = 0.55;
const RAP_REBOUND_END = 0.85;

/** How far a jammed gun hangs below its resting place (tuning value). */
export const JAM_DROOP_UNITS = 1.4;
/** How long the gun takes to hang when the jam starts (tuning value). */
export const JAM_DROOP_SECONDS = 0.25;

/** The catch: the gun jerks at the jam and shudders. The whole catch lasts JAM_CATCH_SECONDS (tuning value). */
export const JAM_CATCH_SECONDS = 0.3;
const CATCH_JERK_SECONDS = 0.04; // tuning value: the sharp part of the jerk peaks this long after the jam
const CATCH_BACK_UNITS = 1.0; // tuning value: the jerk back, toward the player
const CATCH_LIFT_UNITS = 0.5; // tuning value: the jerk up
const CATCH_SHUDDER_UNITS = 0.25; // tuning value: the sideways shudder at its strongest
const CATCH_SHUDDER_HZ = 25; // tuning value

/** The settle after the catch: the tilt and the wobble ease in over this long (tuning value). */
export const JAM_SETTLE_SECONDS = 0.4;
/** The inspected gun rolls over so the ejection port faces the eye, its muzzle lifted a little (radians, tuning values). */
export const JAM_TILT_ROLL_RAD = 0.38;
export const JAM_TILT_PITCH_RAD = 0.05;
/** The inspected gun comes toward the middle of the view and closer to the eye (view units, tuning values). */
export const JAM_INSPECT_SIDE_UNITS = 1.6;
export const JAM_INSPECT_BACK_UNITS = 1.8;
/** The hand wobble on the hung gun: a sway across the view and a smaller bob, in view units (tuning values). */
const WOBBLE_SIDE_UNITS = 0.12;
const WOBBLE_HZ = 1.7;

/** The clearing rap lets the inspect pose unwind over this long, overshooting a little (tuning value). */
export const JAM_RECOVER_SECONDS = 0.35;
/** The rack on the clearing rap: the gun is yanked back by JAM_RACK_BACK_UNITS, its muzzle up by JAM_RACK_PITCH_RAD, at JAM_RACK_PEAK of the recover (tuning values). */
export const JAM_RACK_BACK_UNITS = 2.4;
export const JAM_RACK_PITCH_RAD = 0.07;
const RACK_PEAK = 0.3;
/** easeOutBack's constant for the snap forward after the rack: higher springs further past rest (tuning value, about 0.16 of the pull). */
const RACK_SPRING = 2.2;
/** easeOutBack's overshoot constant: higher lifts further past rest (tuning value). */
const RECOVER_OVERSHOOT = 1.2;

export interface JamRapPose {
  /** Shoved sideways toward the middle of the view; the viewmodel mirrors it for a left-handed player. */
  readonly side: number;
  readonly lift: number;
  /** Swing of the muzzle about the vertical axis, toward the middle (already signed for a right-handed gun). */
  readonly yaw: number;
  /** Rocking about the barrel axis. */
  readonly roll: number;
  /** The muzzle kicked up by the blow. */
  readonly pitch: number;
}

const AT_REST: JamRapPose = { side: 0, lift: 0, yaw: 0, roll: 0, pitch: 0 };

/** The blow's stroke over the rap, `u` in 0..1: a sharp hit out to 1 at RAP_PEAK (eased out, so it lands hard), back to 0 at RAP_RETURN, then a rebound past rest. */
function rapStroke(u: number): number {
  if (u <= RAP_PEAK) return 1 - (1 - u / RAP_PEAK) ** 3;
  if (u <= RAP_RETURN) return Math.cos((Math.PI / 2) * ((u - RAP_PEAK) / (RAP_RETURN - RAP_PEAK)));
  if (u <= RAP_REBOUND_END) return -RAP_REBOUND * Math.sin(Math.PI * ((u - RAP_RETURN) / (RAP_REBOUND_END - RAP_RETURN)));
  return 0;
}

/**
 * The rap pose `elapsed` seconds after the rap started. A negative or finished elapsed is the resting pose, so a
 * prediction that rewinds, or a rap that never happened, shows nothing.
 */
export function jamRapPose(elapsed: number): JamRapPose {
  if (elapsed < 0 || elapsed >= JAM_RAP_SECONDS) return AT_REST;
  const stroke = rapStroke(elapsed / JAM_RAP_SECONDS);
  return { side: RAP_SIDE_UNITS * stroke, lift: RAP_LIFT_UNITS * stroke, yaw: RAP_YAW_RAD * stroke, roll: RAP_ROLL_RAD * stroke, pitch: RAP_PITCH_RAD * stroke };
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

/** The catch's jerk: 0 at the jam, a sharp peak after CATCH_JERK_SECONDS, tapered to 0 at the end of the catch. */
function catchJerk(sinceJam: number): number {
  if (sinceJam < 0 || sinceJam >= JAM_CATCH_SECONDS) return 0;
  const x = sinceJam / CATCH_JERK_SECONDS;
  return x * Math.exp(1 - x) * (1 - sinceJam / JAM_CATCH_SECONDS);
}

/** How far the catch jerks the gun back toward the player, `sinceJam` seconds after the jam. */
export function jamCatchBack(sinceJam: number): number {
  return CATCH_BACK_UNITS * catchJerk(sinceJam);
}

/** How far the catch jerks the gun up. */
export function jamCatchLift(sinceJam: number): number {
  return CATCH_LIFT_UNITS * catchJerk(sinceJam);
}

/** The shudder after the jerk, sideways: a sine whose envelope is squared to 0 by the end of the catch. */
export function jamCatchShake(sinceJam: number): number {
  if (sinceJam < 0 || sinceJam >= JAM_CATCH_SECONDS) return 0;
  const taper = 1 - sinceJam / JAM_CATCH_SECONDS;
  return CATCH_SHUDDER_UNITS * Math.sin(2 * Math.PI * CATCH_SHUDDER_HZ * sinceJam) * taper * taper;
}

/** How far the gun has settled into its hang, 0..1: it waits out the catch, then ease-out to 1. */
export function jamSettle(sinceJam: number): number {
  if (sinceJam < JAM_CATCH_SECONDS) return 0;
  const u = Math.min(1, (sinceJam - JAM_CATCH_SECONDS) / JAM_SETTLE_SECONDS);
  return 1 - (1 - u) ** 3;
}

/** The hand wobble across the view, in view units, `seconds` on the view's free-running clock (bounded). */
export function jamWobbleSide(seconds: number): number {
  return WOBBLE_SIDE_UNITS * Math.sin(2 * Math.PI * WOBBLE_HZ * seconds);
}

/** The hand wobble up and down: half the sway, a little out of step with it (bounded). */
export function jamWobbleLift(seconds: number): number {
  return 0.5 * WOBBLE_SIDE_UNITS * Math.sin(2 * Math.PI * WOBBLE_HZ * 1.3 * seconds + 1);
}

/**
 * The share of the hang that is left `sinceClear` seconds after the clearing rap: 1 when it starts, 0 once the recover
 * ends. In between it dips below 0 (easeOutBack): the gun lifts a little past its rest, then settles there.
 */
/**
 * The rack's pull, a share of JAM_RACK_BACK_UNITS, `sinceClear` seconds after the clearing rap: 0 at the rap, a fast pull to 1
 * at RACK_PEAK of the recover, a snap forward that springs past rest, and 0 when the recover ends.
 */
export function jamRack(sinceClear: number): number {
  if (sinceClear < 0 || sinceClear >= JAM_RECOVER_SECONDS) return 0;
  const u = sinceClear / JAM_RECOVER_SECONDS;
  if (u <= RACK_PEAK) return Math.sin((Math.PI / 2) * (u / RACK_PEAK));
  const x = (u - RACK_PEAK) / (1 - RACK_PEAK) - 1;
  return -((RACK_SPRING + 1) * x * x * x + RACK_SPRING * x * x);
}

export function jamRecover(sinceClear: number): number {
  if (sinceClear < 0) return 1;
  if (sinceClear >= JAM_RECOVER_SECONDS) return 0;
  const x = sinceClear / JAM_RECOVER_SECONDS - 1;
  return -((RECOVER_OVERSHOOT + 1) * x * x * x + RECOVER_OVERSHOOT * x * x);
}
