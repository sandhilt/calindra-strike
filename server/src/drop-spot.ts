import { overLift, type CarrapetaPosition, type MapDef } from '@calindra-strike/shared';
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

/**
 * Where a dropped Carrapeta may lie so that anybody can walk up to it. A holder who dies on a perch, a warehouse roof or
 * in lava leaves it where only a glider (or nobody) could take it, so it moves to the closest spot the floor can reach.
 * A drop that already lies on a reachable surface stays where it fell.
 */
export function reachableDropSpot(nav: NavGrid, map: MapDef, at: CarrapetaPosition): CarrapetaPosition {
  const walkable = walkableFromFloor(nav, map);
  const under = nav.nearest(at.x, at.y, at.z);
  if (
    under && walkable.has(under.id) && at.y - under.y <= SAME_SURFACE_UNITS
    && Math.hypot(under.x - at.x, under.z - at.z) <= CELL
  ) return at;
  let best: NavNode | undefined;
  let bestDistance = Infinity;
  for (const node of walkable.values()) {
    const distance = Math.hypot(node.x - at.x, node.z - at.z) + Math.abs(node.y - at.y) * LEVEL_WEIGHT;
    if (distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }
  return best ? { x: best.x, y: best.y, z: best.z } : at;
}

/**
 * Where a drop inside a glass lift shaft goes instead. The cab of a shaft is shared and never stops anywhere else, so
 * anything left in the footprint rides away on it or sits under it out of reach, and the `LIFT_DROP_MARGIN_UNITS` ring
 * around it is just as bad, because a player cannot stand there to take it without being carried off. The spot moves to
 * the closest place a walker from the ground can stand on the same floor, clear of every footprint and its margin.
 * Undefined when the spot is already clear, so callers keep whatever rule they had.
 */
export function liftSafeDropSpot(nav: NavGrid, map: MapDef, at: CarrapetaPosition): CarrapetaPosition | undefined {
  if (!overLift(map.lifts, at.x, at.z)) return undefined;
  // The shaft has a node at every stop and nowhere between, so the floor a drop belongs on is the stop at or below it.
  const floorY = nav.nearest(at.x, at.y, at.z)?.y ?? at.y;
  let best: NavNode | undefined;
  let bestDistance = Infinity;
  for (const node of walkableFromFloor(nav, map).values()) {
    if (overLift(map.lifts, node.x, node.z)) continue;
    const distance = Math.hypot(node.x - at.x, node.z - at.z) + Math.abs(node.y - floorY) * LEVEL_WEIGHT;
    if (distance < bestDistance) {
      best = node;
      bestDistance = distance;
    }
  }
  return best ? { x: best.x, y: best.y, z: best.z } : undefined;
}
