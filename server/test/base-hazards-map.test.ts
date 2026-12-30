import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, getMaps, type Vec3 } from '@calindra-strike/shared';
import { BASE_HAZARDS, type HazardRoom } from '../../shared/src/maps/base/hazards.ts';
import { scale } from '../../shared/src/maps/base/geometry.ts';
import { insideBox, restingBarrier } from '../../shared/src/base/barriers.ts';
import { DUCK_HEIGHT, PLAYER_RADIUS, STEP_SIZE } from '../../shared/src/constants.ts';
import { BLAZE_UNITS } from '../../shared/src/base/hazards/accidents.ts';
import { ventIn } from '../../shared/src/base/hazards/duct-events.ts';
import { LAVA_REACH_UNITS } from '../../shared/src/base/hazards/lava.ts';
import { MINE_TRIGGER_UNITS } from '../../shared/src/base/hazards/minefield.ts';
import { SHOCK_RADIUS_DRY_UNITS, SHOCK_RADIUS_WET_UNITS } from '../../shared/src/base/hazards/shock.ts';
import { NavGrid, type NavNode } from '../src/nav.ts';

/** Reach of a player's use: the valve, breakers and rubble are worked from this far. Units. */
const WORK_REACH_UNITS = 96;
/** A cask tip hurts within this of the cask, as the preview's hot-spot test uses. Units. */
const CASK_REACH_UNITS = 200;
/** A seep weeps within this of its place. Units. */
const SEEP_REACH_UNITS = 170;
/** Vertical band a radiation level, seep or lava disc reaches above and below its place. Units. */
const BAND_UNITS = 120;
/** Nodes closer in height than this are one storey. Units. */
const STOREY_GAP_UNITS = 60;
/** Grid of the crouched walk, and the longest crouched walk from a standing place. Units. */
const CRAWL_CELL_UNITS = 16;
const CRAWL_REACH_UNITS = 1500;
/** The round-start footing: the patio, where round start sends everyone (preview 228, -640). */
const PATIO = { x: scale(228), y: 0, z: scale(-640) };

const map = getMaps().find((m) => m.id === 'base')!;
const world = new CollisionWorld(map);
// Duct grilles count as open for the crouched walk.
world.barriers = (map.barriers ?? []).map((def) => (def.kind === 'grille' ? { ...restingBarrier(def), open: true, from: 1 } : restingBarrier(def)));
const nav = new NavGrid(world, map);

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const position = ({ x, y, z }: Vec3): string => `${x}, ${y}, ${z}`;

/** Ids of the nav nodes reachable on foot from `start`, skipping the nodes `blocked` excludes. */
function explore(start: NavNode, blocked: (node: NavNode) => boolean): Set<number> {
  const seen = new Set<number>([start.id]);
  const queue: NavNode[] = [start];
  for (let i = 0; i < queue.length; i++) {
    for (const edge of queue[i].edges) {
      const next = nav.nodes[edge.to];
      if (seen.has(next.id) || blocked(next)) continue;
      seen.add(next.id);
      queue.push(next);
    }
  }
  return seen;
}

function standingNode(at: Vec3, reach: number): NavNode {
  const node = nav.nearestOnFloor(at.x, at.y, at.z);
  assert.ok(node, `no standing place at ${position(at)}`);
  assert.ok(Math.abs(node.y - at.y) <= STEP_SIZE && distance(node, at) <= reach,
    `nearest standing place ${position(node)} is too far from ${position(at)}`);
  return node;
}

assert.ok(map.terminal, 'base has a terminal');
const terminalFooting = standingNode(map.terminal, WORK_REACH_UNITS);
const reachable = explore(terminalFooting, () => false);
const reachableNodes = nav.nodes.filter((node) => reachable.has(node.id));

/** A place on the crouched walk: a body of crouched height standing at (x, y, z) that a crouched walk reaches from a standing place. */
interface Crawl extends Vec3 {
  readonly dist: number;
  readonly ix: number;
  readonly iz: number;
}

const gridX0 = map.bounds.minX;
const gridZ0 = map.bounds.minZ;
const gridRows = Math.ceil((map.bounds.maxZ - gridZ0) / CRAWL_CELL_UNITS);
const gridCols = Math.ceil((map.bounds.maxX - gridX0) / CRAWL_CELL_UNITS);
const cellFloors = new Map<number, number[]>();

/** Floors on which a crouched body fits at a grid cell, highest first. Memoised per cell. */
function floorsAt(ix: number, iz: number): number[] {
  const id = ix * gridRows + iz;
  const known = cellFloors.get(id);
  if (known) return known;
  const x = gridX0 + (ix + 0.5) * CRAWL_CELL_UNITS;
  const z = gridZ0 + (iz + 0.5) * CRAWL_CELL_UNITS;
  const found: number[] = [];
  let y = Infinity;
  for (;;) {
    const floor = world.groundBelow(x, y, z, PLAYER_RADIUS);
    if (floor === -Infinity) break;
    if (!world.hullOverlaps(x, floor, z, DUCK_HEIGHT) && !found.some((f) => Math.abs(f - floor) < 0.5)) found.push(floor);
    y = floor - 0.5;
  }
  cellFloors.set(id, found);
  return found;
}

