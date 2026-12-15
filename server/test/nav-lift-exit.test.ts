import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps, inFootprint, type Box, type MapDef } from '@calindra-strike/shared';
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

// One 'floor' of a synthetic map: a slab with four walls round a lift footprint, so no flat walk leaves the shaft.
function walledInShaft(): MapDef {
  const base = getMaps().find((m) => m.id === 'forja');
  assert.ok(base);
  const slab = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: Box['mat']): Box => ({
    min: { x: x0, y: y0, z: z0 },
    max: { x: x1, y: y1, z: z1 },
    mat,
    solid: true,
    shootThrough: false,
    visible: true,
  });
  return {
    ...base,
    boxes: [
      slab(-400, -32, -400, 400, 0, 400, 'ground'),
      slab(-72, 0, -72, -56, 200, 72, 'concrete'),
      slab(56, 0, -72, 72, 200, 72, 'concrete'),
      slab(-72, 0, -72, 72, 200, -56, 'concrete'),
      slab(-72, 0, 56, 72, 200, 72, 'concrete'),
    ],
    lifts: [{ minX: -56, maxX: 56, minZ: -56, maxZ: 56, stops: [0], doors: [] }],
    props: [],
    supplies: [],
    interiors: [],
  };
}

describe('a shaft with no way out', () => {
  const map = walledInShaft();
  const nav = new NavGrid(new CollisionWorld(map), map);

  it('has a walkable node in the shaft and no exit from it', () => {
    const node = nav.nearest(0, 0, 0);
    assert.ok(node && nav.inShaft(node.x, node.z));
    assert.equal(nav.liftExit(node, 0, 0), null);
  });

  it('standTarget names the floor that is trapped instead of returning a node', () => {
    assert.deepEqual(nav.standTarget(0, 0, 0), { node: null, trappedAtY: 0 });
  });
});

for (const id of ['shopping', 'shopping-natal']) {
  const map = getMaps().find((m) => m.id === id);
  assert.ok(map, id);
  const nav = new NavGrid(new CollisionWorld(map), map);

  map.lifts.forEach((lift, index) => {
    const centreZ = (lift.minZ + lift.maxZ) / 2;
    const side = Math.sign(centreZ);
    // -z is north in this repo (shopping-levels.ts: the lift is "in the north half"), so the shaft at z -616 is the north one
    const name = side < 0 ? 'north' : 'south';
    // two points inside the footprint, towards the atrium side of the shaft
    const points = [side * 590, side * 616];

    describe(`the ${name} shaft (lifts[${index}]) of ${id}`, () => {
      for (const y of [0, 192, 384]) {
        for (const z of points) {
          it(`turns (0, ${z}) at y ${y} into an exit outside every footprint on the same floor`, () => {
            const t = nav.standTarget(0, y, z);
            assert.ok(t?.node, 'has an exit');
            assert.equal(t.moved, true);
            assert.equal(t.requestedInShaft, true);
            assert.ok(!inFootprint(lift, t.node.x, t.node.z), `exit ${t.node.x},${t.node.z} is in the footprint`);
            assert.ok(Math.abs(t.node.y - y) <= 18, `same floor: ${t.node.y} vs ${y}`);
          });
        }

        it(`picks the exit closest to the request at y ${y}, from the west and from the east of the shaft`, () => {
          const probe = nav.nearest(0, y, side * 590);
          assert.ok(probe && inFootprint(lift, probe.x, probe.z));
          // every node outside the footprint on this floor that touches a node inside it by a flat edge
          const exits = nav.nodes.filter(
            (n) =>
              !inFootprint(lift, n.x, n.z) &&
              Math.abs(n.y - probe.y) <= 18 &&
              n.edges.some((e) => {
                const to = nav.nodes[e.to];
                return !e.lift && !e.jump && inFootprint(lift, to.x, to.z) && Math.abs(to.y - probe.y) <= 18;
              }),
          );
          assert.ok(exits.length >= 2, 'the doorway has several exit nodes');
          for (const x of [-50, -30, -10, 10, 30, 50]) {
            const z = side * 600;
            const t = nav.standTarget(x, y, z);
            assert.ok(t?.node);
            const nearest = Math.min(...exits.map((n) => Math.hypot(n.x - x, n.z - z)));
            assert.equal(Math.hypot(t.node.x - x, t.node.z - z), nearest, `request x ${x}: exit ${t.node.x},${t.node.z}`);
            assert.equal(Math.sign(t.node.x), Math.sign(x), `exit ${t.node.x} is on the side of the request ${x}`);
          }
        });
      }
    });
  });

  describe(`how far standTarget moves a request on ${id}`, () => {
    // No cap on the distance, on purpose: each doorway has only a few exit nodes, and this request, outside the footprint
    // but whose nearest node at y 192 is a shaft node, is moved the farthest we know of (around 163 units, across the shaft
    // to its doorway). A cap below that would answer 'no walkable way out' for a floor that has one, and falling back to the
    // node inside the shaft brings the cab-carries-you-off bug back. The note names where the target went.
    it('moves an outside request whose nearest node is in the shaft by the longest known distance, and still finds the exit', () => {
      const t = nav.standTarget(-56, 192, 536);
      assert.ok(t?.node);
      assert.equal(t.moved, true);
      assert.equal(t.requestedInShaft, false);
      assert.equal(t.node.y, 192);
      const distance = Math.hypot(t.node.x + 56, t.node.z - 536);
      assert.ok(distance > 150 && distance < 170, `moved ${distance.toFixed(1)} units`);
    });
  });
}
