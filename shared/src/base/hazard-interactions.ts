import type { BaseHazards } from '../maps/base/hazards.ts';
import type { Vec3 } from '../math.ts';
import type { BarrierBox } from './barriers.ts';
import { USE_HEIGHT_UNITS } from './interactions.ts';
import { SHOCK_END_TICKS, type ShockState } from './hazards/shock.ts';
import type { QuakeState } from './hazards/quake.ts';

/**
 * The one table of what USE does for the hazards: the breaker that cuts a loose cable, the flood valve, and the rubble
 * a person digs out. People only: zombies work none of them. Same shape as `useChoice`: the nearest place whose answer
 * applies wins, and a rival USE nearer than every place wins instead.
 */

/** The breaker's radius and height, as the preview has them (units). */
export const BREAKER_REACH_UNITS = 72;
export const BREAKER_HEIGHT_UNITS = 60;
/** Tuning: the owner's rules give no reach for digging, so a person digs from the edge of the heap. */
export const RUBBLE_REACH_UNITS = 60;

export type HazardRef =
  | { readonly kind: 'breaker'; readonly index: number }
  | { readonly kind: 'valve' }
  | { readonly kind: 'rubble'; readonly site: number };

export type HazardAnswer =
  /** Cuts the loose cable that the breaker `breaker` feeds. */
  | { readonly kind: 'cut'; readonly breaker: number }
  | { readonly kind: 'valve' }
  | { readonly kind: 'dig'; readonly site: number };

export interface HazardUser extends Vec3 {
  readonly zombie: boolean;
}

/** The state a press reads. */
export interface HazardWorld {
  readonly active: boolean;
  readonly shock: ShockState;
  readonly quake: QuakeState;
}

export interface HazardChoice {
  readonly ref: HazardRef;
  readonly answer: HazardAnswer;
  /** Horizontal distance from the player to the place. */
  readonly distance: number;
}

interface Place extends HazardChoice {
  readonly reach: number;
  readonly inHeight: boolean;
}

const horizontal = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);

/** The horizontal distance from a point to a box: zero inside it. */
function toBox(box: BarrierBox, at: Vec3): number {
  const dx = Math.max(box.minX - at.x, 0, at.x - box.maxX);
  const dz = Math.max(box.minZ - at.z, 0, at.z - box.maxZ);
  return Math.hypot(dx, dz);
}

/** Whether the loose cable can still be cut: not yet cut, and still live. */
const cuttable = (shock: ShockState): shock is Extract<ShockState, { phase: 'loose' }> =>
  shock.phase === 'loose' && !shock.cut && shock.age < SHOCK_END_TICKS;

/** Every place whose answer applies to somebody at `user` in this world, in the map's order. */
function places(map: BaseHazards, world: HazardWorld, user: HazardUser): Place[] {
  const out: Place[] = [];
  if (cuttable(world.shock)) {
    const breaker = map.cables[world.shock.spot].breaker;
    const at = map.breakers[breaker].at;
    out.push({
      ref: { kind: 'breaker', index: breaker },
      answer: { kind: 'cut', breaker },
      distance: horizontal(user, at),
      reach: BREAKER_REACH_UNITS,
      inHeight: Math.abs(user.y - at.y) < BREAKER_HEIGHT_UNITS,
    });
  }
  out.push({
    ref: { kind: 'valve' },
    answer: { kind: 'valve' },
    distance: horizontal(user, map.valve.at),
    reach: map.valve.reach,
    inHeight: Math.abs(user.y - map.valve.at.y) < USE_HEIGHT_UNITS,
  });
  if (world.quake.rubble !== null) {
    const site = world.quake.rubble.site;
    const box = map.rubble[site];
    out.push({
      ref: { kind: 'rubble', site },
      answer: { kind: 'dig', site },
      distance: toBox(box, user),
      reach: RUBBLE_REACH_UNITS,
      inHeight: user.y > box.minY - USE_HEIGHT_UNITS && user.y < box.maxY + USE_HEIGHT_UNITS,
    });
  }
  return out;
}

/**
 * The nearest hazard place a person can use now, or null. A rival USE action nearer than every place wins: `rival` is
 * its distance, or Infinity when there is none.
 */
export function hazardChoice(map: BaseHazards, world: HazardWorld, user: HazardUser, rival = Infinity): HazardChoice | null {
  if (!world.active || user.zombie) return null;
  const nearest = places(map, world, user)
    .filter((p) => p.inHeight && p.distance < p.reach)
    .sort((a, b) => a.distance - b.distance)[0];
  if (!nearest || nearest.distance >= rival) return null;
  return { ref: nearest.ref, answer: nearest.answer, distance: nearest.distance };
}
