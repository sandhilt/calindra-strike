import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JAM_RAP_MIN_TICKS, TICK_MS } from '@calindra-strike/shared';
import { JAM_RAP_SECONDS, jamRapPose, sinceRap, stepRap } from '../src/game/render/jam-anim.ts';

test('a rap lasts the server gap between two raps', () => {
  assert.equal(JAM_RAP_SECONDS, (JAM_RAP_MIN_TICKS * TICK_MS) / 1000);
});

test('the rap pose is at rest before, after and when no rap happened', () => {
  for (const elapsed of [-1, -0.5, JAM_RAP_SECONDS, JAM_RAP_SECONDS + 1]) {
    assert.deepEqual(jamRapPose(elapsed), { side: 0, lift: 0, yaw: 0, roll: 0 }, String(elapsed));
  }
});

test('the rap is a side slap that peaks in the middle of its window and comes back', () => {
  const start = jamRapPose(0);
  const mid = jamRapPose(JAM_RAP_SECONDS / 2);
  const late = jamRapPose(JAM_RAP_SECONDS * 0.9);
  assert.equal(start.side, 0);
  assert.ok(mid.side > 0, 'the gun is shoved sideways');
  assert.ok(mid.side > late.side, 'it comes back as the window ends');
  assert.ok(mid.yaw > 0 && mid.roll > 0, 'the muzzle swings and the receiver rocks with the slap');
  assert.ok(!('forward' in mid), 'no forward punch');
});

test('sinceRap counts seconds from the rap tick, and a clock behind the rap is negative', () => {
  assert.equal(sinceRap(100 + JAM_RAP_MIN_TICKS, 100), JAM_RAP_SECONDS);
  assert.ok(sinceRap(99, 100) < 0);
});

test('a viewer rap steps through its window and then stops by itself', () => {
  let elapsed = 0;
  elapsed = stepRap(elapsed, JAM_RAP_SECONDS / 2);
  assert.ok(Math.abs(elapsed - JAM_RAP_SECONDS / 2) < 1e-9);
  elapsed = stepRap(elapsed, JAM_RAP_SECONDS);
  assert.equal(elapsed, -1, 'it stops once the punch has run');
  assert.equal(stepRap(-1, 1), -1, 'no rap, nothing to step');
});
