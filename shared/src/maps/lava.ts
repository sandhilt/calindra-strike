import { LAVA_FEET_TOLERANCE_UNITS, LAVA_MARGIN_UNITS } from '../constants.ts';
import type { MapDef } from './types.ts';

/** The footprint and the height band of one lava box. */
interface Pool {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  bottomY: number;
  topY: number;
}

const poolsByMap = new WeakMap<MapDef, readonly Pool[]>();

function poolsOf(map: MapDef): readonly Pool[] {
  const cached = poolsByMap.get(map);
  if (cached) return cached;
  const pools = map.boxes
    .filter((box) => box.mat === 'lava')
    .map((box) => ({
      minX: box.min.x,
      maxX: box.max.x,
      minZ: box.min.z,
      maxZ: box.max.z,
      bottomY: box.min.y,
      topY: box.max.y,
    }));
  poolsByMap.set(map, pools);
  return pools;
}

/**
 * Feet at (x, feetY, z) stand in lava: over a lava box's footprint and below its top. Lava is not solid, so a player
 * walking on it has feet at the floor under it, below the top; a jump that clears the top is safe.
 */
export function lavaAt(map: MapDef, x: number, feetY: number, z: number): boolean {
  return lavaWithin(map, x, feetY, z, 0);
}

/** As `lavaAt`, with each footprint grown by `marginUnits`: keeps nav nodes, edges and bot goals off a pool's edge. */
export function lavaWithin(map: MapDef, x: number, feetY: number, z: number, marginUnits: number): boolean {
  for (const pool of poolsOf(map)) {
    if (x < pool.minX - marginUnits || x > pool.maxX + marginUnits) continue;
    if (z < pool.minZ - marginUnits || z > pool.maxZ + marginUnits) continue;
    if (feetY >= pool.bottomY - LAVA_FEET_TOLERANCE_UNITS && feetY < pool.topY) return true;
  }
  return false;
}

/**
 * A landing or spot at (x, z) whose footprint, grown by the margin, touches lava at any height. A glider lands on
 * whatever is under it, so the height does not matter for a drop point.
 */
export function overLava(map: MapDef, x: number, z: number, marginUnits = LAVA_MARGIN_UNITS): boolean {
  return poolsOf(map).some(
    (pool) => x >= pool.minX - marginUnits && x <= pool.maxX + marginUnits && z >= pool.minZ - marginUnits && z <= pool.maxZ + marginUnits,
  );
}
