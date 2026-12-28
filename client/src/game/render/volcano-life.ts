/**
 * The living volcano's rules, pure so they run under the test runner: the small eruptions' schedule (the same for every
 * player of a match, read from the server clock), the cone the blocks land on, and the launch and swell of the bubbles and
 * the fountain. Look and sound only: nothing here hurts anyone or reaches the server. Every number is a tuning value.
 */

/** The gap between two small eruptions, in ms: 12 to 25 s. */
export const SMALL_ERUPTION_GAP_MIN_MS = 12_000;
export const SMALL_ERUPTION_GAP_SPAN_MS = 13_000;
/** How long a small eruption's puff, glow and blocks stay up (ms). */
export const SMALL_ERUPTION_LIFE_MS = 4_000;
/** The thump is heard within this distance of the crater (units). */
export const SMALL_ERUPTION_HEARD_UNITS = 900;
/** Gravity on the blocks, embers and bubble drops (units per second squared). */
export const LIFE_GRAVITY_UNITS = 900;
/** Beyond this distance from the crater the living volcano stops spawning and draws nothing (units). */
export const VOLCANO_IDLE_UNITS = 1500;

/** Cone of the Vulcão (mirrors `shared/src/maps/forja.ts`): the anvil top, four 24-unit tiers that step in 16 units a tier. */
const ANVIL_TOP_UNITS = 96;
const TIER_UNITS = 24;
const TIER_STEP_UNITS = 16;
const TIER_BASE_HALF_UNITS = 88;
const CRATER_HALF_UNITS = 24;
const TIERS = 4;
/** The lake is a 4-unit lava box on the top tier (`LAVA_THICKNESS_UNITS` in forja.ts). */
const LAKE_TOP_UNITS = ANVIL_TOP_UNITS + TIERS * TIER_UNITS + 4;

/** Where a block lands on the Vulcão at horizontal (x, z): the lake, a tier's top, or the anvil. */
export function coneSurfaceUnits(x: number, z: number): number {
  const reach = Math.max(Math.abs(x), Math.abs(z));
  if (reach <= CRATER_HALF_UNITS) return LAKE_TOP_UNITS;
  if (reach > TIER_BASE_HALF_UNITS) return ANVIL_TOP_UNITS;
  // The tier whose footprint holds the point: the top tier is the smallest, so count the steps it is in from the outside.
  let tier = 0;
  while (tier < TIERS - 1 && reach <= TIER_BASE_HALF_UNITS - (tier + 1) * TIER_STEP_UNITS) tier++;
  return ANVIL_TOP_UNITS + (tier + 1) * TIER_UNITS;
}

/** Unit hash of (seed, k) in 0..1, the same on every client. */
export function unitHash(seed: number, k: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 0x100000000;
}

export interface SmallEruption {
  /** Its place in the match's schedule: a new index is a new eruption. */
  readonly index: number;
  readonly startMs: number;
  readonly ageMs: number;
}

/**
 * The small eruptions of a match. Each gap is drawn from the seed, so every player sees the same ones at the same server
 * time, and a late joiner finds the schedule where it is. `at` is the eruption whose puff is still up, or null.
 */
export class SmallEruptions {
  readonly seed: number;
  private readonly starts: number[] = [];

  constructor(seed: number) {
    this.seed = seed;
  }

  private startOf(k: number): number {
    while (this.starts.length <= k) {
      const index = this.starts.length;
      const previous = index === 0 ? 0 : this.starts[index - 1];
      const gap = SMALL_ERUPTION_GAP_MIN_MS + Math.floor(unitHash(this.seed, index) * SMALL_ERUPTION_GAP_SPAN_MS);
      this.starts.push(previous + gap);
    }
    return this.starts[k];
  }

