import { type CollisionWorld, eyeHeight, PLAYER_RADIUS, type PlayerState, spawnScore, STANCE, STAND_HEIGHT, STEP_SIZE, type Vec3 } from '@calindra-strike/shared';
import { hasLineOfSight, sightHeights } from './bot.ts';
import type { NavGrid } from './nav.ts';

/** Where a player stands when a mode puts them on foot instead of in the sky, and which way they look. */
export interface Footing extends Vec3 { yaw: number }

/** Two players spawned closer than this would stand inside each other (units). */
const FOOTING_CLEARANCE_UNITS = 2 * PLAYER_RADIUS;
/** How far behind its grille a player stands inside a duct (units, see `MapDef.ductMouths`). */
const MOUTH_DEPTH_UNITS = 24;

const taken = (at: Vec3, others: readonly Vec3[]): boolean =>
  others.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < FOOTING_CLEARANCE_UNITS && Math.abs(o.y - at.y) < FOOTING_CLEARANCE_UNITS);

/** The free standing spot the fewest steps from a base, looking at `lookAt`. Null when no node lies near the base. */
export function baseFooting(nav: NavGrid, base: Vec3, lookAt: Vec3, others: readonly Vec3[]): Footing | null {
  const start = nav.nearestOnFloor(base.x, base.y, base.z);
  if (!start) return null;
  const spot = nav.reachableFrom(start).find((n) => !taken(n, others)) ?? start;
  return { x: spot.x, y: spot.y, z: spot.z, yaw: Math.atan2(spot.x - lookAt.x, spot.z - lookAt.z) };
}

/**
 * The spot inside the duct mouth farthest from any survivor's sight (`spawnScore`: a mouth a survivor sees loses to every
 * hidden one), facing out. A mouth where somebody stands is used only when they all are. Null on a map without mouths.
 */
export function mouthFooting(world: CollisionWorld, mouths: readonly (Vec3 & { yaw: number })[], survivors: readonly PlayerState[], others: readonly Vec3[]): Footing | null {
  const eye = eyeHeight({ stance: STANCE.STAND });
  const sees = (at: Vec3, survivor: PlayerState): boolean => hasLineOfSight(world, at.x, at.y, at.z, survivor, sightHeights(survivor.stance));
  let best: { spot: Footing; free: boolean; score: number } | null = null;
  for (const mouth of mouths) {
    const x = mouth.x + MOUTH_DEPTH_UNITS * Math.sin(mouth.yaw);
    const z = mouth.z + MOUTH_DEPTH_UNITS * Math.cos(mouth.yaw);
    const y = world.groundBelow(x, mouth.y + STEP_SIZE, z, PLAYER_RADIUS);
    if (y < mouth.y - STEP_SIZE || world.hullOverlaps(x, y, z, STAND_HEIGHT)) continue;
    const spot = { x, y, z, yaw: mouth.yaw };
    const free = !taken(spot, others);
    // A survivor sees whoever steps out, so the line is tried from the grille, not from inside the duct.
    const score = spawnScore({ x: mouth.x, y: mouth.y + eye, z: mouth.z }, survivors, sees);
    if (!best || (free && !best.free) || (free === best.free && score > best.score)) best = { spot, free, score };
  }
  return best?.spot ?? null;
}
