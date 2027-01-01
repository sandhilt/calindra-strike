import {
  type BarrierBox, type BarrierDef, barrierBox, type CollisionWorld, LAVA_MARGIN_UNITS, type Lift, type MapDef, MAX_SPEED, STAND_HEIGHT, inFootprint, lavaWithin, liftRideSeconds,
} from '@calindra-strike/shared';

export interface NavEdge {
  to: number;
  cost: number;
  jump: boolean;
  /** The ledge is over a plain jump: duck in the air to clear it. */
  duck?: true;
  /** Ride a lift to the node: stand still in the cab (crouch to go down) until the floor is level with it. */
  lift?: true;
  /** Index of the barrier (door, shutter or grille) whose threshold this walk crosses, on a map that has barriers. */
  barrier?: number;
}

/**
 * What one walk may pass: the extra cost of crossing each barrier by its index (`Infinity` for one it may not pass), and
 * whether it may ride the lifts. `lockedFloors` are floors a walker may not be carried down into (a stop that asks for a
 * card the walker does not hold). Absent means the walk takes everything at its plain cost, as on every other map.
 */
export interface Route {
  readonly doors?: readonly number[];
  readonly lifts?: boolean;
  readonly lockedFloors?: readonly number[];
  /** Boxes that stand in the way now and are not in the grid: a parked helicopter, a wreck. No walk enters one. */
  readonly solids?: readonly BarrierBox[];
}

export interface NavNode {
  id: number;
  x: number;
  y: number;
  z: number;
  edges: NavEdge[];
}

/** Width of one nav cell (units). */
export const CELL = 48;
/** How far (horizontally, in units) the node a request resolves to may be from the requested point. */
export const NAV_SNAP_UNITS = 72;
/** A floor asked for by height counts as the same floor within this many units above or below it. */
const FLOOR_BAND_UNITS = 24;
const MAX_STEP = 18; // walkable without jumping (stairs)
const MAX_JUMP = 40; // plain jump reaches 45
const PIT_JUMP = 44; // the way out of a place with no other one: a jump, ducked in the air
const PIT_MAX_NODES = 60; // a place with more room than this is a storey, not a pit
const BODY_HALF_UNITS = 16;
const MAX_DROP = 300; // roofs and perches: bots jump off
const DUCT_ROOF_MAX_UNITS = 132; // a duct roof hangs at most this far over its floor (its stairs included)
const MAX_SURFACE = 600; // ignore the sky clip

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** Extra cost of an edge on a route, or null when the route may not take it. */
export function tollOf(e: NavEdge, route: Route, from: NavNode, to: NavNode): number | null {
  if (route.solids?.some((box) => standsIn(box, to))) return null;
  if (e.lift && route.lifts === false) return null;
  if (e.lift && to.y < from.y && route.lockedFloors?.includes(to.y)) return null;
  if (e.barrier === undefined || route.doors === undefined) return 0;
  const toll = route.doors[e.barrier] ?? 0;
  return Number.isFinite(toll) ? toll : null;
}

const standsIn = (box: BarrierBox, at: NavNode): boolean =>
  at.x > box.minX - BODY_HALF_UNITS && at.x < box.maxX + BODY_HALF_UNITS && at.z > box.minZ - BODY_HALF_UNITS && at.z < box.maxZ + BODY_HALF_UNITS
  && at.y < box.maxY && at.y + STAND_HEIGHT > box.minY;

/** Both ends on the barrier's floor band: a stair that passes a door is not a walk through it. */
function onBarrierFloor(box: BarrierBox, ya: number, yb: number): boolean {
  return Math.min(ya, yb) >= box.minY - 1 && Math.max(ya, yb) <= box.maxY;
}

/** Liang-Barsky: whether the plan-view segment from (ax, az) to (bx, bz) meets the box. */
function segmentCrosses(box: BarrierBox, ax: number, az: number, bx: number, bz: number): boolean {
  let enter = 0;
  let leave = 1;
  const clip = (p: number, q: number): boolean => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > leave) return false;
      enter = Math.max(enter, t);
    } else {
      if (t < enter) return false;
      leave = Math.min(leave, t);
    }
    return true;
  };
  const dx = bx - ax;
  const dz = bz - az;
  return clip(-dx, ax - box.minX) && clip(dx, box.maxX - ax) && clip(-dz, az - box.minZ) && clip(dz, box.maxZ - az);
}

