import { LAVA_BATCH_TICKS, LAVA_DAMAGE_PER_SECOND, TICK_MS } from './constants.ts';
import { lavaAt } from './maps/lava.ts';
import type { MapDef } from './maps/types.ts';

/** Health one batch of lava takes: the damage per second over LAVA_BATCH_TICKS ticks. */
export function lavaBatchDamage(): number {
  return (LAVA_DAMAGE_PER_SECOND * LAVA_BATCH_TICKS * TICK_MS) / 1000;
}

/**
 * Whether lava burns this player now. A player in the air is never burned (a jump over the rock is safe), and a
 * shielded one (respawn protection, a lift cab) is not hurt either.
 */
export function burnsInLava(map: MapDef, s: { x: number; y: number; z: number; dropping: boolean }, shielded: boolean): boolean {
  return !shielded && !s.dropping && lavaAt(map, s.x, s.y, s.z);
}
