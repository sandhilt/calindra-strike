import { distanceFromVolcano, ERUPTION_FLOOD_HEIGHT_UNITS, floodArrivalSeconds, type MapDef } from '@calindra-strike/shared';
import type { NavGrid, NavNode } from './nav.ts';

/** Bots keep this far apart on their shelters, horizontally, so they do not crowd one crate (units, tuning value). */
export const SHELTER_SPACING_UNITS = 40;
/** Heights this close count as the same level when two shelters are spaced apart (units, the bots' reach). */
const SAME_LEVEL_UNITS = 20;

/**
 * The shelters of one nav grid, one distance field per shelter: `dist[k][id]` is the walk cost from node `id` to shelter k
 * (Infinity when none), and `next[k][id]` is the node the walk takes first (-1 at the shelter or when there is none).
 * A bot finds its way by reading these, so no search runs during a match.
 */
/** What a shelter stands on and when the lava's front reaches it, read once per field so no lookup runs during a match. */
export interface SiteFacts {
  /** How far the spot lies from the volcano's foot, in units (see `distanceFromVolcano`). */
  readonly distance: number;
  /** On the volcano's own rock (the platform, its stairs, the cone): bots take it last when an object is in reach. */
  readonly volcanoRock: boolean;
  /** Seconds after the flood began until the front reaches the spot (see `floodArrivalSeconds`). */
  readonly arrivalSeconds: number;
}

/** Facts of a spot nothing threatens: not volcano rock, and the front never reaches it. */
const NO_FACTS: SiteFacts = { distance: Infinity, volcanoRock: false, arrivalSeconds: Infinity };

export interface ShelterField {
  readonly sites: readonly NavNode[];
  readonly facts: readonly SiteFacts[];
  readonly dist: readonly Float64Array[];
  readonly next: readonly Int32Array[];
}

let searches = 0;
/** How many single-source searches the fields have run in this process (one per shelter per grid, tests read it). */
export function shelterSearchCount(): number {
  return searches;
}

/** The shelters: nav nodes standing above the flood line and outside every lift shaft, one per SHELTER_SPACING_UNITS. */
export function chooseShelters(nav: Pick<NavGrid, 'nodes' | 'inShaft'> & Partial<Pick<NavGrid, 'map'>>): NavNode[] {
  const sites: NavNode[] = [];
  for (const n of nav.nodes) {
    if (n.y < ERUPTION_FLOOD_HEIGHT_UNITS || nav.inShaft(n.x, n.z)) continue;
    // A small crate can have a drop beside every node. Keep a landing with room for the hull.
    if (n.edges.some((e) => nav.nodes[e.to].y < ERUPTION_FLOOD_HEIGHT_UNITS)) {
      const box = nav.map && standingBox(nav.map, n);
      if (!box || n.x - STANDING_HULL_UNITS < box.min.x || n.x + STANDING_HULL_UNITS > box.max.x
        || n.z - STANDING_HULL_UNITS < box.min.z || n.z + STANDING_HULL_UNITS > box.max.z) continue;
    }
    const taken = sites.some((s) => Math.abs(s.y - n.y) < SAME_LEVEL_UNITS && Math.hypot(s.x - n.x, s.z - n.z) < SHELTER_SPACING_UNITS);
    if (!taken) sites.push(n);
  }
  return sites;
}

const fields = new WeakMap<NavGrid, ShelterField>();

/** The field of a grid, built on first use and kept for the grid's life (one per map that erupts). */
export function shelterFieldOf(nav: NavGrid): ShelterField {
  let field = fields.get(nav);
  if (!field) {
    const sites = chooseShelters(nav);
    field = buildShelterField(nav.nodes, sites, sites.map((site) => siteFacts(nav.map, site)));
    fields.set(nav, field);
  }
  return field;
}

