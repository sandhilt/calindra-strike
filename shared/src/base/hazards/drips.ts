import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';
import type { BarrierBox } from '../barriers.ts';
import type { DripArea } from '../../maps/base/hazards.ts';
import type { RadSource } from './radiation.ts';
import { DRIP_PUDDLE_SECONDS, dripLevel } from './radiation.ts';

/* Radioactive drips from the ceiling underground (regras 3.4). The server owns them for everybody: each person on foot below
   DRIP_DEPTH_UNITS has a timer, and a drop lands near them. A drop falls under gravity, passes a person and hits them, or
   lands and leaves a puddle that fades. Every number is the preview's (`dripTick` in `retomada/preview/base3d.html`). */

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** A person below this height is underground, and the drips come for them. */
export const DRIP_DEPTH_UNITS = -150;
/** The first drop comes this long after a person goes down, then one every 0.9 to 3.5 s. */
export const DRIP_FIRST_TICKS = ticks(2);
export const DRIP_GAP_MIN_TICKS = ticks(0.9);
export const DRIP_GAP_SPREAD_TICKS = ticks(2.6);
/** Spots tried for one drop: each lies 30 to 360 units from the person. */
export const DRIP_SPOT_TRIES = 12;
export const DRIP_REACH_MIN_UNITS = 30;
export const DRIP_REACH_SPREAD_UNITS = 330;
/** A drop starts this far above its floor, or less in the mine's outer tunnels. */
export const DRIP_CEILING_UNITS = 152;
export const DRIP_CEILING_MINE_EDGE_UNITS = 124;
/** The mine's outer tunnels lie beyond these horizontal distances from the centre (preview 772 and 346, times K). */
export const MINE_EDGE_X_UNITS = 1080.8;
export const MINE_EDGE_Z_UNITS = 484.4;
export const MINE_FLOOR_Y = -860;
/** A drop falls at this acceleration (units/s²). */
export const DRIP_GRAVITY_UNITS_S2 = 520;
/** A drop hits a person within this distance across, and this far above their feet. */
export const DRIP_HIT_RADIUS_UNITS = 17;
export const DRIP_HIT_HEIGHT_UNITS = 68;
/** Each hit adds this dose, in percent, and the dose stops at the cap. */
export const DRIP_DOSE = 7;
export const DRIP_DOSE_CAP = 99;
/** Drops falling at once, and puddles kept at once. */
export const DRIP_FALLING_MAX = 5;
export const DRIP_PUDDLES_MAX = 12;
/** A drop lands when it is this close to its floor. */
const LANDING_BAND_UNITS = 2;
/** A spot is refused when a solid stands within this height above the floor (preview `q.b < y + 150`). */
export const DRIP_CLEAR_UNITS = 148;
/** A puddle reaches this far (preview 105). */
export const DRIP_PUDDLE_RADIUS_UNITS = 105;

const DRIP_PUDDLE_TICKS = ticks(DRIP_PUDDLE_SECONDS);
const GRAVITY_PER_TICK2 = DRIP_GRAVITY_UNITS_S2 / (TICK_RATE * TICK_RATE);

/** One drop, from its release. Its height and landing follow from `age` alone, so the wire needs no more. */
export interface Drip {
  readonly x: number;
  readonly z: number;
  /** The floor it lands on. */
  readonly floor: number;
  /** The height it is released from. */
  readonly fromY: number;
  /** Ticks since release. */
  readonly age: number;
}

/** A person the drops can hit: on foot and alive. */
export interface DripPerson extends Vec3 {
  readonly id: number;
}

/** The drop's height after `age` ticks: the preview's steps, speed first (v += g dt), then height (y -= v dt). */
export function dropHeight(drip: Pick<Drip, 'fromY' | 'age'>): number {
  return drip.fromY - (GRAVITY_PER_TICK2 * drip.age * (drip.age + 1)) / 2;
}

/** The age at which a drop released from `fromY` reaches its landing band above `floor`. */
export function landingAge(fromY: number, floor: number): number {
  let age = 0;
  while (fromY - (GRAVITY_PER_TICK2 * age * (age + 1)) / 2 > floor + LANDING_BAND_UNITS) age++;
  return age;
}

/** The ceiling a drop falls from above `floor` at this point: lower in the mine's outer tunnels. */
export function dripCeiling(floor: number, x: number, z: number): number {
  const outer = Math.abs(x) > MINE_EDGE_X_UNITS || Math.abs(z) > MINE_EDGE_Z_UNITS;
  return floor === MINE_FLOOR_Y && outer ? DRIP_CEILING_MINE_EDGE_UNITS : DRIP_CEILING_UNITS;
}

/** The floor among `areas` nearest to a height: the level a person below stands on. */
export function nearestFloor(areas: readonly DripArea[], y: number): number | null {
  let best: number | null = null;
  for (const area of areas) {
    if (best === null || Math.abs(area.floor - y) < Math.abs(best - y)) best = area.floor;
  }
  return best;
}

/** Whether a point lies inside a box, seen from above. */
export const inBox = (box: BarrierBox, x: number, z: number): boolean =>
  x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;

