import assert from 'node:assert/strict';
import { it } from 'node:test';
import { SPAWN_EXPOSURE_PENALTY_UNITS, SPAWN_EXPOSURE_RANGE_UNITS, SPAWN_MIN_ENEMY_DISTANCE_UNITS, spawnScore } from '../src/index.ts';

const landingEye = { x: 0, y: 64, z: 0 };

it('prefers a closer sheltered landing over a farther exposed landing', () => {
  const enemy = { x: 100, y: 0, z: 0 };
  const openEye = { ...landingEye, x: -200 };
  const hasClearLine = (eye: typeof landingEye) => eye.x < 0;
  assert.ok(spawnScore(landingEye, [enemy], hasClearLine) > spawnScore(openEye, [enemy], hasClearLine));
});

it('charges each visible enemy in range and skips sight checks outside that range', () => {
  const floor = SPAWN_MIN_ENEMY_DISTANCE_UNITS;
  const enemies = [
    { x: floor, y: 0, z: 0 },
    { x: floor + 100, y: 0, z: 0 },
    { x: SPAWN_EXPOSURE_RANGE_UNITS, y: 0, z: 0 },
    { x: SPAWN_EXPOSURE_RANGE_UNITS + 1, y: 0, z: 0 },
  ];
  const score = spawnScore(landingEye, enemies, (_eye, enemy) => {
    assert.ok(enemy.x <= SPAWN_EXPOSURE_RANGE_UNITS);
    return enemy.x !== floor;
  });
  assert.equal(score, floor - 2 * SPAWN_EXPOSURE_PENALTY_UNITS);
});

it('gives all candidates the same score when no enemy is alive', () => {
  const hasClearLine = () => assert.fail('No enemy to trace');
  assert.equal(
    spawnScore(landingEye, [], hasClearLine),
    spawnScore({ x: 500, y: 256, z: 700 }, [], hasClearLine),
  );
});

it('never prefers a spot next to an enemy over one that is not, however exposed the other is', () => {
  const floor = SPAWN_MIN_ENEMY_DISTANCE_UNITS;
  const enemy = { x: floor / 2, y: 0, z: 0 };
  const exposedEye = { ...landingEye, x: -(floor + 400) };
  const hasClearLine = (eye: typeof landingEye) => eye.x < 0;
  assert.ok(spawnScore(exposedEye, [enemy], hasClearLine) > spawnScore(landingEye, [enemy], hasClearLine));
});

it('keeps the nearer spot when every candidate is closer than the floor', () => {
  const floor = SPAWN_MIN_ENEMY_DISTANCE_UNITS;
  const hasClearLine = () => false;
  const nearer = spawnScore(landingEye, [{ x: floor / 2, y: 0, z: 0 }], hasClearLine);
  const closest = spawnScore(landingEye, [{ x: floor / 4, y: 0, z: 0 }], hasClearLine);
  assert.ok(nearer > closest);
});

it('never prefers a spot next to an enemy over one with 63 exposed enemies, the most a 64-player room can put on a landing', () => {
  const close = { x: 0, y: 64, z: 0 };
  const exposed = { x: 0, y: 64, z: 0 };
  const nearEnemy = { x: SPAWN_MIN_ENEMY_DISTANCE_UNITS - 1, y: 0, z: 0 };
  const sixtyThree = Array.from({ length: 63 }, () => ({ x: SPAWN_MIN_ENEMY_DISTANCE_UNITS + 100, y: 0, z: 0 }));
  const closeScore = spawnScore(close, [nearEnemy], () => false);
  const exposedScore = spawnScore(exposed, sixtyThree, (eye) => eye === exposed);
  assert.ok(exposedScore > closeScore, `exposed ${exposedScore} loses to the spot next to an enemy ${closeScore}`);
});
