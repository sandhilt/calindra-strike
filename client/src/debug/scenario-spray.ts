import { SPRAY_COOLDOWN_TICKS, SPRAY_RANGE, STANCE, TICK_MS, eyeHeight, isRainbowSpray, sprayPlacement, type CollisionWorld, type Stance } from '@calindra-strike/shared';
import { effectiveBindings, type Bindings } from '../game/bindings.ts';

/** How the explorer colours the sprays it places: the match's random roll, or forced for a look at either paint. */
export type RainbowMode = 'random' | 'always' | 'never';

/** The match's repeat guard (SPRAY_COOLDOWN_TICKS at the 60 Hz tick), in milliseconds. Debug sprays are unlimited, so only this stops a held key flooding. */
export const SPRAY_REPEAT_MS = SPRAY_COOLDOWN_TICKS * TICK_MS;

/** Whether a spray may be placed now, given when the last one landed (null before the first). Lands exactly on the edge, as the match does. */
export function sprayReady(lastMs: number | null, nowMs: number): boolean {
  return lastMs === null || nowMs - lastMs >= SPRAY_REPEAT_MS;
}

/** Whether this spray comes out rainbow. Only the random mode draws a roll, so a forced mode never consumes one. */
export function chooseRainbow(mode: RainbowMode, roll: () => number): boolean {
  if (mode === 'always') return true;
  if (mode === 'never') return false;
  return isRainbowSpray(roll());
}

/** Whether a key or button is the bound spray action. Follows the player's bindings, as the walk keys do. */
export function sprayRequested(code: string, bindings: Bindings): boolean {
  return effectiveBindings(bindings, 'spray').includes(code);
}

/** A standing player's feet and look: the pose a spray is placed from in the match. */
export interface SprayPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  stance: Stance;
}

export interface SprayHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  rainbow: boolean;
}

/** The free camera sits at eye height, so its feet are one standing eye below it. */
export function standingPose(eye: { x: number; y: number; z: number; yaw: number; pitch: number }): SprayPose {
  return { ...eye, y: eye.y - eyeHeight({ stance: STANCE.STAND }), stance: STANCE.STAND };
}

/**
 * Where a spray lands from a pose, the match's own placement (`sprayPlacement`, SPRAY_RANGE).
 * Null when nothing is in reach, and then the roll is not drawn.
 */
export function castSpray(world: Pick<CollisionWorld, 'trace'>, pose: SprayPose, mode: RainbowMode, roll: () => number): SprayHit | null {
  const hit = sprayPlacement(world, pose, SPRAY_RANGE);
  if (!hit) return null;
  return { ...hit, rainbow: chooseRainbow(mode, roll) };
}
