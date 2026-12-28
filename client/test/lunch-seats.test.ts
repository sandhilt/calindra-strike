import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMaps, type Box, type LunchSeat } from '@calindra-strike/shared';
import { LUNCH_SEAT_REACH_UNITS, pickLunchSeat, turnToward, walkBlocked } from '../src/game/lunch-seats.ts';

const FLOOR = 0;

function box(minX: number, minZ: number, maxX: number, maxZ: number, maxY = 40): Box {
  return { min: { x: minX, y: FLOOR, z: minZ }, max: { x: maxX, y: maxY, z: maxZ }, mat: 'desk', solid: true, shootThrough: false, visible: true };
}

function seat(x: number, z: number): LunchSeat {
  return { x, y: FLOOR, z, height: 18, yaw: 0 };
}

describe('lunch seats', () => {
  it('picks the nearest free seat in reach', () => {
    const seats = [seat(120, 0), seat(40, 0), seat(90, 0)];
    assert.equal(pickLunchSeat({ x: 0, z: 0 }, seats, [], []), 1);
    assert.equal(pickLunchSeat({ x: 0, z: 0 }, seats, [1], []), 2);
  });

  it('gives each colleague a different seat', () => {
    const seats = [seat(40, 0), seat(0, 50), seat(-60, 0)];
    const taken: number[] = [];
    for (let k = 0; k < 3; k++) {
      const pick = pickLunchSeat({ x: 0, z: 0 }, seats, taken, []);
      assert.notEqual(pick, null);
      assert.ok(!taken.includes(pick as number));
      taken.push(pick as number);
    }
    assert.deepEqual([...taken].sort(), [0, 1, 2]);
  });

  it('sits in place when no seat is in reach', () => {
    assert.equal(pickLunchSeat({ x: 0, z: 0 }, [seat(LUNCH_SEAT_REACH_UNITS + 1, 0)], [], []), null);
    assert.equal(pickLunchSeat({ x: 0, z: 0 }, [seat(30, 0)], [0], []), null);
    assert.equal(pickLunchSeat({ x: 0, z: 0 }, [], [], []), null);
  });

  it('never walks through a counter or a wall', () => {
    const wall = box(40, -50, 60, 50);
    const seats = [seat(100, 0), seat(0, 150)];
    assert.equal(walkBlocked({ x: 0, z: 0 }, { x: 100, z: 0 }, FLOOR, [wall]), true);
    assert.equal(pickLunchSeat({ x: 0, z: 0 }, seats, [], [wall]), 1);
  });

  it('ignores the chair the walk ends in and boxes that do not reach the floor-level body', () => {
    const chair = box(90, -11, 110, 11, 18);
    assert.equal(walkBlocked({ x: 0, z: 0 }, { x: 100, z: 0 }, FLOOR, [chair]), false);
    const ceiling = box(40, -50, 60, 50, 200);
    ceiling.min.y = 150;
    assert.equal(walkBlocked({ x: 0, z: 0 }, { x: 100, z: 0 }, FLOOR, [ceiling]), false);
  });

  it('finds a seat for every colleague at all 8 restaurants of both malls', () => {
    const malls = getMaps().filter((m) => m.id === 'shopping' || m.id === 'shopping-natal');
    assert.deepEqual(malls.map((m) => m.id).sort(), ['shopping', 'shopping-natal']);
    for (const map of malls) {
      assert.equal(map.restaurants.length, 8, map.id);
      map.restaurants.forEach((counter, index) => {
        const taken: number[] = [];
        for (let k = 0; k < 3; k++) {
          const pick = pickLunchSeat(counter, map.seats, taken, map.boxes);
          assert.notEqual(pick, null, `${map.id} restaurant ${index}, colleague ${k}`);
          taken.push(pick as number);
        }
      });
    }
  });

  it('turns the short way round toward a heading', () => {
    const turned = turnToward(3, -3, 100, 1);
    assert.ok(Math.abs(turned - (3 + (2 * Math.PI - 6))) < 1e-9);
    assert.equal(turnToward(0, 1, 0, 1), 0);
  });
});
