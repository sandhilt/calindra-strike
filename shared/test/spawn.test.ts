import assert from 'node:assert/strict';
import { it } from 'node:test';
import { SPAWN_EXPOSURE_PENALTY_UNITS, SPAWN_EXPOSURE_RANGE_UNITS, spawnScore } from '../src/index.ts';

const landingEye = { x: 0, y: 64, z: 0 };

it('prefers a closer sheltered landing over a farther exposed landing', () => {
  const enemy = { x: 100, y: 0, z: 0 };
  const openEye = { ...landingEye, x: -200 };
  const hasClearLine = (eye: typeof landingEye) => eye.x < 0;
  assert.ok(spawnScore(landingEye, [enemy], hasClearLine) > spawnScore(openEye, [enemy], hasClearLine));
});

it('charges each visible enemy in range and skips sight checks outside that range', () => {
  const enemies = [
    { x: 200, y: 0, z: 0 },
    { x: 300, y: 0, z: 0 },
    { x: SPAWN_EXPOSURE_RANGE_UNITS, y: 0, z: 0 },
    { x: SPAWN_EXPOSURE_RANGE_UNITS + 1, y: 0, z: 0 },
  ];
  const score = spawnScore(landingEye, enemies, (_eye, enemy) => {
    assert.ok(enemy.x <= SPAWN_EXPOSURE_RANGE_UNITS);
    return enemy.x !== 200;
  });
  assert.equal(score, 200 - 2 * SPAWN_EXPOSURE_PENALTY_UNITS);
});

it('gives all candidates the same score when no enemy is alive', () => {
  const hasClearLine = () => assert.fail('No enemy to trace');
  assert.equal(
    spawnScore(landingEye, [], hasClearLine),
    spawnScore({ x: 500, y: 256, z: 700 }, [], hasClearLine),
  );
});
