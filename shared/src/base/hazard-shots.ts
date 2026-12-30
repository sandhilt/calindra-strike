import type { BaseHazards } from '../maps/base/hazards.ts';
import type { Vec3 } from '../math.ts';

/** What a bullet can set off: a land mine, a nitrogen tank or a fuse box, by its index in `BaseHazards`. */
export interface HazardTarget {
  readonly kind: 'mine' | 'tank' | 'breaker';
  readonly index: number;
}

/** Each target is an upright cylinder on its floor point: radius, and the span of height a bullet can hit, in units (tuning values). */
const MINE = { radius: 16, from: -2, to: 14 };
const TANK = { radius: 28, from: 0, to: 110 };
const BREAKER = { radius: 18, from: 30, to: 96 };

type Cylinder = typeof MINE;

/** Distance along the ray to the point nearest the cylinder's axis, or null when the ray misses it or is past `reach`. */
function hitAt(origin: Vec3, dir: Vec3, at: Vec3, { radius, from, to }: Cylinder, reach: number): number | null {
  const flat = dir.x * dir.x + dir.z * dir.z;
  const along = flat < 1e-6 ? (at.y + from - origin.y) / dir.y : ((at.x - origin.x) * dir.x + (at.z - origin.z) * dir.z) / flat;
  // A mine is flat on the ground, so a steep shot meets the wall or the floor a little before its axis.
  if (along < 0 || along > reach + radius) return null;
  const y = origin.y + dir.y * along - at.y;
  if (y < from || y > to) return null;
  return Math.hypot(origin.x + dir.x * along - at.x, origin.z + dir.z * along - at.z) <= radius ? along : null;
}

/** The first thing of the base a bullet sets off within `reach` units, or null. `dir` has length one. */
export function hazardShot(places: BaseHazards, origin: Vec3, dir: Vec3, reach: number): HazardTarget | null {
  let best: { readonly target: HazardTarget; readonly along: number } | null = null;
  const look = (kind: HazardTarget['kind'], spots: readonly Vec3[], shape: Cylinder): void => {
    spots.forEach((at, index) => {
      const along = hitAt(origin, dir, at, shape, reach);
      if (along !== null && (!best || along < best.along)) best = { target: { kind, index }, along };
    });
  };
  look('mine', places.mines, MINE);
  look('tank', places.nitrogenTanks.map((tank) => tank.at), TANK);
  look('breaker', places.breakers.map((breaker) => breaker.at), BREAKER);
  return (best as { readonly target: HazardTarget } | null)?.target ?? null;
}
