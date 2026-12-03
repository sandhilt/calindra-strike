import { STANCE, STANCES, type Stance } from '@calindra-strike/shared';

export const LEAN_ROLL_RAD = 0.14;
export const SPRINT_FOV_KICK_DEG = 4;

const POSE_BLEND_SECONDS = 0.15;
const SLIDE_DIP_UNITS = 4;
const AIR_CROUCH_TUCK_UNITS = 18;

export function stepBlend(current: number, active: boolean, dt: number, seconds = POSE_BLEND_SECONDS): number {
  const step = dt / seconds;
  return active ? Math.min(1, current + step) : Math.max(0, current - step);
}

/** What takes the gun out of the run pose. The reload is authored against the walking pose, so the run offsets pull the hands off their anchors. */
export interface RunPoseGate {
  sprinting: boolean;
  firing: boolean;
  /** Seconds left of the pause after a shot before the run pose comes back. */
  fireRecovery: number;
  aim: number;
  /** A reload is playing. */
  reloading: boolean;
}

export function runPoseHeld(g: RunPoseGate): boolean {
  return g.sprinting && !g.firing && g.fireRecovery === 0 && g.aim === 0 && !g.reloading;
}

export function smoothBlend(t: number): number {
  return t * t * (3 - 2 * t);
}

export function movementEye(stance: Stance, onGround: boolean, slideBlend: number): number {
  const tuck = stance === STANCE.CROUCH && !onGround ? AIR_CROUCH_TUCK_UNITS : 0;
  return STANCES[stance].eye + tuck - SLIDE_DIP_UNITS * slideBlend;
}
