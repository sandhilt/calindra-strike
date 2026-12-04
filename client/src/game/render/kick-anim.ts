import { type WeaponId } from '@calindra-strike/shared';
import { DEFAULT_KICK, renderSpec } from './weapon-render-spec.ts';

/**
 * The recoil of the weapon in view, in unit kicks (one unit pushes the gun back 2.4 and tilts it 0.09 rad). Two parts:
 * the thump is the jolt of the shot, which falls away at a steady rate; the push is a slower shove that builds up while the
 * gun keeps firing and eases off after, so a sustained burst holds the gun back a little instead of pumping it a full stroke every shot.
 * Pure, so it is testable without WebGL.
 */
export interface KickState {
  thump: number;
  push: number;
}

export interface KickFeel {
  /** Added to the thump by one shot, and the most it can reach. */
  thumpPerShot: number;
  thumpMax: number;
  /** How much of the thump falls away each second (a straight line). */
  thumpFallPerS: number;
  /** Added to the push by one shot, and the most it can reach. */
  pushPerShot: number;
  pushMax: number;
  /** How fast the push decays toward nothing, as a rate: it loses 1 - e^-rate of itself each second. */
  pushEasePerS: number;
}

export function kickFeelFor(id: WeaponId | -1): KickFeel {
  return id === -1 ? DEFAULT_KICK : renderSpec(id).kick;
}

/**
 * Whether a weapon's gun-body recoil comes from `KickFeel` (true) or from `pistolShotPose` (false).
 * Slide weapons use `pistolShotPose` for both body flip and slide blowback unless they are a revolver or
 * carry a rolling `push` feel (burst pistols), which drive the body with `KickFeel` and keep `pistolShotPose`
 * for the slide alone.
 */
export function usesKickFeel(spec: { family: string; shotMotion?: 'slide' | 'bolt'; kick: KickFeel }): boolean {
  return spec.shotMotion !== 'slide' || spec.family === 'revolver' || spec.kick.pushPerShot > 0;
}

export function fireKick(kick: KickState, feel: KickFeel): void {
  kick.thump = Math.min(feel.thumpMax, kick.thump + feel.thumpPerShot);
  kick.push = Math.min(feel.pushMax, kick.push + feel.pushPerShot);
}

export function stepKick(kick: KickState, feel: KickFeel, dt: number): void {
  kick.thump = Math.max(0, kick.thump - dt * feel.thumpFallPerS);
  kick.push *= Math.exp(-feel.pushEasePerS * dt);
}

export const kickTotal = (kick: Readonly<KickState>): number => kick.thump + kick.push;

const PISTOL_PEAK_S = 0.018;
const PISTOL_SLIDE_HOME_S = 0.075;
const PISTOL_REST_S = 0.15;
const PISTOL_AT_REST = { recoil: 0, slide: 0 };

function pistolReturn(elapsed: number, end: number): number {
  return Math.max(0, (end - elapsed) / (end - PISTOL_PEAK_S)) ** 2;
}

/** The slide closes while the frame is still settling from the shot. Time is in seconds. */
export function pistolShotPose(elapsed: number): Readonly<{ recoil: number; slide: number }> {
  if (elapsed >= PISTOL_REST_S) return PISTOL_AT_REST;
  if (elapsed < PISTOL_PEAK_S) {
    const rise = elapsed / PISTOL_PEAK_S;
    return { recoil: 0.65 + 0.35 * rise, slide: 0.25 + 0.75 * rise };
  }
  return { recoil: pistolReturn(elapsed, PISTOL_REST_S), slide: pistolReturn(elapsed, PISTOL_SLIDE_HOME_S) };
}
