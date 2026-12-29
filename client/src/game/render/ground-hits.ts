// Ground hits: where rain splashes and snow comes to rest, as pure rules and a fixed pool. The view draws them.

import type { RainReach } from '@calindra-strike/shared';

/** Hits land in front of the camera between these distances (units), denser near: the floor shows from about 85 units up. */
export const HIT_NEAR_UNITS = 60;
export const HIT_FAR_UNITS = 420;
/** Half the view across, in radians (about 53 degrees at 16:9 with a 74 degree vertical field). */
export const HIT_HALF_ANGLE = 0.95;
// Tuning values: how often hits land, and how long each lasts (seconds).
export const RAIN_HITS_PER_SECOND = 120;
export const SNOW_RESTS_PER_SECOND = 60;
export const RAIN_HIT_SECONDS = 0.25;
export const CROWN_SECONDS = 0.12;
export const PUDDLE_HIT_SECONDS = 0.4;
export const SNOW_REST_SECONDS = 1;
export const PUFF_SECONDS = 0.3;
/** Soaked ground at or above this share holds standing water: a hit there rings wider and longer. */
export const PUDDLE_SOAK = 0.6;
/** Snow at or above this share is a nevasca: a flake that lands puffs a little. */
export const BLIZZARD_SNOW = 0.8;
/** Hit slots: rain rings and crowns, and snow rests and puffs. Together they stay inside the draw budget (600 to 900). */
export const RAIN_POOL = 480;
export const SNOW_POOL = 300;
const HIT_SEED = 6151;

/** How far a ring has opened: quick at the drop, then slower, 0 at the start and 1 at the end. */
export function ringOpen(age: number, life: number): number {
  const t = Math.min(1, Math.max(0, age / life));
  return 1 - (1 - t) * (1 - t);
}

/** How much of a ring's light is left: full at the drop, gone at the end. */
export function ringFade(age: number, life: number): number {
  return 1 - Math.min(1, Math.max(0, age / life));
}

/** Whether a hit on this height lands in standing water: soaked ground on the floor, not a crate top or a roof. */
export function isPuddle(soaked: number, height: number): boolean {
  return soaked >= PUDDLE_SOAK && height < 1;
}

/** A pool's slots at a share of its budget: half the slots on low, never none. */
export function hitPoolSize(base: number, share: number): number {
  return Math.max(1, Math.round(base * share));
}

/**
 * Writes a spot in front of the camera into `out`: `unitR` (0..1) picks the distance, denser near, and `unitA` the angle
 * across the view. `forward` is the horizontal look direction; a camera looking straight down falls back to -z.
 */
export function hitSpot(origin: { x: number; z: number }, forward: { x: number; z: number }, unitR: number, unitA: number, out: { x: number; z: number }): void {
  const length = Math.hypot(forward.x, forward.z);
  const fx = length > 1e-6 ? forward.x / length : 0;
  const fz = length > 1e-6 ? forward.z / length : -1;
  const distance = HIT_NEAR_UNITS + (HIT_FAR_UNITS - HIT_NEAR_UNITS) * unitR * unitR;
  const turn = (2 * unitA - 1) * HIT_HALF_ANGLE;
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  out.x = origin.x + (fx * c - fz * s) * distance;
  out.z = origin.z + (fx * s + fz * c) * distance;
}

/** Seeded random numbers in [0, 1), the same generator as the falling specks, so a view draws the same hits each run. */
export function hitRandom(seed: number = HIT_SEED): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** A fixed pool of hits in typed arrays: a full pool reuses its oldest slot, and nothing allocates after construction. */
export class HitPool {
  readonly size: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly scale: Float32Array;
  private next = 0;

  constructor(size: number) {
    this.size = size;
    this.x = new Float32Array(size);
    this.y = new Float32Array(size);
    this.z = new Float32Array(size);
    this.age = new Float32Array(size);
    this.life = new Float32Array(size);
    this.scale = new Float32Array(size);
  }

  /** Starts a hit; a life of 0 marks a slot as empty. */
  emit(x: number, y: number, z: number, life: number, scale: number): void {
    const i = this.next;
    this.next = (i + 1) % this.size;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.age[i] = 0;
    this.life[i] = life;
    this.scale[i] = scale;
  }

  /** Ages the live hits, empties those that have run their life, and returns how many are still alive. */
  step(dt: number): number {
    let live = 0;
    for (let i = 0; i < this.size; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) this.life[i] = 0;
      else live++;
    }
    return live;
  }
}
