import assert from 'node:assert/strict';
import { it } from 'node:test';
import { CollisionWorld, getMaps, inYard, ZOMBIE_SCATTER_UNITS } from '@calindra-strike/shared';
import { scatterFootings, type Footing } from '../src/foot-spawn.ts';
import { NavGrid } from '../src/nav.ts';
import { seededRandom } from './helpers.ts';

const map = getMaps().find((m) => m.id === 'servidores')!;
const nav = new NavGrid(new CollisionWorld(map), map);
const terminal = map.terminal!;
const start = nav.nearestOnFloor(terminal.x, terminal.y, terminal.z)!;
/** Every spot the scatter may use: the terminal floor, reachable from it, outside ducts and shafts. */
const floor = nav.reachableFrom(start).filter((n) => n.y === start.y && !nav.inDuct[n.id] && !nav.inShaft(n.x, n.z));
/** The closest two places, by a plain loop (a spread of a whole floor overflows the stack). */
function closest(spots: readonly Footing[]): number {
  let best = Infinity;
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) best = Math.min(best, Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z));
  }
  return best;
}

it('spreads people at least ZOMBIE_SCATTER_UNITS apart on the terminal floor when there is room, the same way for the same draws', () => {
  const spots = scatterFootings(nav, terminal, 5, seededRandom(9));
  assert.equal(spots.length, 5);
  assert.ok(closest(spots) >= ZOMBIE_SCATTER_UNITS, `closest pair ${closest(spots)} units`);
  assert.ok(spots.every((s) => s.y === start.y), 'one floor');
  assert.deepEqual(scatterFootings(nav, terminal, 5, seededRandom(9)), spots);
});

it('puts every place on a walkable spot outside the ducts and the lift shafts', () => {
  for (const spot of scatterFootings(nav, terminal, 40, seededRandom(2))) {
    const node = nav.nearestOnFloor(spot.x, spot.y, spot.z)!;
    assert.ok(!nav.inDuct[node.id] && !nav.inShaft(spot.x, spot.z), `${spot.x},${spot.z}`);
  }
});

it('draws each place at random, so the draw changes where the second person lands', () => {
  const low = scatterFootings(nav, terminal, 2, () => 0);
  const high = scatterFootings(nav, terminal, 2, () => 0.999);
  assert.notEqual(`${low[1].x},${low[1].z}`, `${high[1].x},${high[1].z}`);
});

it('relaxes the gap on a crowded floor until every free spot is taken, and never gives one spot twice', () => {
  const all = scatterFootings(nav, terminal, 100_000, seededRandom(5));
  assert.equal(all.length, floor.length, 'the whole floor is used');
  assert.ok(closest(all) < ZOMBIE_SCATTER_UNITS, 'the gap relaxed to fit');
  assert.equal(new Set(all.map((s) => `${s.x},${s.z}`)).size, all.length);
});

it('nobody opens a round of the base out in the minefield', () => {
  const map = getMaps().find((m) => m.id === 'base')!;
  const grid = new NavGrid(new CollisionWorld(map), map);
  assert.ok(grid.reachableFrom(grid.nearestOnFloor(0, 0, 0)!).some((n) => !inYard(map, n)), 'the grid does reach the sand');
  for (const spot of scatterFootings(grid, map.terminal!, 40, seededRandom(4))) assert.ok(inYard(map, spot));
});
