import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { AURA_CHOICES, STAND_IN_DISTANCE_UNITS, auraLook, edgeLook, standInSpot } from '../src/debug/scenario-aura.ts';
import { lookDirection } from '../src/debug/scenario-walk.ts';

const near = (a: number, b: number, message: string) => assert.ok(Math.abs(a - b) < 1e-9, `${message}: ${a} vs ${b}`);

test('the aura row starts at nenhuma and offers dourada and Batata Quente', () => {
  assert.deepEqual(AURA_CHOICES.map((c) => c.v), ['none', 'gold', 'frenzy']);
  assert.equal(AURA_CHOICES[0].label, 'nenhuma');
});

test('only dourada and Batata Quente put a holder in view, and only Batata Quente adds the red layer', () => {
  assert.deepEqual(auraLook('none'), { wearing: false, frenzy: false });
  assert.deepEqual(auraLook('gold'), { wearing: true, frenzy: false });
  assert.deepEqual(auraLook('frenzy'), { wearing: true, frenzy: true });
});

test('the edge glow shows the aura on every tier that draws carrapetaAura, and nothing on performance', () => {
  for (const tier of QUALITY_TIERS) {
    const profile = QUALITY[tier];
    assert.equal(edgeLook('none', profile), 'off', `nenhuma is off on ${tier}`);
    const expected = profile.carrapetaAura ? 'gold' : 'off';
    assert.equal(edgeLook('gold', profile), expected, `dourada on ${tier}`);
    assert.equal(edgeLook('frenzy', profile), profile.carrapetaAura ? 'frenzy' : 'off', `Batata Quente on ${tier}`);
  }
  assert.equal(edgeLook('frenzy', QUALITY.performance), 'off', 'the performance tier draws no edge glow');
});

test('the stand-in stands the distance ahead of the view along its look', () => {
  for (const yaw of [0, 0.7, Math.PI / 2, 2.5, -1.2]) {
    const view = { x: 300, z: -40, yaw };
    const spot = standInSpot(view);
    const ahead = lookDirection(yaw, 0);
    near(spot.x - view.x, ahead.x * STAND_IN_DISTANCE_UNITS, `x at yaw ${yaw}`);
    near(spot.z - view.z, ahead.z * STAND_IN_DISTANCE_UNITS, `z at yaw ${yaw}`);
  }
});

test('the stand-in faces back at the view', () => {
  const view = { x: 0, z: 0, yaw: 1.1 };
  const facing = lookDirection(standInSpot(view).yaw, 0);
  const back = lookDirection(view.yaw, 0);
  near(facing.x, -back.x, 'x is opposite the view');
  near(facing.z, -back.z, 'z is opposite the view');
});

test('a view looking straight ahead puts the stand-in down the -z line, as the default camera does', () => {
  const spot = standInSpot({ x: 0, z: 0, yaw: 0 });
  near(spot.x, 0, 'x');
  near(spot.z, -STAND_IN_DISTANCE_UNITS, 'z');
});
