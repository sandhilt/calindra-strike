import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hazardShot } from '../src/base/hazard-shots.ts';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';

const mine = BASE_HAZARDS.mines[3];
const tank = BASE_HAZARDS.nitrogenTanks[0].at;

const aim = (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const length = Math.hypot(x, y, z);
  return { dir: { x: x / length, y: y / length, z: z / length }, length };
};

test('a bullet at a mine sets that mine off, from the side and from above', () => {
  for (const from of [{ x: mine.x + 200, y: 50, z: mine.z }, { x: mine.x, y: 300, z: mine.z }]) {
    const { dir, length } = aim(from, { ...mine, y: 4 });
    assert.deepEqual(hazardShot(BASE_HAZARDS, from, dir, length), { kind: 'mine', index: 3 });
  }
});

test('a tank is hit up its whole side, and not over its top', () => {
  const from = { x: tank.x, y: tank.y + 60, z: tank.z - 150 };
  assert.deepEqual(hazardShot(BASE_HAZARDS, from, { x: 0, y: 0, z: 1 }, 400), { kind: 'tank', index: 0 });
  assert.equal(hazardShot(BASE_HAZARDS, { ...from, y: tank.y + 140 }, { x: 0, y: 0, z: 1 }, 130), null);
});

test('a wall in front of it keeps it safe', () => {
  const from = { x: tank.x, y: tank.y + 60, z: tank.z - 150 };
  assert.equal(hazardShot(BASE_HAZARDS, from, { x: 0, y: 0, z: 1 }, 60), null);
});
