import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, MapBuilder, SPRAY_RAINBOW_CHANCE, STANCE, eyeHeight, getMaps } from '@calindra-strike/shared';
import { lookDirection } from '../src/debug/scenario-walk.ts';
import { SPRAY_REPEAT_MS, castSpray, chooseRainbow, sprayReady, sprayRequested, standingPose } from '../src/debug/scenario-spray.ts';

/** A floor and one wall 90 units in front of the origin, facing +z. */
function arena(): CollisionWorld {
  const b = new MapBuilder();
  b.add(-200, -20, -200, 200, 0, 200, 'ground');
  b.add(-200, 0, -100, 200, 180, -90, 'ground');
  return new CollisionWorld({ ...getMaps()[0], boxes: b.boxes });
}

const standing = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, stance: STANCE.STAND };

/** A roll that must not be drawn: forced modes and misses never consume one. */
function unusedRoll(): number {
  assert.fail('the roll must not be drawn here');
}

test('the random mode paints a rainbow spray below the 10% chance and a plain one at or above it', () => {
  assert.equal(chooseRainbow('random', () => SPRAY_RAINBOW_CHANCE - Number.EPSILON), true);
  assert.equal(chooseRainbow('random', () => SPRAY_RAINBOW_CHANCE), false);
  assert.equal(chooseRainbow('random', () => 0), true);
  assert.equal(chooseRainbow('random', () => 0.999), false);
  assert.equal(SPRAY_RAINBOW_CHANCE, 0.1);
});

test('the random mode draws exactly one roll; forced modes ignore the roll', () => {
  let drawn = 0;
  chooseRainbow('random', () => (drawn++, 0.5));
  assert.equal(drawn, 1);
  assert.equal(chooseRainbow('always', unusedRoll), true);
  assert.equal(chooseRainbow('never', unusedRoll), false);
});

test('the repeat guard follows the match cooldown and lands on its edge', () => {
  assert.equal(sprayReady(null, 0), true, 'the first spray is never held back');
  assert.ok(Math.abs(SPRAY_REPEAT_MS - 2000) < 1e-6, 'the match cooldown is 2 s');
  assert.equal(sprayReady(0, SPRAY_REPEAT_MS - 1), false);
  assert.equal(sprayReady(0, SPRAY_REPEAT_MS), true);
  assert.equal(sprayReady(5000, 5000), false, 'a repeat in the same instant is refused');
});

test('the spray key is the bound spray action, not a fixed key', () => {
  assert.equal(sprayRequested('KeyG', {}), true, 'G is the default');
  assert.equal(sprayRequested('KeyF', {}), false);
  assert.equal(sprayRequested('KeyV', { spray: ['KeyV'] }), true, 'a rebound key works');
  assert.equal(sprayRequested('KeyG', { spray: ['KeyV'] }), false, 'the default no longer sprays once rebound');
  assert.equal(sprayRequested('Mouse3', { spray: ['Mouse3'] }), true, 'a mouse button can carry it');
});

test('a spray lands on the wall in front with its outward normal, as in the match', () => {
  const hit = castSpray(arena(), standing, 'never', unusedRoll);
  assert.ok(hit);
  assert.ok(Math.abs(hit.z + 90) < 1e-9, `on the wall face (${hit.z})`);
  assert.ok(Math.abs(hit.y - eyeHeight(standing)) < 1e-9);
  assert.deepEqual([hit.nx, hit.ny, hit.nz], [0, 0, 1]);
  assert.equal(hit.rainbow, false);
});

test('nothing in reach, or the sky, gives no spray and draws no roll', () => {
  const world = arena();
  assert.equal(castSpray(world, { ...standing, z: 40 }, 'random', unusedRoll), null, 'the wall is past SPRAY_RANGE');
  assert.equal(castSpray(world, { ...standing, pitch: Math.PI / 2 }, 'random', unusedRoll), null);
});

test('a landed spray takes the mode: forced rainbow, forced plain, or the roll', () => {
  const world = arena();
  assert.equal(castSpray(world, standing, 'always', unusedRoll)?.rainbow, true);
  assert.equal(castSpray(world, standing, 'never', unusedRoll)?.rainbow, false);
  assert.equal(castSpray(world, standing, 'random', () => 0.05)?.rainbow, true);
  assert.equal(castSpray(world, standing, 'random', () => 0.5)?.rainbow, false);
});

test('a free camera places the spray along its look, from the feet one standing eye below it', () => {
  const world = arena();
  const eyeY = 60;
  const yaw = 0.3;
  const pitch = -0.2;
  const pose = standingPose({ x: 0, y: eyeY, z: 0, yaw, pitch });
  assert.equal(pose.stance, STANCE.STAND);
  assert.ok(Math.abs(pose.y - (eyeY - eyeHeight({ stance: STANCE.STAND }))) < 1e-9);
  const hit = castSpray(world, pose, 'never', unusedRoll);
  assert.ok(hit, 'the wall is in front of the camera');
  // The eye sits at the camera (x and z are 0), so the hit minus the eye points along the look.
  const toHit = { x: hit.x, y: hit.y - eyeY, z: hit.z };
  const len = Math.hypot(toHit.x, toHit.y, toHit.z);
  const dir = lookDirection(yaw, pitch);
  const dot = (toHit.x * dir.x + toHit.y * dir.y + toHit.z * dir.z) / len;
  assert.ok(dot > 1 - 1e-9, `the hit is on the look ray (dot ${dot})`);
});
