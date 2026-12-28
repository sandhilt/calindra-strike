import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_FLOOD_HEIGHT_UNITS, getMaps, type MapDef } from '@calindra-strike/shared';
import { CollisionWorld } from '@calindra-strike/shared';
import { NavGrid, type NavNode } from '../src/nav.ts';
import { buildShelterField, chooseShelters, shelterFieldOf, shelterSearchCount, walkTo } from '../src/shelter-field.ts';

/** A line of nodes along x at height y: each walks to its neighbours, both ways. */
function line(count: number, y: number, spacing = 40): NavNode[] {
  const nodes: NavNode[] = [];
  for (let i = 0; i < count; i++) nodes.push({ id: i, x: i * spacing, y, z: 0, edges: [] });
  for (const n of nodes) {
    if (n.id > 0) n.edges.push({ to: n.id - 1, cost: spacing, jump: false });
    if (n.id < count - 1) n.edges.push({ to: n.id + 1, cost: spacing, jump: false });
  }
  return nodes;
}

describe('chooseShelters', () => {
  it('takes one shelter per spacing, only above the flood line', () => {
    const nodes = line(10, ERUPTION_FLOOD_HEIGHT_UNITS, 20);
    const nav = { nodes, inShaft: () => false };
    const sites = chooseShelters(nav);
    // spacing 40 with nodes 20 apart: every other node
    assert.deepEqual(sites.map((n) => n.id), [0, 2, 4, 6, 8]);
    assert.deepEqual(chooseShelters({ nodes: line(5, 0), inShaft: () => false }), []);
  });

  it('skips nodes inside a lift shaft', () => {
    const nodes = line(4, 40, 100);
    assert.deepEqual(chooseShelters({ nodes, inShaft: (x) => x === 100 }).map((n) => n.id), [0, 2, 3]);
  });
});

describe('the shelter field', () => {
  it('gives each node its distance to a shelter and the first step towards it', () => {
    const nodes = line(6, 40, 40);
    const field = buildShelterField(nodes, [nodes[5]]);
    assert.equal(field.dist[0][5], 0);
    assert.equal(field.dist[0][0], 5 * 40);
    assert.deepEqual(walkTo(field, 0, 0), [1, 2, 3, 4, 5]);
    assert.deepEqual(walkTo(field, 0, 5), []);
  });

  it('reports no walk to a node cut off from the shelter', () => {
    const nodes = line(4, 40);
    nodes[1].edges = [];
    nodes[2].edges = [{ to: 3, cost: 40, jump: false }];
    nodes[3].edges = [{ to: 2, cost: 40, jump: false }];
    const field = buildShelterField(nodes, [nodes[3]]);
    assert.equal(walkTo(field, 0, 0), null);
    assert.equal(field.dist[0][0], Infinity);
  });

  it('is built once per grid and reused, so a match runs no search of its own', () => {
    const map = getMaps().find((m) => m.id === 'forja-vulcao') as MapDef;
    const nav = new NavGrid(new CollisionWorld(map), map);
    const before = shelterSearchCount();
    const first = shelterFieldOf(nav);
    const built = shelterSearchCount() - before;
    assert.equal(built, first.sites.length, 'one search per shelter');
    assert.ok(first.sites.length > 1, 'the Forja has several shelters');
    for (let i = 0; i < 1000; i++) assert.equal(shelterFieldOf(nav), first);
    assert.equal(shelterSearchCount() - before, built, 'no search after the first build');
  });
});
