import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JAM_RAP_MIN_TICKS, TICK_MS } from '@calindra-strike/shared';
import { JAM_RAP_SECONDS, jamRapPose, sinceRap, stepRap } from '../src/game/render/jam-anim.ts';

test('a rap lasts the server gap between two raps', () => {
  assert.equal(JAM_RAP_SECONDS, (JAM_RAP_MIN_TICKS * TICK_MS) / 1000);
});

test('the rap pose is at rest before, after and when no rap happened', () => {
  for (const elapsed of [-1, -0.5, JAM_RAP_SECONDS, JAM_RAP_SECONDS + 1]) {
    assert.deepEqual(jamRapPose(elapsed), { forward: 0, lift: 0, pitch: 0 }, String(elapsed));
  }
});

test('the rap punches forward and back, peaking in the middle of its window', () => {
  const start = jamRapPose(0);
  const mid = jamRapPose(JAM_RAP_SECONDS / 2);
  const late = jamRapPose(JAM_RAP_SECONDS * 0.9);
  assert.equal(start.forward, 0);
  assert.ok(mid.forward > 0, 'the gun moves away from the eye');
  assert.ok(mid.forward > late.forward, 'it comes back as the window ends');
  assert.ok(mid.lift > 0 && mid.pitch < 0, 'the receiver lifts and the muzzle dips on the punch');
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
