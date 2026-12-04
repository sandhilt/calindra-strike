import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CollisionWorld, getMaps, inSiteReach, PLANT_HOLD_MARGIN_UNITS, STAND_HEIGHT, type Box } from '../src/index.ts';
import { MapBuilder } from '../src/maps/builder.ts';
import { BAY_ESCALATORS, BAY_FOOT_Z, DECK, SLAB } from '../src/maps/shopping-levels.ts';
import { OFFICE_TINTS, shoppingOffices } from '../src/maps/shopping-offices.ts';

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
      assert.deepEqual(landmarks.map(({ x, z }) => [x, z]), [[1184, -776], [-1184, 776]]);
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

    it(`${id} plants its bugs in the meeting rooms, one disc per room for each defending team`, () => {
      const east = offices.filter((box) => box.min.x > 0);
      const left = Math.min(...east.map((box) => box.min.x)) + 8;
      const right = Math.max(...east.map((box) => box.max.x)) - 8;
      const front = Math.max(...east.map((box) => box.max.z)) - 8;
      const back = Math.min(...east.map((box) => box.min.z)) + 8;
      assert.ok(map.defuseSites);
      for (const sites of map.defuseSites) {
        assert.deepEqual(sites.map((site) => site.label), ['A', 'B']);
        const rooms = sites.map((site) => (site.x > 0 ? 1 : -1));
        assert.deepEqual(rooms.toSorted(), [-1, 1], 'a disc in each room');
        for (const site of sites) {
          const turn = site.x > 0 ? 1 : -1;
          const [x, z] = [site.x * turn, site.z * turn];
          // The whole disc lies on the room floor, so a bug cannot be planted through a wall or from the atrium.
          assert.ok(x - site.radius >= left && x + site.radius <= right, `site ${site.label} leaves the room sideways`);
          assert.ok(z - site.radius >= back && z + site.radius <= front, `site ${site.label} leaves the room through a wall`);
          assert.equal(site.y, 0);
          assert.equal(world.hullOverlaps(site.x, site.y, site.z, STAND_HEIGHT), false, 'the planter stands in the clear');
          for (let turnAngle = 0; turnAngle < 8; turnAngle++) {
            const hold = site.radius - PLANT_HOLD_MARGIN_UNITS;
            const px = site.x + hold * Math.cos(turnAngle * Math.PI / 4);
            const pz = site.z + hold * Math.sin(turnAngle * Math.PI / 4);
            assert.equal(world.hullOverlaps(px, site.y, pz, STAND_HEIGHT), false, `hold point ${turnAngle} of ${site.label} is blocked`);
            assert.ok(inSiteReach(site, site.radius, { x: px, y: 0, z: pz }));
          }
        }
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
        clear(1136, -930, 1232, -706);
        clear(bay.x1 + 16, BAY_FOOT_Z, bay.x1 + 112, -600);
        clear(1136, -950, bay.x1 + 112, -854);
        for (const z of [-844, -708]) {
          assert.ok(world.hullOverlaps(sign * 1060, 0, sign * z, 72));
          assert.ok(world.hullOverlaps(sign * 1308, 0, sign * z, 72));
        }
      }
    });

    it(`${id} rooms are roomy and balanced about their doors`, () => {
      const east = offices.filter((box) => box.min.x > 0);
      const left = Math.min(...east.map((box) => box.min.x));
      const right = Math.max(...east.map((box) => box.max.x));
      assert.ok(right - left >= 440, 'at least 440 units across');
      const centre = (left + right) / 2;
      // Furniture stands on both sides of the walkway, and neither wing holds more than a third more floor area than the other.
      const wings = [0, 0];
      for (const box of east) {
        if (box.max.y > 60 || box.max.x - box.min.x > 200) continue;
        const area = (box.max.x - box.min.x) * (box.max.z - box.min.z);
        wings[(box.min.x + box.max.x) / 2 < centre ? 0 : 1] += area;
      }
      assert.ok(wings[0] > 0 && wings[1] > 0);
      assert.ok(Math.max(...wings) / Math.min(...wings) <= 1.35, JSON.stringify(wings));
      const lamps = map.boxes.filter((box) => box.mat === 'lamp' && box.min.x >= left && box.max.x <= right && box.min.z > -848 && box.max.z < -704);
      assert.deepEqual(lamps.map((box) => (box.min.x + box.max.x) / 2).sort((a, b) => a - b), [centre - 132, centre, centre + 132]);
    });

    it(`${id} keeps the walkway clear and the furniture inside the room`, () => {
      const east = offices.filter((box) => box.min.x > 0);
      const left = Math.min(...east.map((box) => box.min.x));
      const right = Math.max(...east.map((box) => box.max.x));
      const centre = (left + right) / 2;
      const isWall = (box: Box) => box.max.y - box.min.y >= 72 && (box.max.x - box.min.x === 8 || box.max.z - box.min.z === 8);
      const walls = east.filter(isWall);
      const furniture = east.filter((box) => !isWall(box));
      const innerZ0 = Math.min(...walls.map((box) => box.max.z - 8)) + 8;
      const innerZ1 = Math.max(...walls.map((box) => box.min.z + 8)) - 8;
      for (const box of furniture) {
        assert.ok(box.min.x >= left + 8 && box.max.x <= right - 8 && box.min.z >= innerZ0 && box.max.z <= innerZ1, JSON.stringify(box));
        if (box.solid) assert.ok(box.max.x <= centre - 48 || box.min.x >= centre + 48, `solid in the walkway: ${JSON.stringify(box)}`);
      }
    });

    it(`${id} seats one chair at each computer and the laptop, facing a centred table`, () => {
      const seats = map.boxes.filter((box) => box.tint === OFFICE_TINTS.chairSeat && box.max.x - box.min.x === 16);
      assert.equal(seats.length, 8, 'four per room');
      const tables = map.boxes.filter((box) => box.solid && box.tint === 0xf0e6d6);
      assert.equal(tables.length, 2);
      for (const table of tables) {
        const sitters = seats.filter((seat) => seat.min.x >= table.min.x && seat.max.x <= table.max.x
          && Math.min(Math.abs((seat.min.z + seat.max.z) / 2 - table.max.z), Math.abs((seat.min.z + seat.max.z) / 2 - table.min.z)) < 12);
        assert.equal(sitters.length, 4);
        assert.ok(sitters.every((seat) => !seat.solid));
      }
      const landmarks = map.features.filter((f) => f.kind === 'landmark' && f.name.startsWith('Sala de reuniões'));
      for (const [i, table] of tables.entries()) {
        const mid = (table.min.z + table.max.z) / 2;
        assert.ok(landmarks.some((room) => Math.abs(room.z - mid) < 1), `table ${i} sits on its room's centre line`);
      }
    });

    it(`${id} has two low solid ping-pong tops, with look-only nets`, () => {
      const tops = map.boxes.filter((box) => box.tint === 0x23754d);
      assert.equal(tops.length, 2);
      for (const top of tops) {
        assert.ok(top.solid && top.max.y >= 30 && top.max.y <= 34);
        assert.equal(top.max.x - top.min.x, 120);
        assert.equal(top.max.z - top.min.z, 68);
        const net = map.boxes.find((box) => box.tint === 0x383e47 && box.min.y === top.max.y && box.min.z === top.min.z);
        assert.ok(net && !net.solid);
      }
    });
  }
});