  at(nowMs: number): SmallEruption | null {
    if (this.startOf(0) > nowMs) return null;
    let index = 0;
    while (this.startOf(index + 1) <= nowMs) index++;
    const ageMs = nowMs - this.starts[index];
    return ageMs < SMALL_ERUPTION_LIFE_MS ? { index, startMs: this.starts[index], ageMs } : null;
  }
}

/** The glow of a small eruption, 0..1: a short flare at the crater that dies in under a second. */
export const SMALL_GLOW_MS = 900;
export function smallGlowShare(ageMs: number): number {
  return ageMs < 0 || ageMs >= SMALL_GLOW_MS ? 0 : 1 - ageMs / SMALL_GLOW_MS;
}

/** Launch speed (units per second) that carries a block straight up to `apexUnits`. */
export function apexSpeedUnits(apexUnits: number): number {
  return Math.sqrt(2 * LIFE_GRAVITY_UNITS * apexUnits);
}

/**
 * Horizontal speed that lands a fountain block `distanceUnits` away at `angle` (radians). The flight is the climb to the
 * apex plus a fall of about `fallUnits` back to the cone, so it lands on the rock rather than off the map.
 */
export function fountainVelocity(apexUnits: number, distanceUnits: number, angle: number, fallUnits = 60): { vx: number; vy: number; vz: number } {
  const vy = apexSpeedUnits(apexUnits);
  const flight = vy / LIFE_GRAVITY_UNITS + Math.sqrt((2 * (apexUnits + fallUnits)) / LIFE_GRAVITY_UNITS);
  const speed = distanceUnits / flight;
  return { vx: Math.cos(angle) * speed, vy, vz: Math.sin(angle) * speed };
}

/** The glow share of a bubble's swell: rises over its life, bursts at the end. 0..1. */
export function swellShare(ageMs: number, lifeMs: number): number {
  if (ageMs <= 0 || lifeMs <= 0) return 0;
  const t = Math.min(1, ageMs / lifeMs);
  return t * t * (3 - 2 * t);
}

/** Whether the volcano is near enough to spawn and draw, from the camera's distance to the crater. */
export function volcanoNear(distanceUnits: number): boolean {
  return distanceUnits <= VOLCANO_IDLE_UNITS;
}

/** A bubble stretches as it swells: its dome goes from a low cap to a tall one, as a share of its radius (0..1, the lake's rule). */
export function bubbleStretchShare(life: number): number {
  return 0.3 + 0.7 * clampUnit(life);
}

/** How much brighter a bubble glows as it swells, 1 at birth to `BUBBLE_GLOW_PEAK` as it bursts (tuning value). */
export const BUBBLE_GLOW_PEAK = 1.6;
export function bubbleGlow(life: number): number {
  const t = clampUnit(life);
  return 1 + (BUBBLE_GLOW_PEAK - 1) * t * t * t;
}

/** The colour of a fountain drop at `life` (0 at the vent, 1 when it has cooled and is falling): white-yellow, then dark red. */
const SPRAY_HOT = [1, 0.95, 0.6] as const;
const SPRAY_COOL = [0.35, 0.04, 0.02] as const;
export function sprayRgb(life: number): [number, number, number] {
  const t = clampUnit(life);
  const k = (c: number) => SPRAY_HOT[c] + (SPRAY_COOL[c] - SPRAY_HOT[c]) * t;
  return [k(0), k(1), k(2)];
}

/** Trail specks a second from each block still in the air (tuning value). */
export const TRAIL_PER_S = 30;
/** How long a trail speck glows (seconds). */
export const TRAIL_LIFE_S = 0.35;

function clampUnit(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Expected embers a second: a steady trickle, thicker in the brasas climate (`level` 0..1, the weather's embers). */
export const EMBER_BASE_PER_S = 5;
export const EMBER_BRASAS_PER_S = 24;
export function emberRatePerSecond(level: number, share: number): number {
  return share * (EMBER_BASE_PER_S + EMBER_BRASAS_PER_S * Math.min(1, Math.max(0, level)));
}