/** What `NavGrid.standTarget` answers: the node to walk to, or the floor whose shaft has no way out. */
export type StandTarget =
  | { node: NavNode; moved: boolean; requestedInShaft: boolean }
  | { node: null; trappedAtY: number };

/**
 * Layered navigation grid generated from the collision boxes: every column of
 * the map gets one node per standable surface (floor, crate tops, roofs...).
 * Edges walk, step, jump up or drop down between neighbouring columns. Inside a lift shaft the cells get a node on
 * every floor the lift serves, joined by lift edges instead of drops.
 */
export class NavGrid {
  readonly nodes: NavNode[] = [];
  /** Per node: it lies inside a walk-through duct, under its sheet-metal roof. */
  readonly inDuct: readonly boolean[];
  private readonly columns: number[][];
  private readonly minX: number;
  private readonly minZ: number;
  private readonly nx: number;
  private readonly nz: number;
  // scratch buffers for A*
  private readonly g: Float64Array;
  private readonly f: Float64Array;
  private readonly from: Int32Array;
  private readonly seen: Uint32Array;
  private readonly closed: Uint32Array;
  private gen = 1;

  private readonly world: CollisionWorld;
  readonly map: MapDef;

  constructor(world: CollisionWorld, map: MapDef) {
    this.world = world;
    this.map = map;
    const b = map.bounds;
    this.minX = b.minX + 24;
    this.minZ = b.minZ + 24;
    this.nx = Math.floor((b.maxX - 24 - this.minX) / CELL) + 1;
    this.nz = Math.floor((b.maxZ - 24 - this.minZ) / CELL) + 1;
    this.columns = Array.from({ length: this.nx * this.nz }, () => []);
    // a lift doorway is shut except while the cab waits, but the grid maps where a rider can walk, so it is built with the doors open
    world.withDoorsOpen(() => this.build(map));
    this.tagBarriers(map.barriers ?? []);

    const roofs = map.boxes.filter((b) => b.duct && b.solid);
    this.inDuct = this.nodes.map((node) => roofs.some((b) => b.min.y > node.y && b.min.y - node.y < DUCT_ROOF_MAX_UNITS
      && node.x > b.min.x && node.x < b.max.x && node.z > b.min.z && node.z < b.max.z));

    const n = this.nodes.length;
    this.g = new Float64Array(n);
    this.f = new Float64Array(n);
    this.from = new Int32Array(n);
    this.seen = new Uint32Array(n);
    this.closed = new Uint32Array(n);
  }

  private build(map: MapDef): void {
    const world = this.world;
    const solids = map.boxes.filter((bx) => bx.solid && bx.max.y < MAX_SURFACE);
    const cabNodes = new Map<number, Lift>();
    const ledges: { from: number; edge: NavEdge }[] = [];
    for (let i = 0; i < this.nx; i++) {
      for (let j = 0; j < this.nz; j++) {
        const x = this.minX + i * CELL;
        const z = this.minZ + j * CELL;
        const tops = new Set<number>();
        const lift = map.lifts.find((l) => x - 16 >= l.minX && x + 16 <= l.maxX && z - 16 >= l.minZ && z + 16 <= l.maxZ);
        for (const stop of lift?.stops ?? []) tops.add(stop);
        for (const bx of solids) {
          // anything under the player's 32x32 footprint can be what they stand on (stair edges, narrow crates)
          if (x + 16 > bx.min.x && x - 16 < bx.max.x && z + 16 > bx.min.z && z - 16 < bx.max.z) tops.add(bx.max.y);
        }
        for (const y of [...tops].toSorted((a, c) => a - c)) {
          if (world.hullOverlaps(x, y + 0.1, z, STAND_HEIGHT)) continue;
          // No node in lava: a bot never plans to stand where the rock burns it (nor on the edge of a pool).
          if (lavaWithin(map, x, y, z, LAVA_MARGIN_UNITS)) continue;
          const id = this.nodes.length;
          this.nodes.push({ id, x, y, z, edges: [] });
          this.columns[i * this.nz + j].push(id);
          if (lift && lift.stops.includes(y)) cabNodes.set(id, lift);
        }
      }
    }

    for (let i = 0; i < this.nx; i++) {
      for (let j = 0; j < this.nz; j++) {
        for (const id of this.columns[i * this.nz + j]) {
          const n = this.nodes[id];
          for (const [di, dj] of DIRS) {
            const ii = i + di;
            const jj = j + dj;
            if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) continue;
            for (const mid of this.columns[ii * this.nz + jj]) {
              const m = this.nodes[mid];
              const dy = m.y - n.y;
              if (dy > PIT_JUMP || dy < -MAX_DROP) continue;
              // the cab holds a rider: into or out of the shaft is a walk across a doorway, never a jump or a drop
              if ((cabNodes.has(id) || cabNodes.has(mid)) && Math.abs(dy) > MAX_STEP) continue;
              if (!this.clear(n, m) || this.crossesLava(n, m)) continue;
              const dist = Math.hypot(m.x - n.x, m.z - n.z);
              const jump = dy > MAX_STEP;
              const drop = dy < -MAX_STEP;
              const edge: NavEdge = { to: mid, cost: dist * (jump ? 1.8 : drop ? 1.3 : 1) + (jump ? 30 : 0), jump };
              if (dy > MAX_JUMP) ledges.push({ from: id, edge: { ...edge, duck: true } });
              else n.edges.push(edge);
            }
          }
        }
      }
    }

