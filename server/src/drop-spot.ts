import { inFootprint, overLift, type CarrapetaPosition, type Lift, type MapDef } from '@calindra-strike/shared';
import { CELL, type NavGrid, type NavNode } from './nav.ts';

/** A node this far under the drop point still counts as the surface it stands on (units, the nav grid's own slack). */
const SAME_SURFACE_UNITS = 24;
/** Vertical distance counts double against horizontal, as in `NavGrid.nearest`, so a drop stays on its own level. */
const LEVEL_WEIGHT = 2;

const floorNodes = new WeakMap<NavGrid, ReadonlyMap<number, NavNode>>();

/** Every nav node a player can walk to from the floor under the first base, by id. Gliders can land where this does not reach. */
function walkableFromFloor(nav: NavGrid, map: MapDef): ReadonlyMap<number, NavNode> {
  let nodes = floorNodes.get(nav);
  if (!nodes) {
    const base = map.flagBases[0];
    const start = nav.nearest(base.x, 0, base.z);
    nodes = new Map((start ? nav.reachableFrom(start) : nav.nodes).map((n) => [n.id, n]));
    floorNodes.set(nav, nodes);
  }
  return nodes;
}

/** Whether a drop may lie on this node at all: no lift shaft covers it, so the shared cab cannot take it or hide it. */
const clearOfShafts = (map: MapDef, node: NavNode): boolean => !overLift(map.lifts, node.x, node.z);

/**
 * The node of `candidates` closest to `at`, counting height against `floorY` at double weight so a drop keeps its own
 * level, and skipping everything a shaft covers. Undefined when no candidate is clear of the shafts.
 */
function nearestClearNode(
  map: MapDef, candidates: Iterable<NavNode>, at: CarrapetaPosition, floorY: number,
): NavNode | undefined {
  let best: NavNode | undefined;
  let bestDistance = Infinity;
  for (const node of candidates) {
    if (!clearOfShafts(map, node)) continue;
    const distance = Math.hypot(node.x - at.x, node.z - at.z) + Math.abs(node.y - floorY) * LEVEL_WEIGHT;
    if (distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The closest spot to `at` that is clear of every shaft, on `floorY`'s level. It prefers what a walker from the floor
 * reaches, and falls back to the rest of the grid, because any spot a glider can get to beats one the cab takes away.
 * Undefined only when the map has no node clear of its own shafts, which would be a map with nowhere to put a drop.
 */
function clearSpot(nav: NavGrid, map: MapDef, at: CarrapetaPosition, floorY: number): CarrapetaPosition | undefined {
  const best = nearestClearNode(map, walkableFromFloor(nav, map).values(), at, floorY)
    ?? nearestClearNode(map, nav.nodes, at, floorY);
  return best && { x: best.x, y: best.y, z: best.z };
}

/**
 * Where a dropped Carrapeta may lie so that anybody can walk up to it. A holder who dies on a perch, a warehouse roof or
 * in lava leaves it where only a glider (or nobody) could take it, so it moves to the closest spot the floor can reach.
 * A drop that already lies on a reachable surface stays where it fell. No answer is ever inside a lift shaft, not even
 * when the shaft holds the only reachable surface nearby: the cab would carry it off or stand over it.
 */
export function reachableDropSpot(nav: NavGrid, map: MapDef, at: CarrapetaPosition): CarrapetaPosition {
  const walkable = walkableFromFloor(nav, map);
  const under = nav.nearest(at.x, at.y, at.z);
  // The drop itself must be clear of the shafts; the node under it may be a shaft node, which only means the grid had
  // nothing closer, and `under` being within a cell of the drop is what says the surface is really there.
  if (
    under && walkable.has(under.id) && !overLift(map.lifts, at.x, at.z)
    && at.y - under.y <= SAME_SURFACE_UNITS && Math.hypot(under.x - at.x, under.z - at.z) <= CELL
  ) return at;
  return clearSpot(nav, map, at, at.y) ?? at;
}

/** The shaft whose footprint, grown by the drop margin, covers (x, z). */
const shaftNear = (map: MapDef, x: number, z: number): Lift | undefined => map.lifts.find((lift) => overLift([lift], x, z));

/**
 * Where a drop inside a glass lift shaft goes instead. The cab of a shaft is shared and never stops anywhere else, so
 * anything left in the footprint rides away on it or sits under it out of reach, and the `LIFT_DROP_MARGIN_UNITS` ring
 * around it is just as bad, because a player cannot stand there to take it without being carried off. The spot moves to
 * the closest place clear of every footprint and its margin, on the floor the drop belongs to.
 *
 * Undefined means the spot is already clear of every shaft, so the caller keeps its own rule. A spot in a shaft always
 * comes back moved; it only stays put on a map with no node clear of its own shafts, which no map has.
 */
export function liftSafeDropSpot(nav: NavGrid, map: MapDef, at: CarrapetaPosition): CarrapetaPosition | undefined {
  const shaft = shaftNear(map, at.x, at.z);
  if (!shaft) return undefined;
  // Inside the footprint the only thing under the drop is the cab, and the cab holds nowhere but a stop, so the floor
  // it belongs to is the stop at or below it. In the margin ring the player stands on real ground: keep their height.
  const floorY = inFootprint(shaft, at.x, at.z) ? (shaft.stops.filter((stop) => stop <= at.y).at(-1) ?? shaft.stops[0]) : at.y;
  return clearSpot(nav, map, at, floorY);
}
