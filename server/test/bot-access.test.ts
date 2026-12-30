import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CollisionWorld, getMaps, helicopterBox, type Vec3 } from '@calindra-strike/shared';
import { readOpeners, tripTo, type CardAccess } from '../src/bot-access.ts';
import { NavGrid } from '../src/nav.ts';

const map = getMaps().find((entry) => entry.id === 'base');
assert.ok(map);
const world = new CollisionWorld(map);
const nav = new NavGrid(world, map);
const at = (x: number, y = 0, z = 0): Vec3 => ({ x, y, z });

describe('card access trips', () => {
  const site = at(1000);
  const blueCard = { card: 'blue' as const, at: at(400) };

  it('goes straight without a card when the way is open', () => {
    const access: CardAccess = { openers: () => [], held: () => [], lying: [] };
    assert.deepEqual(tripTo({ id: 1, state: at(0) }, site, access, new Set()), { cost: 1000, fetch: null });
  });

  it('goes straight with a card in hand or through a card lying on the way', () => {
    const access: CardAccess = { openers: () => ['blue'], held: (id) => id === 1 ? ['blue'] : [], lying: [blueCard] };
    assert.deepEqual(tripTo({ id: 1, state: at(0) }, site, access, new Set()), { cost: 1000, fetch: null });
    const emptyHand: CardAccess = { ...access, openers: (point) => point.x === 400 ? [] : ['blue'], held: () => [] };
    const trip = tripTo({ id: 1, state: at(0) }, site, emptyHand, new Set());
    assert.deepEqual(trip, { cost: 1000, fetch: blueCard });
  });

  it('uses a blue card to reach the yellow card, then the yellow card to reach the place', () => {
    const access: CardAccess = {
      openers: (point) => point.x === site.x ? ['yellow'] : point.x === 700 ? ['blue'] : [],
      held: () => [],
      lying: [{ card: 'blue', at: at(400) }, { card: 'yellow', at: at(700) }],
    };
    assert.deepEqual(tripTo({ id: 1, state: at(0) }, site, access, new Set()), { cost: 1000, fetch: access.lying[0] });
  });

  it('returns null when another person holds the needed card or a bot is already fetching it', () => {
    const access: CardAccess = { openers: () => ['blue'], held: (id) => id === 2 ? ['blue'] : [], lying: [blueCard] };
    assert.equal(tripTo({ id: 1, state: at(0) }, site, access, new Set()), null);
    assert.equal(tripTo({ id: 1, state: at(0) }, site, { ...access, held: () => [] }, new Set(['blue'])), null);
  });
});

describe('Base Militar access flood', () => {
  it('reports the card openers on each storey', () => {
    const openers = readOpeners(map, nav);
    assert.deepEqual(openers(at(0, -640, 0)).toSorted(), ['master', 'yellow']);
    assert.deepEqual(openers(at(0, -860, 0)), ['master']);
    assert.deepEqual(openers(at(0, 0, 0)), []);
  });
});

describe('Base Militar navigation', () => {
  it('gets out of the pit to the pad over a ducked edge', () => {
    assert.ok(map.escape);
    const from = nav.nearestInReach(-800, 0, -150, -24);
    const to = nav.nearestOnFloor(map.escape.x, map.escape.y, map.escape.z);
    assert.ok(from && to);
    const path = nav.findPath(from, to);
    assert.ok(path);
    assert.ok(path.some((node, index) => nav.edgeBetween(index === 0 ? from : path[index - 1], node)?.duck), 'pit exit needs a ducked jump');
  });

  it('routes around a parked helicopter box', () => {
    assert.ok(map.rescue);
    const box = helicopterBox(map.rescue.helicopterPad, { phase: 'ok', sinceTick: 0, breakAtTick: 1000, takeOffAtTick: null });
    assert.ok(box);
    const from = nav.nearestOnFloor(map.rescue.helicopterPad.x - 500, map.rescue.helicopterPad.y, map.rescue.helicopterPad.z);
    const to = nav.nearestOnFloor(map.rescue.helicopterPad.x + 500, map.rescue.helicopterPad.y, map.rescue.helicopterPad.z);
    assert.ok(from && to);
    const path = nav.findPath(from, to, undefined, 1, { solids: [box] });
    assert.ok(path);
    assert.ok(path.every((node) => !(node.x > box.minX - 16 && node.x < box.maxX + 16 && node.z > box.minZ - 16 && node.z < box.maxZ + 16 && node.y < box.maxY && node.y + 72 > box.minY)));
  });

  it('does not return the node behind the wall as an in-reach start', () => {
    const node = nav.nearestInReach(1776, 0, 1373, -24);
    assert.ok(node);
    assert.notEqual(nav.nearest(1776, 0, 1373, -24)?.id, node.id);
  });
});
