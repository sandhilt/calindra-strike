import type { Box, MapDef } from '@calindra-strike/shared';

/** Side of a cell of the rain reach grid, in units: small enough for the edge of an awning, cheap for a whole map. */
export const RAIN_CELL_UNITS = 8;
/** Seconds of full rain that take dry ground to soaked, and that soaked ground takes to dry (tuning values). */
export const SOAK_SECONDS = 12;
export const DRY_SECONDS = 45;

/** Height of the highest thing over each cell of the map: rain reaches that height and nothing below it. */
export interface RainReach {
  readonly minX: number;
  readonly minZ: number;
  readonly columns: number;
  readonly rows: number;
  /** The map's own far edges: a point past them is off the map, even inside the last cell. */
  readonly maxX: number;
  readonly maxZ: number;
  /** Row by row along z, in units. */
  readonly heights: Float32Array;
}

/**
 * Looks straight down on the map once. A cell belongs to a box when the box overlaps it at all, so a roof narrower
 * than a cell still stops the rain, and a cell that a box only touches on its edge (its far side on a whole cell) is left
 * open. Boxes that the rain cannot see (invisible or clip-only) do not count.
 */
export function rainReach(boxes: readonly Box[], bounds: MapDef['bounds']): RainReach {
  const { minX, minZ } = bounds;
  const columns = Math.max(1, Math.ceil((bounds.maxX - minX) / RAIN_CELL_UNITS));
  const rows = Math.max(1, Math.ceil((bounds.maxZ - minZ) / RAIN_CELL_UNITS));
  const heights = new Float32Array(columns * rows);
  const cellStart = (edge: number, origin: number) => Math.max(0, Math.floor((edge - origin) / RAIN_CELL_UNITS));
  const cellEnd = (edge: number, origin: number, count: number) => Math.min(count, Math.ceil((edge - origin) / RAIN_CELL_UNITS));
  for (const box of boxes) {
    if (!box.visible || box.mat === 'clip') continue;
    const columnEnd = cellEnd(box.max.x, minX, columns);
    const rowEnd = cellEnd(box.max.z, minZ, rows);
    for (let row = cellStart(box.min.z, minZ); row < rowEnd; row++) {
      for (let column = cellStart(box.min.x, minX); column < columnEnd; column++) {
        const cell = row * columns + column;
        heights[cell] = Math.max(heights[cell], box.max.y);
      }
    }
  }
  return { minX, minZ, columns, rows, maxX: bounds.maxX, maxZ: bounds.maxZ, heights };
}

/** A point of a rain streak, lifted onto the highest surface under it, so no streak runs through a roof. */
export function clearOfSurface(reach: RainReach, x: number, y: number, z: number): number {
  return Math.max(y, surfaceHeight(reach, x, z));
}

/** The rain surfaces are needed only by a tier that shows rain or snow on them, so performance builds no grid. */
export function needsRainReach(tier: { readonly wetGround: boolean; readonly groundHits: number; readonly weatherParticles: number }): boolean {
  return tier.wetGround || tier.groundHits > 0 || tier.weatherParticles > 0;
}

/** Seconds of falling snow that build a full cover, and seconds a full cover takes to melt in still, cold air (tuning values). */
export const SNOW_GATHER_SECONDS = 40;
export const SNOW_MELT_SECONDS = 150;

/**
 * How deep the snow lies on the open ground (0 bare, 1 full cover). It gathers toward the snow that falls and melts
 * slowly once it stops; rain and heat melt it faster (a rate of 1 in still cold air, 3 with full rain, 4 with full heat).
 */
export function stepSnowCover(cover: number, snow: number, rain: number, heat: number, dt: number): number {
  const target = Math.min(1, Math.max(0, snow));
  if (cover < target) return Math.min(target, cover + dt / SNOW_GATHER_SECONDS);
  const melt = 1 + 2 * Math.min(1, Math.max(0, rain)) + 3 * Math.min(1, Math.max(0, heat));
  return Math.max(target, cover - (dt * melt) / SNOW_MELT_SECONDS);
}

/** The height of the surface the rain meets over a point: the highest box under the sky there, 0 off the map. */
export function surfaceHeight(reach: RainReach, x: number, z: number): number {
  const column = Math.floor((x - reach.minX) / RAIN_CELL_UNITS);
  const row = Math.floor((z - reach.minZ) / RAIN_CELL_UNITS);
  if (x < reach.minX || z < reach.minZ || x > reach.maxX || z > reach.maxZ) return 0;
  if (column < 0 || row < 0 || column >= reach.columns || row >= reach.rows) return 0;
  return reach.heights[row * reach.columns + column];
}

/** How wet the open ground is (0 dry, 1 soaked) after `dt` seconds of `rain` (0..1). A drizzle still soaks it, only less. */
export function stepWetness(wetness: number, rain: number, dt: number): number {
  const target = Math.sqrt(Math.min(1, Math.max(0, rain)));
  if (wetness < target) return Math.min(target, wetness + dt / SOAK_SECONDS);
  return Math.max(target, wetness - dt / DRY_SECONDS);
}