/** Every crouched place a crouched walk reaches from a standing place within the reach. Filled once and shared. */
const crawl: readonly Crawl[] = (() => {
  const seen = new Map<string, Crawl>();
  const queue: Crawl[] = [];
  const keyOf = (ix: number, iz: number, y: number): string => `${ix}:${iz}:${Math.round(y * 2)}`;
  for (const node of reachableNodes) {
    const ix = Math.floor((node.x - gridX0) / CRAWL_CELL_UNITS);
    const iz = Math.floor((node.z - gridZ0) / CRAWL_CELL_UNITS);
    const key = keyOf(ix, iz, node.y);
    if (seen.has(key)) continue;
    const place: Crawl = { x: node.x, y: node.y, z: node.z, dist: 0, ix, iz };
    seen.set(key, place);
    queue.push(place);
  }
  const steps: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let head = 0; head < queue.length; head++) {
    const from = queue[head];
    for (const [dx, dz] of steps) {
      const ix = from.ix + dx;
      const iz = from.iz + dz;
      if (ix < 0 || iz < 0 || ix >= gridCols || iz >= gridRows) continue;
      const dist = from.dist + CRAWL_CELL_UNITS * (dx && dz ? Math.SQRT2 : 1);
      if (dist > CRAWL_REACH_UNITS) continue;
      const x = gridX0 + (ix + 0.5) * CRAWL_CELL_UNITS;
      const z = gridZ0 + (iz + 0.5) * CRAWL_CELL_UNITS;
      for (const y of floorsAt(ix, iz)) {
        if (Math.abs(y - from.y) > STEP_SIZE) continue;
        const key = keyOf(ix, iz, y);
        if (seen.has(key)) continue;
        const place: Crawl = { x, y, z, dist, ix, iz };
        seen.set(key, place);
        queue.push(place);
      }
    }
  }
  return queue;
})();

/** A hazard that hurts or spreads over an area, as a predicate on a place. */
interface Area {
  readonly name: string;
  /** Lasts for good: the storey it cuts off stays cut. Timed events may cut a route for as long as they last. */
  readonly permanent: boolean;
  /** Whether a person at this place is in the area. */
  readonly covers: (at: Vec3) => boolean;
  /** The widest reach, for the footing checks. */
  readonly wide: (at: Vec3) => boolean;
}

/** Where the water of the S4 lakes rests (preview). */
const LAKE_SURFACE_Y = -873;

function areaOf(name: string, permanent: boolean, covers: (at: Vec3) => boolean, wide = covers): Area {
  return { name, permanent, covers, wide };
}

const areas: Area[] = [
  ...BASE_HAZARDS.water.map((zone, i) => areaOf(`water ${i}`, false,
    (at) => insideBox(zone.box, at) && at.y <= zone.floor + zone.rise)),
  ...BASE_HAZARDS.lava.drains.map((drain, i) => areaOf(`lava drain ${i}`, false,
    (at) => flat(at, drain) <= LAVA_REACH_UNITS - 6 && Math.abs(at.y - BASE_HAZARDS.lava.floorY) <= 18)),
  ...BASE_HAZARDS.radiation.map((source, i) => areaOf(`radiation ${i}`, true,
    (at) => flat(at, source.at) <= source.radius && Math.abs(at.y - source.at.y) <= BAND_UNITS)),
  ...BASE_HAZARDS.seeps.map((seep, i) => areaOf(`seep ${i}`, false,
    (at) => flat(at, seep.at) <= SEEP_REACH_UNITS && Math.abs(at.y - seep.at.y) <= BAND_UNITS)),
  ...BASE_HAZARDS.casks.map((cask, i) => areaOf(`cask ${i}`, false,
    (at) => flat(at, cask) <= CASK_REACH_UNITS && Math.abs(at.y - cask.y) <= 50)),
  ...BASE_HAZARDS.wrecks.map((wreck, i) => areaOf(`wreck ${i}`, false,
    (at) => flat(at, wreck.at) <= BLAZE_UNITS && at.y > -20 && at.y < 60)),
  ...BASE_HAZARDS.cables.map((cable, i) => areaOf(`cable ${i}`, false,
    (at) => distance(at, cable.at) <= SHOCK_RADIUS_DRY_UNITS, (at) => distance(at, cable.at) <= SHOCK_RADIUS_WET_UNITS)),
  ...BASE_HAZARDS.ducts.map((duct, i) => areaOf(`duct ${i}`, false, (at) => ventIn(duct, at))),
  ...BASE_HAZARDS.nitrogenRooms.map((room: HazardRoom) => areaOf(`nitrogen ${room.name}`, false, (at) => insideBox(room, at))),
];

