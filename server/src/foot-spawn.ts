import {
  type CollisionWorld, eyeHeight, inYard, PLAYER_RADIUS, type PlayerState, spawnScore, STANCE, STAND_HEIGHT, STEP_SIZE, type Vec3,
  ZOMBIE_SCATTER_RELAX, ZOMBIE_SCATTER_UNITS, ZOMBIE_TSUNAMI_CLEAR_UNITS, ZOMBIE_TSUNAMI_MOUTHS,
} from '@calindra-strike/shared';
import { hasLineOfSight, sightHeights } from './bot.ts';
import type { NavGrid } from './nav.ts';

/** Where a player stands when a mode puts them on foot instead of in the sky, and which way they look. */
export interface Footing extends Vec3 { yaw: number }

/** A duct grille a zombie can step out of, and the way it faces (`MapDef.ductMouths`). */
export type Mouth = Vec3 & { readonly yaw: number };

/** Two players spawned closer than this would stand inside each other (units). */
const FOOTING_CLEARANCE_UNITS = 2 * PLAYER_RADIUS;
/** How far behind its grille a player stands inside a duct (units, see `MapDef.ductMouths`). */
const MOUTH_DEPTH_UNITS = 24;

/** A mouth this close to a survivor's floor, up or down, is on their storey (units, tuning). */
const MOUTH_STOREY_UNITS = 110;

const taken = (at: Vec3, others: readonly Vec3[]): boolean =>
  others.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < FOOTING_CLEARANCE_UNITS && Math.abs(o.y - at.y) < FOOTING_CLEARANCE_UNITS);

/** The standing place inside a mouth, or null when it has no room to stand. */
function mouthSpot(world: CollisionWorld, mouth: Mouth): Footing | null {
  const x = mouth.x + MOUTH_DEPTH_UNITS * Math.sin(mouth.yaw);
  const z = mouth.z + MOUTH_DEPTH_UNITS * Math.cos(mouth.yaw);
  const y = world.groundBelow(x, mouth.y + STEP_SIZE, z, PLAYER_RADIUS);
  return y < mouth.y - STEP_SIZE || world.hullOverlaps(x, y, z, STAND_HEIGHT) ? null : { x, y, z, yaw: mouth.yaw };
}

/**
 * Opening places for the survivors of a zombie process round: spread over the floor the terminal stands on, outside the
 * ducts and lift shafts. Each place is a random draw among the spots at least `gap` from every place taken, so people
 * land in different parts of the floor, inside the outer walls; the gap relaxes (ZOMBIE_SCATTER_RELAX) only when none is left, on a crowded map.
 */
export function scatterFootings(nav: NavGrid, terminal: Vec3, count: number, random: () => number): Footing[] {
  const start = nav.nearestOnFloor(terminal.x, terminal.y, terminal.z);
  if (!start) return [];
  // The grid already excludes lava and places a standing hull at every node.
  const candidates = nav.reachableFrom(start)
    .filter((n) => n.y === start.y && inYard(nav.map, n) && !nav.inDuct[n.id] && !nav.inShaft(n.x, n.z))
    .map((node) => ({ node, nearest: Infinity }));
  const spots: Footing[] = [];
  let gap = ZOMBIE_SCATTER_UNITS;
  while (spots.length < count && candidates.length > 0) {
    let eligible = candidates.filter((p) => p.nearest >= gap);
    while (eligible.length === 0) {
      gap *= ZOMBIE_SCATTER_RELAX;
      eligible = candidates.filter((p) => p.nearest >= gap);
    }
    const choice = eligible[Math.floor(random() * eligible.length)];
    candidates.splice(candidates.indexOf(choice), 1);
    const { x, y, z } = choice.node;
    spots.push({ x, y, z, yaw: random() * 2 * Math.PI });
    for (const p of candidates) p.nearest = Math.min(p.nearest, Math.hypot(p.node.x - x, p.node.z - z));
  }
  return spots;
}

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
export function mouthFooting(world: CollisionWorld, mouths: readonly Mouth[], survivors: readonly PlayerState[], others: readonly Vec3[]): Footing | null {
  const eye = eyeHeight({ stance: STANCE.STAND });
  const sees = (at: Vec3, survivor: PlayerState): boolean => hasLineOfSight(world, at.x, at.y, at.z, survivor, sightHeights(survivor.stance));
  let best: { spot: Footing; free: boolean; score: number } | null = null;
  for (const mouth of mouths) {
    const spot = mouthSpot(world, mouth);
    if (!spot) continue;
    const free = !taken(spot, others);
    // A survivor sees whoever steps out, so the line is tried from the grille, not from inside the duct.
    const score = spawnScore({ x: mouth.x, y: mouth.y + eye, z: mouth.z }, survivors, sees);
    if (!best || (free && !best.free) || (free === best.free && score > best.score)) best = { spot, free, score };
  }
  return best?.spot ?? null;
}

/**
 * The side a wave of zombies comes from: one mouth and its nearest neighbours. Only the mouths on a survivor's storey
 * count while there are any, or a wave of the Base Militar would pour into a level underground and never arrive. The
 * first mouth is the closest to the survivors of those out of their sight and ZOMBIE_TSUNAMI_CLEAR_UNITS away, so the
 * wave arrives soon without appearing beside anybody; with no such mouth it is the farthest one. Empty without mouths.
 */
export function waveMouths(world: CollisionWorld, mouths: readonly Mouth[], survivors: readonly PlayerState[]): Mouth[] {
  const eye = eyeHeight({ stance: STANCE.STAND });
  const nearest = (m: Mouth): number => Math.min(...survivors.map((s) => Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z)));
  const seen = (m: Mouth): boolean => survivors.some((s) => hasLineOfSight(world, m.x, m.y + eye, m.z, s, sightHeights(s.stance)));
  const open = mouths.filter((m) => mouthSpot(world, m));
  const level = open.filter((m) => survivors.some((s) => Math.abs(s.y - m.y) <= MOUTH_STOREY_UNITS));
  const near = level.length > 0 ? level : open;
  const clear = near.filter((m) => nearest(m) >= ZOMBIE_TSUNAMI_CLEAR_UNITS && !seen(m));
  const pool = clear.length > 0 ? clear : near;
  const first = pool.toSorted((a, b) => (clear.length > 0 ? nearest(a) - nearest(b) : nearest(b) - nearest(a)))[0];
  if (!first) return [];
  const apart = (m: Mouth): number => Math.hypot(m.x - first.x, m.y - first.y, m.z - first.z);
  return pool.toSorted((a, b) => apart(a) - apart(b)).slice(0, ZOMBIE_TSUNAMI_MOUTHS);
}
