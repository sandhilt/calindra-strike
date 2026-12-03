import { SPRAY_RAINBOW_CHANCE } from './constants.ts';
import { dirFromAngles } from './math.ts';
import type { CollisionWorld } from './physics.ts';
import { eyeHeight } from './sim.ts';
import type { Stance } from './stance.ts';

/** Whether a spray that landed comes out rainbow, given a roll in [0, 1). The server draws the roll. */
export function isRainbowSpray(roll: number): boolean {
  return roll < SPRAY_RAINBOW_CHANCE;
}

export function sprayPlacement(
  world: Pick<CollisionWorld, 'trace'>,
  s: { x: number; y: number; z: number; yaw: number; pitch: number; stance: Stance },
  range: number,
): { x: number; y: number; z: number; nx: number; ny: number; nz: number } | null {
  const d = dirFromAngles(s.yaw, s.pitch);
  const y = s.y + eyeHeight(s);
  const hit = world.trace(s.x, y, s.z, d.x, d.y, d.z, range);
  if (!hit) return null;
  return { x: s.x + d.x * hit.t, y: y + d.y * hit.t, z: s.z + d.z * hit.t, nx: hit.nx, ny: hit.ny, nz: hit.nz };
}
