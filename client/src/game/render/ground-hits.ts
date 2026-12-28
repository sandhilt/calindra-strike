// Ground hits: where rain splashes and snow comes to rest, as pure rules and a fixed pool. The view draws them.

import type { RainReach } from './rain-wet.ts';

// Tuning values: how often hits land within HIT_RADIUS_UNITS of the camera, and how long each lasts (seconds).
export const HIT_RADIUS_UNITS = 26;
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

  /** Ages the live hits and empties those that have run their life. */
  step(dt: number): void {
    for (let i = 0; i < this.size; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) this.life[i] = 0;
    }
  }
}
