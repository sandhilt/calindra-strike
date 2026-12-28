import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_FLOOD_HEIGHT_UNITS } from '@calindra-strike/shared';
import { rankShelters, shelterNodes } from '../src/shelter.ts';
import type { NavNode } from '../src/nav.ts';

const node = (id: number, x: number, y: number, z: number): NavNode => ({ id, x, y, z, edges: [] });

describe('shelterNodes', () => {
  it('keeps the nodes at or above the flood line and outside the lift shafts', () => {
    const nodes = [node(0, 0, 0, 0), node(1, 10, ERUPTION_FLOOD_HEIGHT_UNITS, 0), node(2, 500, 40, 0), node(3, 900, 40, 0)];
    const kept = shelterNodes(nodes, (x) => x === 500);
    assert.deepEqual(kept.map((n) => n.id), [1, 3]);
  });
});

describe('rankShelters', () => {
  const from = { x: 0, y: 0, z: 0 };

  it('orders the free candidates by distance, height counting double', () => {
    const near = node(1, 100, 40, 0); // 100 + 80 = 180
    const flat = node(3, 190, 0, 0); // 190
    const far = node(2, 150, 28, 0); // 150 + 56 = 206
    assert.deepEqual(rankShelters(from, [far, near, flat], () => true).map((n) => n.id), [1, 3, 2]);
  });

  it('leaves out the candidates that are not free', () => {
    const a = node(1, 100, 40, 0);
    const b = node(2, 200, 40, 0);
    assert.deepEqual(rankShelters(from, [a, b], (n) => n.id !== 1).map((n) => n.id), [2]);
  });
});
