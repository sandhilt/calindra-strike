import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CollisionWorld, getMaps, type Box } from '../src/index.ts';
import { MapBuilder } from '../src/maps/builder.ts';
import { BAY_ESCALATORS, BAY_FOOT_Z, DECK, SLAB } from '../src/maps/shopping-levels.ts';
import { shoppingOffices } from '../src/maps/shopping-offices.ts';

function overlap(a: Box, b: Box): boolean {
  return (['x', 'y', 'z'] as const).every((axis) => a.min[axis] < b.max[axis] && b.min[axis] < a.max[axis]);
}

const builder = new MapBuilder();
builder.mirrored(() => shoppingOffices(builder));
const offices = builder.boxes.filter((box) => box.solid);
const key = (box: Box) => JSON.stringify(box);

describe('Shopping offices', () => {
  for (const id of ['shopping', 'shopping-natal']) {
    const map = getMaps().find((candidate) => candidate.id === id);
    assert.ok(map);
    const world = new CollisionWorld(map);

    it(`${id} has one named room per half under the deck with no intersecting solids`, () => {
      const landmarks = map.features.filter((f) => f.kind === 'landmark' && f.name.startsWith('Sala de reuniões'));
      assert.deepEqual(landmarks.map(({ x, z }) => [x, z]), [[1272, -776], [-1272, 776]]);
      const roomBoxes = new Set(offices.map(key));
      const existing = map.boxes.filter((box) => box.solid && !roomBoxes.has(key(box)));
      const mapKeys = new Set(map.boxes.map(key));

      for (const box of offices) {
        assert.ok(mapKeys.has(key(box)));
        assert.ok(box.min.y >= 0 && box.max.y <= DECK - SLAB);
        assert.ok(!existing.some((other) => overlap(box, other)), JSON.stringify(box));
        assert.ok(!offices.some((other) => box !== other && overlap(box, other)), JSON.stringify(box));
        const ceiling = existing.find((other) => other.min.y === DECK - SLAB && other.max.y === DECK
          && other.min.x <= box.min.x && other.max.x >= box.max.x
          && other.min.z <= box.min.z && other.max.z >= box.max.z);
        assert.ok(ceiling, JSON.stringify(box));
      }
    });

    it(`${id} has two open doors and a 96-unit corridor toward each bay foot`, () => {
      const bay = BAY_ESCALATORS.find(({ travel }) => travel === 'up');
      assert.ok(bay);
      for (const sign of [1, -1]) {
        const clear = (x0: number, z0: number, x1: number, z1: number) => {
          const [ax, bx] = [x0 * sign, x1 * sign].sort((a, b) => a - b);
          const [az, bz] = [z0 * sign, z1 * sign].sort((a, b) => a - b);
          assert.ok(!world.overlaps(ax, 0, az, bx, 72, bz), `blocked at ${ax}, ${az} to ${bx}, ${bz}`);
        };
        clear(1224, -930, 1320, -690);
        clear(bay.x1 + 16, BAY_FOOT_Z, bay.x1 + 112, -600);
        clear(1224, -950, bay.x1 + 112, -854);
        for (const z of [-844, -708]) {
          assert.ok(world.hullOverlaps(sign * 1178, 0, sign * z, 72));
          assert.ok(world.hullOverlaps(sign * 1358, 0, sign * z, 72));
        }
      }
    });

    it(`${id} has two low solid ping-pong tops, with look-only nets`, () => {
      const tops = map.boxes.filter((box) => box.tint === 0x23754d);
      assert.equal(tops.length, 2);
      for (const top of tops) {
        assert.ok(top.solid && top.max.y >= 30 && top.max.y <= 34);
        assert.equal(top.max.x - top.min.x, 68);
        assert.equal(top.max.z - top.min.z, 120);
        const net = map.boxes.find((box) => box.tint === 0x383e47 && box.min.y === top.max.y && box.min.x === top.min.x);
        assert.ok(net && !net.solid);
      }
    });
  }
});
