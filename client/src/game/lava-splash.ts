/**
 * Where a round meets lava, and the shape of the splash it throws. Pure: no three import, so the rules run under node:test.
 *
 * Lava is not solid: a round flies over the pools and the flood's sheet, and the collision trace never stops there. So the
 * client asks here which lava the round enters first (the splash goes there), and whether the round ends in lava (then the
 * impact at its end, the bullet hole and the dust, is left out). Look and sound only: nothing here reaches the server.
 */
import { LIFE_GRAVITY_UNITS } from './render/volcano-life.ts';

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A lava box as the rules read it: its footprint and its height band. */
export interface LavaBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The part of a map the rules read: its boxes, by material. */
export interface LavaSource {
  readonly boxes: readonly { readonly mat: string; readonly min: Vec3; readonly max: Vec3 }[];
}

const boxesByMap = new WeakMap<LavaSource, readonly LavaBox[]>();

/** The lava boxes of a map, in map order, memoised per map. */
export function lavaBoxesOf(map: LavaSource): readonly LavaBox[] {
  const cached = boxesByMap.get(map);
  if (cached) return cached;
  const boxes = map.boxes
    .filter((box) => box.mat === 'lava')
    .map((box) => ({ minX: box.min.x, maxX: box.max.x, minY: box.min.y, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z }));
  boxesByMap.set(map, boxes);
  return boxes;
}

/** A direction component this small is parallel to its slab. */
const PARALLEL = 1e-9;
/** An impact this close to a box's edge still counts as in it: the wall's point comes back from the trace with rounding. */
const IMPACT_SLACK_UNITS = 0.5;

/**
 * The distance along `dir` at which the ray from `from` enters `box`, if that is within `reach`. Null when it misses, or
 * starts inside: a round fired from inside a pool does not splash at its own muzzle.
 */
export function lavaEntry(box: LavaBox, from: Vec3, dir: Vec3, reach: number): number | null {
  let enter = 0;
  let leave = reach;
  const axes = [
    [from.x, dir.x, box.minX, box.maxX],
    [from.y, dir.y, box.minY, box.maxY],
    [from.z, dir.z, box.minZ, box.maxZ],
  ] as const;
  for (const [start, step, lo, hi] of axes) {
    if (Math.abs(step) < PARALLEL) {
      if (start < lo || start > hi) return null;
      continue;
    }
    const a = (lo - start) / step;
    const b = (hi - start) / step;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter > leave) return null;
  }
  return enter > 0 ? enter : null;
}

export interface LavaHit {
  /** Distance along the round where it first meets lava. */
  readonly t: number;
  readonly at: Vec3;
  /** A pool it enters, or the flood sheet where the round ends on the floor. */
  readonly kind: 'pool' | 'flood';
}

/**
 * The lava a round meets first. `floodAtEnd` says the round ends on the floor inside the flood's front (the caller checks
 * the floor and the front); the flood then counts as met at the end, and a pool entered before that comes first.
 */
export function firstLavaHit(boxes: readonly LavaBox[], from: Vec3, dir: Vec3, reach: number, floodAtEnd: boolean): LavaHit | null {
  let best: LavaHit | null = null;
  for (const box of boxes) {
    const t = lavaEntry(box, from, dir, reach);
    if (t !== null && (best === null || t < best.t)) best = { t, at: pointAt(from, dir, t), kind: 'pool' };
  }
  if (floodAtEnd && (best === null || reach < best.t)) best = { t: reach, at: pointAt(from, dir, reach), kind: 'flood' };
  return best;
}

function pointAt(from: Vec3, dir: Vec3, t: number): Vec3 {
  return { x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t };
}

/** Whether a round's end is lava: on the flood's floor, or inside a pool's footprint and height band. */
export function impactInLava(boxes: readonly LavaBox[], at: Vec3, floodAtEnd: boolean): boolean {
  if (floodAtEnd) return true;
  return boxes.some(
    (box) =>
      at.x >= box.minX - IMPACT_SLACK_UNITS && at.x <= box.maxX + IMPACT_SLACK_UNITS
      && at.z >= box.minZ - IMPACT_SLACK_UNITS && at.z <= box.maxZ + IMPACT_SLACK_UNITS
      && at.y >= box.minY - IMPACT_SLACK_UNITS && at.y <= box.maxY + IMPACT_SLACK_UNITS,
  );
}

/** Drops a full-share splash throws, and how high and how far they go (tuning values, units). */
export const SPLASH_DROPS = 14;
export const SPLASH_APEX_UNITS = [10, 30] as const;
export const SPLASH_REACH_UNITS = [6, 26] as const;
/** The splash starts this far above the lava, so its drops clear the surface (units). */
export const SPLASH_LIFT_UNITS = 1;
/** The glow where the round went in lasts this long, seconds (tuning value). */
export const SPLASH_GLOW_SECONDS = 0.35;
/** Splashes one round may throw: a shotgun's pellets over one pool make a few, not one each (tuning value). */
export const SPLASHES_PER_ROUND = 2;
/** Two plops closer than this are one, seconds (tuning value). */
export const LAVA_PLOP_GAP_SECONDS = 0.08;

/** Drops a splash throws at a tier's share (0 to 1), rounded. */
export function splashDropCount(share: number): number {
  return Math.round(SPLASH_DROPS * Math.min(1, Math.max(0, share)));
}

export interface SplashDrop {
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  /** Seconds in the air: up and back down to the lava's level. */
  readonly life: number;
}

/** A drop thrown up to `apex` units and `reach` units out on `angle`. Its arc ends on the level it left, so it lands where it began. */
export function splashDrop(apex: number, reach: number, angle: number): SplashDrop {
  const vy = Math.sqrt(2 * LIFE_GRAVITY_UNITS * apex);
  const life = (2 * vy) / LIFE_GRAVITY_UNITS;
  const speed = reach / life;
  return { vx: Math.cos(angle) * speed, vy, vz: Math.sin(angle) * speed, life };
}

/** The drops of one splash at the tier's share. `random` is uniform in 0..1. */
export function splashDrops(share: number, random: () => number): SplashDrop[] {
  const drops: SplashDrop[] = [];
  for (let i = 0; i < splashDropCount(share); i++) {
    drops.push(splashDrop(lerp(SPLASH_APEX_UNITS, random()), lerp(SPLASH_REACH_UNITS, random()), random() * 2 * Math.PI));
  }
  return drops;
}

function lerp(range: readonly [number, number], t: number): number {
  return range[0] + (range[1] - range[0]) * t;
}

/** The glow's share at `ageSeconds`: full where the round went in, gone after SPLASH_GLOW_SECONDS. */
export function splashGlowShare(ageSeconds: number): number {
  return ageSeconds < 0 || ageSeconds >= SPLASH_GLOW_SECONDS ? 0 : 1 - ageSeconds / SPLASH_GLOW_SECONDS;
}

/** The drop's colour at `life` 0..1 (0 as it leaves the lava, 1 as it lands): white-yellow, cooling to dark red. The fountain's ramp, `sprayRgb`. */
const HOT = [1, 0.95, 0.6] as const;
const COOL = [0.35, 0.04, 0.02] as const;
export function moltenRgb(life: number, out: Float32Array, at: number): void {
  const t = Math.min(1, Math.max(0, life));
  for (let c = 0; c < 3; c++) out[at + c] = HOT[c] + (COOL[c] - HOT[c]) * t;
}
