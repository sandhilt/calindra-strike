import { SPAWN_EXPOSURE_PENALTY_UNITS, SPAWN_EXPOSURE_RANGE_UNITS } from './constants.ts';
import type { Vec3 } from './math.ts';

export function spawnScore<Enemy extends Vec3>(
  landingEye: Vec3,
  enemies: readonly Enemy[],
  hasClearLine: (eye: Vec3, enemy: Enemy) => boolean,
): number {
  let nearest = Infinity;
  let exposed = 0;
  for (const enemy of enemies) {
    const distance = Math.hypot(enemy.x - landingEye.x, enemy.z - landingEye.z);
    nearest = Math.min(nearest, distance);
    if (distance <= SPAWN_EXPOSURE_RANGE_UNITS && hasClearLine(landingEye, enemy)) exposed++;
  }
  return nearest - exposed * SPAWN_EXPOSURE_PENALTY_UNITS;
}