    for (const [id, lift] of cabNodes) {
      const n = this.nodes[id];
      for (const [other, otherLift] of cabNodes) {
        const m = this.nodes[other];
        if (otherLift !== lift || m.x !== n.x || m.z !== n.z || m.y === n.y) continue;
        n.edges.push({ to: other, cost: liftRideSeconds(lift, n.y, m.y) * MAX_SPEED, jump: false, lift: true });
      }
    }
    this.openPits(ledges);
  }

  /**
   * A walker can drop into a pit whose every ledge is a little over a comfortable jump, and stand there for good. Such a
   * ledge is a way out for whoever is in the pit, and stays unused everywhere else.
   */
  private openPits(ledges: readonly { from: number; edge: NavEdge }[]): void {
    const roomy = new Set<number>();
    for (const { from, edge } of ledges) {
      const pit = this.pitAround(from, roomy);
      if (pit && !pit.has(edge.to)) this.nodes[from].edges.push(edge);
    }
  }

  /** The nodes a walker at `from` can reach when they are few, or null when the place is roomy (remembered in `roomy`). */
  private pitAround(from: number, roomy: Set<number>): ReadonlySet<number> | null {
    const seen = new Set([from]);
    for (const id of seen) {
      if (roomy.has(id) || seen.size >= PIT_MAX_NODES) {
        roomy.add(from);
        return null;
      }
      for (const e of this.nodes[id].edges) seen.add(e.to);
    }
    return seen;
  }

  /**
   * Whether the walk or jump from a to b passes over lava (grown by the margin). Such an edge is never built. The feet
   * stay at or above the lower node while they cross, so the footprint is tested at that height: a jump up from the
   * floor passes over a pool at floor level, not at the height of its arc.
   */
  private crossesLava(a: NavNode, b: NavNode): boolean {
    const y = Math.min(a.y, b.y);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (lavaWithin(this.map, x, y, z, LAVA_MARGIN_UNITS)) return true;
    }
    return false;
  }

  /**
   * A hull can travel between two neighbouring nodes at the higher of their heights, and fall or jump through the lower
   * node's column between the two heights: a floor under an upper floor is a neighbour but not a drop.
   */
  private clear(a: NavNode, b: NavNode): boolean {
    const h = Math.max(a.y, b.y) + 0.5;
    for (const t of [0.25, 0.5, 0.75]) {
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      if (this.world.hullOverlaps(x, h, z, STAND_HEIGHT)) return false;
    }
    const low = a.y < b.y ? a : b;
    for (let y = low.y + STAND_HEIGHT / 2; y < h; y += STAND_HEIGHT / 2) {
      if (this.world.hullOverlaps(low.x, y, low.z, STAND_HEIGHT)) return false;
    }
    return true;
  }

  /**
   * Marks each flat walk that crosses a barrier's threshold, so a route can price the door without a search per door
   * state. Built once with the grid.
   */
  private tagBarriers(defs: readonly BarrierDef[]): void {
    if (defs.length === 0) return;
    const boxes = defs.map(barrierBox);
    for (const n of this.nodes) {
      for (const e of n.edges) {
        if (e.lift) continue;
        const m = this.nodes[e.to];
        const i = boxes.findIndex((box) => onBarrierFloor(box, n.y, m.y) && segmentCrosses(box, n.x, n.z, m.x, m.z));
        if (i >= 0) e.barrier = i;
      }
    }
  }

  /**
   * Closest node at or below the given point (within a couple of cells). Nodes under `minY` are not candidates: a walker
   * standing on a floor must not be matched to the floor below it, or a search ring would stop on the wrong level.
   */
  nearest(x: number, y: number, z: number, minY = -Infinity): NavNode | null {
    const ci = Math.round((x - this.minX) / CELL);
    const cj = Math.round((z - this.minZ) / CELL);
    let best: NavNode | null = null;
    let bestD = Infinity;
    for (let r = 0; r <= 3 && !best; r++) {
      for (let i = ci - r; i <= ci + r; i++) {
        for (let j = cj - r; j <= cj + r; j++) {
          if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
          for (const id of this.columns[i * this.nz + j]) {
            const n = this.nodes[id];
            if (n.y > y + 24 || n.y < minY) continue; // must be standing on or above it, and not far below it
            const d = Math.hypot(n.x - x, n.z - z) + Math.abs(y - n.y) * 2;
            if (d < bestD) {
              bestD = d;
              best = n;
            }
          }
        }
      }
    }
    return best;
  }

  /**
   * Where a walk from the point starts: the closest node a body can step to, on the floor it stands on. The plain nearest
   * one can lie behind a thin wall, and a walker sent there pushes at the wall for good.
   */
  nearestInReach(x: number, y: number, z: number, minY: number): NavNode | null {
    const nearest = this.nearest(x, y, z, minY);
    if (!nearest || this.steppable(x, y, z, nearest)) return nearest;
    const ci = Math.round((x - this.minX) / CELL);
    const cj = Math.round((z - this.minZ) / CELL);
    const near: { node: NavNode; distance: number }[] = [];
    for (let i = Math.max(0, ci - 3); i <= Math.min(this.nx - 1, ci + 3); i++) {
      for (let j = Math.max(0, cj - 3); j <= Math.min(this.nz - 1, cj + 3); j++) {
        for (const id of this.columns[i * this.nz + j]) {
          const node = this.nodes[id];
          if (node.y <= y + 24 && node.y >= minY) near.push({ node, distance: Math.hypot(node.x - x, node.z - z) + Math.abs(y - node.y) * 2 });
        }
      }
    }
    return near.toSorted((a, b) => a.distance - b.distance).find(({ node }) => this.steppable(x, y, z, node))?.node ?? nearest;
  }

  /** Whether a body gets from the point to the node in a straight line, a step up included. */
  private steppable(x: number, y: number, z: number, node: NavNode): boolean {
    const feet = Math.max(y, node.y) + 0.5;
    const steps = Math.ceil(Math.hypot(node.x - x, node.z - z) / 12);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.world.hullOverlaps(x + (node.x - x) * t, feet, z + (node.z - z) * t, STAND_HEIGHT)) return false;
    }
    return true;
  }

  /**
   * The node for a point authored on a floor (an objective, a base): one on that floor when there is one near, else
   * `nearest`. A desk standing on the point would otherwise hand it to the storey below.
   */
  nearestOnFloor(x: number, y: number, z: number): NavNode | null {
    return this.nearest(x, y, z, y - 24) ?? this.nearest(x, y, z);
  }

  /** Distinct heights, ascending, of the nodes whose column lies within `radius` horizontal units of the point. */
  floorsAt(x: number, z: number, radius = 72): number[] {
    const ci = Math.round((x - this.minX) / CELL);
    const cj = Math.round((z - this.minZ) / CELL);
    const reach = Math.ceil(radius / CELL) + 1;
    const floors = new Set<number>();
    for (let i = Math.max(0, ci - reach); i <= Math.min(this.nx - 1, ci + reach); i++) {
      for (let j = Math.max(0, cj - reach); j <= Math.min(this.nz - 1, cj + reach); j++) {
        for (const id of this.columns[i * this.nz + j]) {
          const n = this.nodes[id];
          if (Math.hypot(n.x - x, n.z - z) <= radius) floors.add(n.y);
        }
      }
    }
    return [...floors].toSorted((a, b) => a - b);
  }

  /** Every node a player can reach on foot from `start`, walking, stepping, jumping up and dropping down, on a route's terms. */
  reachableFrom(start: NavNode, route: Route = {}): NavNode[] {
    const seen = new Set<number>([start.id]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      for (const e of queue[i].edges) {
        if (seen.has(e.to) || tollOf(e, route, queue[i], this.nodes[e.to]) === null) continue;
        seen.add(e.to);
        queue.push(this.nodes[e.to]);
      }
    }
    return queue;
  }

  /** Whether (x, z) is inside the footprint of any lift shaft, where the cab carries anyone away. */
  inShaft(x: number, z: number): boolean {
    return this.map.lifts.some((lift) => inFootprint(lift, x, z));
  }

  /**
   * Where a walker who wants to stand at a node inside a lift shaft can actually stand: the cab leaves, so the spot is the
   * doorway of that floor. Walks flat from `target` through nodes inside the footprint (no lift, jump or drop edge, so the
   * floor stays the same) and returns the node outside every footprint that is closest to (`x`, `z`), the point the caller
   * asked for. The node itself when it is not in a shaft; null when no flat walk from the shaft reaches a node outside every footprint (the grid is built with the lift doors open, so a shut door is not the cause: it is a footprint with no doorway on that floor).
   */
  liftExit(target: NavNode, x: number, z: number): NavNode | null {
    if (!this.inShaft(target.x, target.z)) return target;
    const seen = new Set<number>([target.id]);
    const queue = [target];
    let best: NavNode | null = null;
    let bestD = Infinity;
    for (let i = 0; i < queue.length; i++) {
      for (const e of queue[i].edges) {
        if (e.lift || e.jump || seen.has(e.to)) continue;
        const n = this.nodes[e.to];
        if (Math.abs(n.y - target.y) > MAX_STEP) continue;
        seen.add(n.id);
        if (this.inShaft(n.x, n.z)) {
          queue.push(n);
          continue;
        }
        const d = Math.hypot(n.x - x, n.z - z);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
    }
    return best;
  }

  /**
   * The node a walker can stand on for a request at (x, y, z): `goalNode` within `NAV_SNAP_UNITS`, and when the request or the
   * node it resolves to is inside a lift shaft, the floor's doorway (`liftExit`), because the cab carries anyone in the shaft
   * away. `moved` says the shaft rule replaced the node and `requestedInShaft` whether the point asked for (not just the node
   * found) is in the footprint, so a caller can word its note exactly. Null when nothing is near enough; `trappedAtY` when the
   * request is in a shaft whose floor has no flat way out (the grid is built with the doors open, so a shut door is not the cause).
   *
   * There is no ceiling on how far the exit may be from the request, on purpose. Each doorway has only a few exit nodes, and a
   * request outside the footprint whose nearest node on that floor is a shaft node is moved the farthest (163 units at
   * `(-56, 192, 536)`, across to the far doorway; `nav-lift-exit.test.ts` records it). A ceiling would answer "no way out" for a
   * floor that has one, and falling back to the shaft node would bring back the cab-carries-you-off loop. Callers say where
   * the target went (the session's `note`).
   */
  standTarget(x: number, y: number, z: number): StandTarget | null {
    const node = this.onFloor(x, y, z) ?? this.nearest(x, y, z);
    if (!node || Math.hypot(node.x - x, node.z - z) > NAV_SNAP_UNITS) return null;
    const requestedInShaft = this.inShaft(x, z);
    if (!requestedInShaft && !this.inShaft(node.x, node.z)) return { node, moved: false, requestedInShaft };
    const exit = this.liftExit(node, x, z);
    return exit ? { node: exit, moved: true, requestedInShaft } : { node: null, trappedAtY: node.y };
  }

  /**
   * The node a goal resolves to: the nearest node of the floor asked for (within FLOOR_BAND_UNITS of `y`), else the nearest
   * node of any floor. Callers that name a floor (`standTarget`, a bot's repath goal) use this rule; `nearest` keeps
   * answering a walker's own floor. `nearest` stops at the first ring holding any node, so a floor below can win it.
   */
  goalNode(x: number, y: number, z: number): NavNode | null {
    return this.onFloor(x, y, z) ?? this.nearestOnFloor(x, y, z);
  }

  /**
   * The nearest node on the floor asked for, within NAV_SNAP_UNITS. The radius and the band filter the candidates before one
   * is picked, and the search keeps going past a ring that holds only candidates it cannot use: a ring can hold a node just
   * outside the radius while a node inside it sits in a later ring, and picking first and cutting off after answers nothing.
   */
  private onFloor(x: number, y: number, z: number): NavNode | null {
    const ci = Math.round((x - this.minX) / CELL);
    const cj = Math.round((z - this.minZ) / CELL);
    let best: NavNode | null = null;
    let bestD = Infinity;
    for (let r = 0; r <= 3; r++) {
      // a node outside the square of radius r-1 cells is at least (r-1) cells away, so it cannot beat a best within that
      if (best && bestD <= (r - 1) * CELL) break;
      for (let i = ci - r; i <= ci + r; i++) {
        for (let j = cj - r; j <= cj + r; j++) {
          if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue;
          for (const id of this.columns[i * this.nz + j]) {
            const n = this.nodes[id];
            if (Math.abs(n.y - y) > FLOOR_BAND_UNITS) continue;
            const h = Math.hypot(n.x - x, n.z - z);
            if (h > NAV_SNAP_UNITS) continue;
            const d = h + Math.abs(y - n.y) * 2;
            if (d < bestD) {
              bestD = d;
              best = n;
            }
          }
        }
      }
    }
    return best;
  }

  randomNode(random: () => number): NavNode {
    return this.nodes[Math.floor(random() * this.nodes.length)];
  }

  /**
   * A* over the grid. Returns the node sequence (excluding the start) or null. The search may expand every node once, so
   * a route across a bigger map (a long climb through a lift) is never cut short by a fixed limit. `ductCost` scales the
   * cost of steps inside a duct: under 1, a walker goes out of its way to come through one.
   */
  findPath(start: NavNode, goal: NavNode, maxExpand = this.nodes.length, ductCost = 1, route: Route = {}): NavNode[] | null {
    const reach = Math.min(1, ductCost); // keeps the estimate under the real cost
    if (start === goal) return [];
    const gen = ++this.gen;
    const open: number[] = [start.id];
    this.g[start.id] = 0;
    this.f[start.id] = this.h(start, goal) * reach;
    this.from[start.id] = -1;
    this.seen[start.id] = gen;
    let expanded = 0;
    while (open.length && expanded++ < maxExpand) {
      // small open sets: linear min is fast enough and keeps the code simple
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (this.f[open[k]] < this.f[open[bi]]) bi = k;
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === goal.id) return this.unwind(cur);
      this.closed[cur] = gen;
      for (const e of this.nodes[cur].edges) {
        if (this.closed[e.to] === gen) continue;
        const toll = tollOf(e, route, this.nodes[cur], this.nodes[e.to]);
        if (toll === null) continue;
        const ng = this.g[cur] + e.cost * (this.inDuct[cur] && this.inDuct[e.to] ? ductCost : 1) + toll;
        if (this.seen[e.to] === gen && ng >= this.g[e.to]) continue;
        if (this.seen[e.to] !== gen) open.push(e.to);
        this.seen[e.to] = gen;
        this.g[e.to] = ng;
        this.f[e.to] = ng + this.h(this.nodes[e.to], goal) * reach;
        this.from[e.to] = cur;
      }
    }
    return null;
  }

  private h(a: NavNode, b: NavNode): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  private unwind(id: number): NavNode[] {
    const out: NavNode[] = [];
    let cur = id;
    while (this.from[cur] !== -1) {
      out.push(this.nodes[cur]);
      cur = this.from[cur];
    }
    return out.reverse();
  }

  edgeBetween(a: NavNode, b: NavNode): NavEdge | undefined {
    return a.edges.find((e) => e.to === b.id);
  }
}