/** The solid box a standing node rests on: the top nearest its feet among those its 16-unit hull touches. */
function standingBox(map: MapDef, site: Pick<NavNode, 'x' | 'y' | 'z'>): MapDef['boxes'][number] | undefined {
  let best: MapDef['boxes'][number] | undefined;
  let bestGap = Infinity;
  for (const box of map.boxes) {
    if (!box.solid) continue;
    const gap = Math.abs(box.max.y - site.y);
    if (gap > STANDING_TOP_TOLERANCE_UNITS || gap >= bestGap) continue;
    if (site.x + STANDING_HULL_UNITS < box.min.x || site.x - STANDING_HULL_UNITS > box.max.x) continue;
    if (site.z + STANDING_HULL_UNITS < box.min.z || site.z - STANDING_HULL_UNITS > box.max.z) continue;
    best = box;
    bestGap = gap;
  }
  return best;
}

/** Stone the volcano is built of: the anvil, its stairs and the cone. Concrete counts only this near the foot (tuning value, units). */
const VOLCANO_ROCK_MATS: ReadonlySet<string> = new Set(['charcoal', 'basalt', 'concrete']);
const VOLCANO_ROCK_REACH_UNITS = 200;
const STANDING_HULL_UNITS = 16;
const STANDING_TOP_TOLERANCE_UNITS = 4;

/** Where a shelter stands and how soon the flood reaches it. Pure in the map and the node. */
export function siteFacts(map: MapDef, site: Pick<NavNode, 'x' | 'y' | 'z'>): SiteFacts {
  const distance = distanceFromVolcano(map.bounds, site.x, site.z);
  const under = standingBox(map, site);
  return {
    distance,
    volcanoRock: under !== undefined && VOLCANO_ROCK_MATS.has(under.mat) && distance <= VOLCANO_ROCK_REACH_UNITS,
    arrivalSeconds: floodArrivalSeconds(map.bounds, distance),
  };
}

export function buildShelterField(nodes: readonly NavNode[], sites: readonly NavNode[], facts: readonly SiteFacts[] = sites.map(() => NO_FACTS)): ShelterField {
  // Edges are walked from the shelter outward on the reversed graph, so each node learns its first step towards it.
  const reverse: { to: number; cost: number }[][] = nodes.map(() => []);
  for (const n of nodes) for (const e of n.edges) reverse[e.to].push({ to: n.id, cost: e.cost });
  const dist: Float64Array[] = [];
  const next: Int32Array[] = [];
  for (const site of sites) {
    searches++;
    const d = new Float64Array(nodes.length).fill(Infinity);
    const nx = new Int32Array(nodes.length).fill(-1);
    d[site.id] = 0;
    const heap = new MinHeap();
    heap.push(0, site.id);
    while (heap.size > 0) {
      const [cost, id] = heap.pop();
      if (cost > d[id]) continue;
      for (const edge of reverse[id]) {
        const c = cost + edge.cost;
        if (c < d[edge.to]) {
          d[edge.to] = c;
          nx[edge.to] = id;
          heap.push(c, edge.to);
        }
      }
    }
    dist.push(d);
    next.push(nx);
  }
  return { sites, facts, dist, next };
}

/** A binary min-heap of (cost, node id), the only data structure the field search needs. */
class MinHeap {
  private readonly costs: number[] = [];
  private readonly ids: number[] = [];

  get size(): number {
    return this.ids.length;
  }

  push(cost: number, id: number): void {
    this.costs.push(cost);
    this.ids.push(id);
    let i = this.ids.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.costs[parent] <= this.costs[i]) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  pop(): [number, number] {
    const top: [number, number] = [this.costs[0], this.ids[0]];
    const lastCost = this.costs.pop() as number;
    const lastId = this.ids.pop() as number;
    if (this.ids.length > 0) {
      this.costs[0] = lastCost;
      this.ids[0] = lastId;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.ids.length && this.costs[l] < this.costs[m]) m = l;
        if (r < this.ids.length && this.costs[r] < this.costs[m]) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.costs[a], this.costs[b]] = [this.costs[b], this.costs[a]];
    [this.ids[a], this.ids[b]] = [this.ids[b], this.ids[a]];
  }
}

/** The node ids from `from` (not included) to shelter k, following the field; null when there is no walk. */
export function walkTo(field: ShelterField, k: number, from: number): number[] | null {
  if (!Number.isFinite(field.dist[k][from])) return null;
  const out: number[] = [];
  let id = from;
  while (id !== field.sites[k].id) {
    id = field.next[k][id];
    if (id < 0 || out.length > field.next[k].length) return null;
    out.push(id);
  }
  return out;
}
