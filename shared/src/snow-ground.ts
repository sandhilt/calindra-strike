import { WEATHER_SLOT_MS } from './constants.ts';
import { isBrandMat } from './maps/brands.ts';
import type { Box, MapDef, Mat } from './maps/types.ts';
import { createWeatherCycle, createWeatherMix, WEATHERS, WEATHER_POOLS, weatherAt, weatherMix } from './weather.ts';

/** Side of a cell of the rain reach grid, in units: small enough for the edge of an awning, cheap for a whole map. */
export const RAIN_CELL_UNITS = 8;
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
  /** The highest surface is lit or transparent and the shader leaves it bare. */
  readonly snowBlocked: Uint8Array;
}

// WetGround skips self-lit and transparent materials. They can still shelter the floor below.
const BARE_MATERIALS: ReadonlySet<Mat> = new Set([
  'lime', 'lamp', 'glow', 'glass', 'screen', 'phoneScreen', 'eitri', 'logo', 'water', 'ice', 'lava',
]);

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
  const snowBlocked = new Uint8Array(heights.length);
  const cellStart = (edge: number, origin: number) => Math.max(0, Math.floor((edge - origin) / RAIN_CELL_UNITS));
  const cellEnd = (edge: number, origin: number, count: number) => Math.min(count, Math.ceil((edge - origin) / RAIN_CELL_UNITS));
  for (const box of boxes) {
    if (!box.visible || box.mat === 'clip') continue;
    const height = Math.fround(box.max.y);
    const bare = Number(BARE_MATERIALS.has(box.mat) || isBrandMat(box.mat));
    const columnEnd = cellEnd(box.max.x, minX, columns);
    const rowEnd = cellEnd(box.max.z, minZ, rows);
    for (let row = cellStart(box.min.z, minZ); row < rowEnd; row++) {
      for (let column = cellStart(box.min.x, minX); column < columnEnd; column++) {
        const cell = row * columns + column;
        if (height > heights[cell]) {
          heights[cell] = height;
          snowBlocked[cell] = bare;
        } else if (height === heights[cell] && bare) {
          snowBlocked[cell] = bare;
        }
      }
    }
  }
  return { minX, minZ, columns, rows, maxX: bounds.maxX, maxZ: bounds.maxZ, heights, snowBlocked };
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

/** The drift height where a thin or full patch starts, and the width of its soft edge. */
export const SNOW_LINE_THIN = 0.8;
export const SNOW_LINE_FULL = 0.4;
export const SNOW_EDGE = 0.26;

const SECONDS_PER_SLOT = WEATHER_SLOT_MS / 1000;
const COVER_CACHE_LIMIT = 8;
const coverCache = new Map<string, Float64Array>();
const snowyPools = new Set(Object.entries(WEATHER_POOLS)
  .filter(([, climates]) => climates.some((id) => WEATHERS[id].snow > 0))
  .map(([pool]) => pool));

function slotCover(pool: NonNullable<MapDef['weather']>, slot: number, seed: number): Float64Array {
  const values = new Float64Array(SECONDS_PER_SLOT);
  const cycle = createWeatherCycle();
  const levels = createWeatherMix();
  const start = slot * SECONDS_PER_SLOT;
  // One complete slot settles every starting cover to the same target. Even the slowest melt has
  // 151 samples at the constant climate (including the start of its blend) to travel the full range.
  const anchor = Math.max(0, start - 2 * SECONDS_PER_SLOT);
  let cover = 0;
  for (let second = anchor; second < start + SECONDS_PER_SLOT; second++) {
    if (second >= start) values[second - start] = cover;
    weatherMix(weatherAt(second * 1000, pool, cycle, seed), levels);
    cover = stepSnowCover(cover, levels.snow, levels.rain, levels.heat, 1);
  }
  return values;
}

