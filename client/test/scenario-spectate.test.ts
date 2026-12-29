import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { STANCE } from '@calindra-strike/shared';
import { eyePose, overviewPose } from '../src/game/spectate/camera.ts';
import { FlagsView } from '../src/game/render/flags.ts';
import {
  CARRIER_WALK_RADIUS_UNITS, CARRIER_WALK_SPEED, CARRYING_CHOICES, SCENARIO_TEAMS, SPECTATE_CHOICES, STAND_IN_ID,
  carriedViews, carrierAt, carrierHidden, followedStandIn, parseCarrying, parseSpectate, spectatorPose,
} from '../src/debug/scenario-spectate.ts';

const CENTER = { x: 100, z: -40, yaw: 1.2 };
const BOUNDS = { minX: -500, maxX: 500, minZ: -300, maxZ: 300 };
const OPEN_WORLD = { trace: () => null };

test('a standing stand-in stays on its spot and its legs read no speed', () => {
  assert.deepEqual(carrierAt(CENTER, 0, false), { ...CENTER, speed: 0 });
  assert.deepEqual(carrierAt(CENTER, 9, false), { ...CENTER, speed: 0 });
});

test('a walking stand-in starts on its spot, goes round a circle and faces where it goes', () => {
  const start = carrierAt(CENTER, 0, true);
  assert.ok(Math.hypot(start.x - CENTER.x, start.z - CENTER.z) < 1e-9, 'it starts on the spot');
  assert.equal(start.speed, CARRIER_WALK_SPEED);
  const lap = (2 * Math.PI * CARRIER_WALK_RADIUS_UNITS) / CARRIER_WALK_SPEED;
  const end = carrierAt(CENTER, lap, true);
  assert.ok(Math.hypot(end.x - CENTER.x, end.z - CENTER.z) < 1e-6, 'one lap brings it back');
  for (const t of [0.3, 1.7, 3.1]) {
    const now = carrierAt(CENTER, t, true);
    const next = carrierAt(CENTER, t + 0.001, true);
    const ahead = { x: -Math.sin(now.yaw), z: -Math.cos(now.yaw) };
    const moved = Math.hypot(next.x - now.x, next.z - now.z);
    assert.ok(Math.abs((next.x - now.x) / moved - ahead.x) < 1e-3 && Math.abs((next.z - now.z) / moved - ahead.z) < 1e-3, `facing at ${t}`);
    assert.ok(Math.abs(moved / 0.001 - CARRIER_WALK_SPEED) < 1, 'it walks at its pace');
  }
});

test('every spectator choice but the explorer own camera has a pose from the match functions', () => {
  const followed = followedStandIn(carrierAt(CENTER, 0, false), 12);
  assert.equal(followed.stance, STANCE.STAND);
  assert.equal(spectatorPose('own', followed, OPEN_WORLD, BOUNDS, { yaw: 0, pitch: 0 }), null);
  assert.deepEqual(spectatorPose('first', followed, OPEN_WORLD, BOUNDS, { yaw: 0, pitch: 0 }), eyePose(followed));
  assert.deepEqual(spectatorPose('overview', followed, OPEN_WORLD, BOUNDS, { yaw: 0, pitch: 0 }), overviewPose(BOUNDS));
  const locked = spectatorPose('chase', followed, OPEN_WORLD, BOUNDS, { yaw: 3, pitch: 0.2 });
  assert.ok(locked);
  assert.equal(locked.yaw, followed.yaw, 'the locked chase turns with the stand-in');
  const orbit = spectatorPose('orbit', followed, OPEN_WORLD, BOUNDS, { yaw: 3, pitch: 0.2 });
  assert.ok(orbit);
  assert.equal(orbit.yaw, 3, 'the free chase turns with the mouse');
  assert.ok(Math.hypot(locked.x - followed.x, locked.z - followed.z) > 100, 'the chase camera stands behind');
});

test('a wall pulls the chase camera in, as in the match', () => {
  const followed = followedStandIn(carrierAt(CENTER, 0, false), 0);
  const wall = { trace: () => ({ t: 40 }) };
  const open = spectatorPose('chase', followed, OPEN_WORLD, BOUNDS, followed);
  const pulled = spectatorPose('chase', followed, wall, BOUNDS, followed);
  assert.ok(open && pulled);
  assert.ok(Math.hypot(pulled.x - followed.x, pulled.z - followed.z) < Math.hypot(open.x - followed.x, open.z - followed.z));
});

test('only the first-person view hides the followed avatar and its load', () => {
  assert.deepEqual(SPECTATE_CHOICES.filter((choice) => carrierHidden(choice.v)).map((choice) => choice.v), ['first']);
});

test('the carry choices map to what the renderers draw', () => {
  const bases = [{ x: 1, y: 2, z: 3 }, { x: 4, y: 5, z: 6 }];
  const spot = { x: 7, y: 8, z: 9 };
  assert.deepEqual(carriedViews('none', bases, spot, 0), { flags: [], bomb: null });
  assert.deepEqual(carriedViews('flag-1', bases, spot, 0).flags, [{ ...bases[1], team: 1, state: 'carried', carrier: STAND_IN_ID }]);
  assert.equal(carriedViews('flag-0', bases, spot, 0).bomb, null);
  const laptop = carriedViews('laptop', bases, spot, 2);
  assert.deepEqual(laptop.flags, []);
  assert.equal(laptop.bomb?.state, 'carried');
  assert.equal(laptop.bomb?.variant, 2);
  assert.equal(carriedViews('flag-0', [], spot, 0).flags.length, 0, 'a map with no bases carries nothing');
  for (const { v } of CARRYING_CHOICES) assert.ok(carriedViews(v, bases, spot, 0));
});

test('a carried backpack rides the stand-in and the other team backpack stays out of the scene', () => {
  const bases = [{ x: 0, y: 0, z: 0 }, { x: 50, y: 0, z: 0 }];
  const flags = new FlagsView(bases, SCENARIO_TEAMS);
  const back = new THREE.Group();
  flags.update(carriedViews('flag-1', bases, bases[0], 0).flags, 0, (id) => (id === STAND_IN_ID ? back : undefined));
  const [first, second] = flags.group.children[0] instanceof THREE.Group ? [flags.group.children[0], back.children[0]] : [undefined, undefined];
  assert.ok(second, 'the team 1 backpack hangs on the carrier back');
  assert.equal(first?.visible, false, 'the team 0 backpack is not drawn');
  flags.update(carriedViews('flag-1', bases, bases[0], 0).flags, 0, () => undefined);
  assert.equal(second.visible, false, 'with the carrier hidden the backpack goes with it');
  flags.dispose();
});

test('the URL tags parse to the same choices the rows offer', () => {
  for (const { v } of SPECTATE_CHOICES) assert.equal(parseSpectate(v), v);
  for (const { v } of CARRYING_CHOICES) assert.equal(parseCarrying(v), v);
  assert.equal(parseSpectate('free'), null, 'the free camera is the explorer flight');
  assert.equal(parseSpectate(null), null);
  assert.equal(parseCarrying('bomba'), null);
});
