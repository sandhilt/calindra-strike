import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_SANDBOX, CollisionWorld, getMaps, type CardId } from '@calindra-strike/shared';
import { NavGrid } from '../src/nav.ts';

const map = getMaps().find((m) => m.id === 'base')!;
const nav = new NavGrid(new CollisionWorld(map), map);
const barriers = map.barriers ?? [];

/** The nodes walked to from the terminal with these cards in hand: a card door they do not open stays shut. */
function walk(held: readonly CardId[]) {
  const start = nav.nearestOnFloor(map.terminal!.x, map.terminal!.y, map.terminal!.z)!;
  return nav.reachableFrom(start, {
    doors: barriers.map((def) => (def.card && !held.includes(def.card) && !held.includes('master') ? Infinity : 0)),
    lockedFloors: (map.access?.liftCards ?? []).filter((rule) => !held.includes(rule.card)).map((rule) => rule.floor),
  });
}

const { room, console: desk } = BASE_SANDBOX;
const inRoom = (n: { x: number; y: number; z: number }) => n.y === room.y && n.x < room.maxX && n.x > room.minX && Math.abs(n.z) < room.maxZ;
const reaches = (nodes: ReturnType<typeof walk>, at: { x: number; y: number; z: number }, units: number) =>
  nodes.some((n) => Math.abs(n.y - at.y) < 40 && Math.hypot(n.x - at.x, n.z - at.z) < units);

test('the Sandbox card door is the only way in, and the card or root opens it', () => {
  // The room is on Ring 1: the lift rides down to it for the yellow card, and for root.
  assert.equal(walk(['yellow']).filter(inRoom).length, 0);
  for (const held of [['yellow', 'sandbox'], ['master']] as const) {
    const nodes = walk(held);
    assert.ok(reaches(nodes, desk, 90), `the console with ${held.join(' and ')}`);
  }
});

test('every Sandbox card spot is walked to with no card in hand', () => {
  const nodes = walk([]);
  for (const spot of map.access!.cardSpots.filter((s) => s.card === 'sandbox')) {
    assert.ok(reaches(nodes, spot, 62), spot.name);
  }
});
