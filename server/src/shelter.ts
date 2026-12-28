import { ERUPTION_FLOOD_HEIGHT_UNITS } from '@calindra-strike/shared';
import type { NavNode } from './nav.ts';

/** Bots keep this far apart on their shelters, horizontally, so they do not crowd one crate (units, tuning value). */
export const SHELTER_SPACING_UNITS = 40;

/** The nav nodes a player can stand on above the flood: at or over its line, and outside every lift shaft. */
export function shelterNodes(nodes: readonly NavNode[], inShaft: (x: number, z: number) => boolean): NavNode[] {
  return nodes.filter((n) => n.y >= ERUPTION_FLOOD_HEIGHT_UNITS && !inShaft(n.x, n.z));
}

/** The candidates `free` accepts, nearest to `from` first. Height counts double, as in `NavGrid.nearest`. */
export function rankShelters(
  from: { x: number; y: number; z: number },
  candidates: readonly NavNode[],
  free: (node: NavNode) => boolean,
): NavNode[] {
  const distance = (n: NavNode): number => Math.hypot(n.x - from.x, n.z - from.z) + Math.abs(n.y - from.y) * 2;
  return candidates.filter(free).toSorted((a, b) => distance(a) - distance(b));
}