/** Snow held on whole server seconds. Slots are computed independently so replay and late joins see the same cover. */
export function snowCoverAt(map: MapDef, serverMs: number, seed: number): number {
  const pool = map.weather;
  if (!pool || serverMs < 0 || !snowyPools.has(pool)) return 0;
  const second = Math.floor(serverMs / 1000);
  const slot = Math.floor(second / SECONDS_PER_SLOT);
  const key = `${pool}/${seed}/${slot}`;
  let values = coverCache.get(key);
  if (!values) {
    values = slotCover(pool, slot, seed);
    if (coverCache.size >= COVER_CACHE_LIMIT) coverCache.delete(coverCache.keys().next().value ?? key);
    coverCache.set(key, values);
  }
  return values[second - slot * SECONDS_PER_SLOT];
}

const fract = (n: number): number => n - Math.floor(n);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (t: number): number => t * t * (3 - 2 * t);
const f32 = Math.fround;

/** Match the shader's single-precision hash, whose final fract amplifies rounding differences. */
function wetHash(x: number, z: number): number {
  const u = fract(f32(x * f32(0.1031)));
  const v = fract(f32(z * f32(0.1031)));
  const p = f32(v + f32(33.33));
  const q = f32(u + f32(33.33));
  const offset = f32(f32(f32(u * p) + f32(v * q)) + f32(u * q));
  const a = f32(u + offset);
  const b = f32(v + offset);
  return fract(f32(f32(a + b) * a));
}

function wetNoise(x: number, z: number, scale: number, offset = 0): number {
  x = f32(f32(f32(x) * f32(scale)) + f32(offset));
  z = f32(f32(f32(z) * f32(scale)) + f32(offset));
  const i = Math.floor(x);
  const j = Math.floor(z);
  return mix(
    mix(wetHash(i, j), wetHash(i + 1, j), smooth(x - i)),
    mix(wetHash(i, j + 1), wetHash(i + 1, j + 1), smooth(x - i)),
    smooth(z - j),
  );
}

/** The three noise scales used for drifts in wet-ground.ts. */
export function snowDrift(x: number, z: number): number {
  return wetNoise(x, z, 0.013) * 0.4 + wetNoise(x, z, 0.047, 3.1) * 0.35 + wetNoise(x, z, 0.21, 9.7) * 0.25;
}

function openCell(reach: RainReach, column: number, row: number, y: number): number {
  // WetGround's reach texture clamps to the edge.
  const x = Math.max(0, Math.min(reach.columns - 1, column));
  const z = Math.max(0, Math.min(reach.rows - 1, row));
  return Number(reach.heights[z * reach.columns + x] <= y + 2);
}

/** Slip on the clearly visible part of a drift, at the top of an exposed ground cell. */
export function snowLies(reach: RainReach, cover: number, x: number, y: number, z: number): boolean {
  if (cover < 0.1 || x < reach.minX || x >= reach.maxX || z < reach.minZ || z >= reach.maxZ) return false;
  const column = (x - reach.minX) / RAIN_CELL_UNITS;
  const row = (z - reach.minZ) / RAIN_CELL_UNITS;
  const cell = Math.floor(row) * reach.columns + Math.floor(column);
  if (reach.snowBlocked[cell] || Math.abs(y - reach.heights[cell]) > 0.25) return false;

  const u = column - 0.5;
  const v = row - 0.5;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const sky = mix(
    mix(openCell(reach, i, j, y), openCell(reach, i + 1, j, y), u - i),
    mix(openCell(reach, i, j + 1, y), openCell(reach, i + 1, j + 1, y), u - i),
    v - j,
  );
  const open = smooth(Math.max(0, Math.min(1, (sky - 0.5) / 0.45)));
  if (open < 0.5) return false;

  const edge = (snowDrift(x, z) - mix(SNOW_LINE_THIN, SNOW_LINE_FULL, cover)) / SNOW_EDGE;
  if (edge < 0.5) return false;
  const grain = 0.82 + 0.18 * wetNoise(x, z, 0.9);
  return Math.min(1, cover * 5) * open * grain * smooth(Math.min(1, edge)) >= 0.5;
}