/** Storey index per height: heights closer than the gap share one storey. */
function storeyIndex(): (y: number) => number {
  const heights = [...new Set(nav.nodes.map((node) => node.y))].sort((a, b) => a - b);
  const storeyOf = new Map<number, number>();
  let storey = 0;
  heights.forEach((y, i) => {
    if (i > 0 && y - heights[i - 1] > STOREY_GAP_UNITS) storey++;
    storeyOf.set(y, storey);
  });
  return (y) => storeyOf.get(y) ?? -1;
}
const storeyOf = storeyIndex();

test('every place a player works is on foot from the terminal', () => {
  const valve = BASE_HAZARDS.valve.at;
  const valveNode = standingNode(valve, BASE_HAZARDS.valve.reach);
  assert.ok(reachable.has(valveNode.id), `valve at ${position(valve)} is not on foot from the terminal`);

  for (const breaker of BASE_HAZARDS.breakers) {
    const node = standingNode(breaker.at, WORK_REACH_UNITS);
    assert.ok(reachable.has(node.id), `breaker at ${position(breaker.at)} is not on foot from the terminal`);
  }

  for (const [i, box] of BASE_HAZARDS.rubble.entries()) {
    const near = reachableNodes.some((node) => Math.abs(node.y - box.minY) <= STEP_SIZE
      && Math.hypot(Math.max(box.minX - node.x, 0, node.x - box.maxX), Math.max(box.minZ - node.z, 0, node.z - box.maxZ)) <= WORK_REACH_UNITS);
    assert.ok(near, `rubble site ${i} has no reachable place within ${WORK_REACH_UNITS} units`);
  }
});

test('every damage area holds a place a crouched body can reach from the terminal', () => {
  const uncovered = areas.filter((area) => !crawl.some((place) => area.covers(place))).map((area) => area.name);
  assert.deepEqual(uncovered, [], 'damage areas with no crouched place reachable from the terminal');
});

test('no damage area covers the terminal footing or the round-start footing in the calm', () => {
  const patio = standingNode(PATIO, WORK_REACH_UNITS);
  assert.ok(reachable.has(patio.id), 'the patio is on foot from the terminal');
  const onTerminal = areas.filter((area) => area.wide(terminalFooting)).map((area) => area.name);
  const onPatio = areas.filter((area) => area.wide(patio)).map((area) => area.name);
  assert.deepEqual(onTerminal, [], 'areas covering the terminal footing');
  assert.deepEqual(onPatio, [], 'areas covering the round-start footing');
});

test('no permanent damage area cuts a storey off from the terminal', () => {
  const full = new Set([...reachable].map((id) => storeyOf(nav.nodes[id].y)));
  for (const area of areas) {
    if (!area.permanent) continue;
    const without = explore(terminalFooting, (node) => area.wide(node));
    const kept = new Set([...without].map((id) => storeyOf(nav.nodes[id].y)));
    for (const storey of full) {
      assert.ok(kept.has(storey), `${area.name} cuts storey ${storey} off from the terminal`);
    }
  }
});

test('every pool rises over a floor people walk on, and the lakes hold water when dry', () => {
  for (const [i, zone] of BASE_HAZARDS.water.entries()) {
    const wet = crawl.filter((place) => insideBox(zone.box, place));
    if (zone.floor === LAKE_SURFACE_Y) assert.ok(wet.some((place) => place.y < zone.floor - DUCK_HEIGHT), `lake ${i} is dry`);
    else assert.ok(wet.some((place) => Math.abs(place.y - zone.floor) <= STEP_SIZE), `no floor under pool ${i}`);
  }
});

test('each mine lies outside the walls on the sand, and no two overlap', () => {
  const inside = BASE_HAZARDS.mines.filter((m) => Math.abs(m.x) <= map.bounds.maxX && Math.abs(m.z) <= map.bounds.maxZ);
  assert.deepEqual(inside, [], 'mines inside the walls');
  for (const mine of BASE_HAZARDS.mines) {
    assert.equal(mine.y, 0, `mine at ${position(mine)} is not on the sand`);
    assert.equal(world.groundBelow(mine.x, 1, mine.z, PLAYER_RADIUS), -Infinity, `a structure lies under the mine at ${position(mine)}`);
  }
  let closest = Infinity;
  for (let i = 0; i < BASE_HAZARDS.mines.length; i++) {
    for (let j = i + 1; j < BASE_HAZARDS.mines.length; j++) {
      closest = Math.min(closest, flat(BASE_HAZARDS.mines[i], BASE_HAZARDS.mines[j]));
    }
  }
  assert.ok(closest > 2 * MINE_TRIGGER_UNITS, `two mines are ${closest} apart`);
});
