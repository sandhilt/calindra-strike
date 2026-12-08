import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps, inFootprint } from '@calindra-strike/shared';
import { NAV_SNAP_UNITS, NavGrid } from '../src/nav.ts';

for (const id of ['shopping', 'shopping-natal']) {
  const map = getMaps().find((m) => m.id === id);
  assert.ok(map, id);
  const nav = new NavGrid(new CollisionWorld(map), map);
  const inAnyShaft = (x: number, z: number) => map.lifts.some((l) => inFootprint(l, x, z));

  describe(`liftExit on ${id}`, () => {
    for (const y of [0, 192, 384]) {
      it(`turns a point in the shaft at y ${y} into a node outside it, on the same floor`, () => {
        const target = nav.nearest(0, y, -590);
        assert.ok(target && inAnyShaft(target.x, target.z), 'the target node is in the shaft');
        const exit = nav.liftExit(target, 0, -590);
        assert.ok(exit, 'has an exit');
        assert.ok(!inAnyShaft(exit.x, exit.z), `exit ${exit.x},${exit.z} is outside every shaft`);
        assert.ok(Math.abs(exit.y - target.y) <= 18, `same floor: ${exit.y} vs ${target.y}`);
        assert.ok(nav.findPath(target, exit), 'the exit is reachable on foot from the shaft');
      });
    }

    it('leaves a node outside the shaft alone', () => {
      const node = nav.nearest(0, 0, -300);
      assert.ok(node);
      assert.equal(nav.liftExit(node, 0, -300), node);
    });
  });

  describe(`standTarget on ${id}`, () => {
    it('keeps a walkable point outside the shaft as it is', () => {
      const t = nav.standTarget(0, 0, -300);
      assert.ok(t?.node);
      assert.equal(t.moved, false);
      assert.equal(t.requestedInShaft, false);
    });

    for (const y of [0, 192, 384]) {
      it(`moves a point in the shaft at y ${y} to its doorway and says the request was inside`, () => {
        const t = nav.standTarget(0, y, -590);
        assert.ok(t?.node);
        assert.equal(t.moved, true);
        assert.equal(t.requestedInShaft, true);
        assert.ok(!inAnyShaft(t.node.x, t.node.z));
        assert.ok(Math.abs(t.node.y - y) <= 18);
      });
    }

    it('moves a point just outside the footprint whose nearest node is in the shaft, saying the request was outside', () => {
      const t = nav.standTarget(-68, 0, -648);
      assert.ok(t?.node);
      assert.ok(!inAnyShaft(-68, -648));
      assert.equal(t.moved, true);
      assert.equal(t.requestedInShaft, false);
      assert.ok(!inAnyShaft(t.node.x, t.node.z));
    });

    it('resolves nothing beyond the snap radius', () => {
      assert.ok(NAV_SNAP_UNITS > 0);
      assert.equal(nav.standTarget(0, 0, -2000), null);
    });
  });
}