/** Whether a point on `floor` is in one of the floor's areas and in none of its holes: a drop lands only on a level area. */
export function inDripArea(areas: readonly DripArea[], floor: number, x: number, z: number): boolean {
  return areas.some((area) => area.floor === floor
    && area.boxes.some((b) => inBox(b, x, z))
    && !area.holes.some((h) => inBox(h, x, z)));
}

/**
 * A spot for a drop near a person: up to `DRIP_SPOT_TRIES` random bearings and reaches, the first that is on a level area
 * and not under a solid. `random` is the round's source. Null when no try works.
 */
export function pickDripSpot(
  random: () => number,
  person: Vec3,
  areas: readonly DripArea[],
  blockedAbove: (at: Vec3, units: number) => boolean,
): { readonly x: number; readonly z: number; readonly floor: number } | null {
  const floor = nearestFloor(areas, person.y);
  if (floor === null) return null;
  for (let i = 0; i < DRIP_SPOT_TRIES; i++) {
    const bearing = random() * 2 * Math.PI;
    const reach = DRIP_REACH_MIN_UNITS + random() * DRIP_REACH_SPREAD_UNITS;
    const x = person.x + Math.cos(bearing) * reach;
    const z = person.z + Math.sin(bearing) * reach;
    if (!inDripArea(areas, floor, x, z)) continue;
    if (blockedAbove({ x, y: floor + LANDING_BAND_UNITS, z }, DRIP_CLEAR_UNITS)) continue;
    return { x, z, floor };
  }
  return null;
}

export interface DripStep {
  /** The drops still standing after this tick: falling, and puddles not yet faded. */
  readonly drips: readonly Drip[];
  /** Persons hit this tick, one entry per hit. */
  readonly hits: readonly number[];
  /** Drops that landed this tick. */
  readonly landed: readonly Drip[];
}

/** Whether a falling drop passes a person this tick. */
function hits(drip: Drip, height: number, people: readonly DripPerson[]): number | null {
  for (const person of people) {
    if (Math.hypot(person.x - drip.x, person.z - drip.z) >= DRIP_HIT_RADIUS_UNITS) continue;
    if (height < person.y || height >= person.y + DRIP_HIT_HEIGHT_UNITS) continue;
    return person.id;
  }
  return null;
}

/**
 * One tick of every drop. A drop that passes a person hits the first of them and is gone; one that reaches its floor lands,
 * and a puddle fades 24 s later. Puddles past `DRIP_PUDDLES_MAX` drop out oldest first. Pure: the people come in.
 */
export function stepDrips(drips: readonly Drip[], people: readonly DripPerson[]): DripStep {
  const kept: Drip[] = [];
  const hit: number[] = [];
  const landed: Drip[] = [];
  for (const drip of drips) {
    const aged: Drip = { ...drip, age: drip.age + 1 };
    const landing = landingAge(aged.fromY, aged.floor);
    if (aged.age <= landing) {
      const target = hits(aged, dropHeight(aged), people);
      if (target !== null) {
        hit.push(target);
        continue;
      }
      if (aged.age === landing) landed.push(aged);
    } else if (aged.age - landing >= DRIP_PUDDLE_TICKS) {
      continue;
    }
    kept.push(aged);
  }
  const standing = [...kept];
  let excess = standing.filter(isPuddle).length - DRIP_PUDDLES_MAX;
  for (let i = 0; excess > 0 && i < standing.length; i++) {
    if (!isPuddle(standing[i])) continue;
    standing.splice(i, 1);
    i--;
    excess--;
  }
  return { drips: standing, hits: hit, landed };
}

/** Whether a drop has landed: its puddle is down, or fading. */
export function isPuddle(drip: Drip): boolean {
  return drip.age >= landingAge(drip.fromY, drip.floor);
}

/** How many drops are falling now (not landed). */
export function fallingCount(drips: readonly Drip[]): number {
  return drips.filter((d) => !isPuddle(d)).length;
}

/** The radiation a puddle gives: at its floor, fading with time since landing, as `radiationAt` reads a source. */
export function dripSources(drips: readonly Drip[]): RadSource[] {
  const out: RadSource[] = [];
  for (const drip of drips) {
    const landing = landingAge(drip.fromY, drip.floor);
    if (drip.age < landing) continue;
    const level = dripLevel(drip.age - landing);
    if (level > 0) out.push({ x: drip.x, y: drip.floor, z: drip.z, radius: DRIP_PUDDLE_RADIUS_UNITS, level });
  }
  return out;
}

/** The wire row of a drop: its spot, floor, release height and age. */
export type DripRow = readonly [x: number, z: number, floor: number, fromY: number, age: number];

export function dripRow(drip: Drip): DripRow {
  return [Math.round(drip.x * 100) / 100, Math.round(drip.z * 100) / 100, drip.floor, drip.fromY, drip.age];
}

export function dripFromRow([x, z, floor, fromY, age]: DripRow): Drip {
  return { x, z, floor, fromY, age };
}
