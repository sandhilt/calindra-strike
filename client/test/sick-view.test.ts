import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INFECTION_COUGH_TICKS, TICK_MS } from '@calindra-strike/shared';
import { SICK_FALL_SECONDS, sickView } from '../src/game/sick-view.ts';
import { tippedOver } from '../src/game/render/avatar.ts';

const COUGH_SECONDS = (INFECTION_COUGH_TICKS * TICK_MS) / 1000;

test('each cough blinks and nods the head, and the lids get heavier until the fall', () => {
  const atCough = sickView({ kind: 'cough', seconds: 0.1 });
  const between = sickView({ kind: 'cough', seconds: 1.5 });
  assert.ok(atCough.shut > between.shut && atCough.nod > 0);
  assert.equal(between.nod, 0);
  assert.ok(sickView({ kind: 'cough', seconds: COUGH_SECONDS - 0.2 }).veilOpacity > between.veilOpacity);
});

test('the fall lies the viewer down, then shuts the eyes', () => {
  const start = sickView({ kind: 'fallen', seconds: 0 });
  assert.equal(start.down, 0);
  assert.ok(start.shut < 0.5);
  const landed = sickView({ kind: 'fallen', seconds: SICK_FALL_SECONDS });
  assert.equal(landed.down, 1);
  assert.ok(sickView({ kind: 'fallen', seconds: 3 }).shut > 0.5, 'the lids meet');
});

test('the zombie opens its eyes, stands up and sees red', () => {
  const waking = sickView({ kind: 'zombie', seconds: 0 });
  assert.ok(waking.shut > 0.5 && waking.down === 1);
  assert.deepEqual(sickView({ kind: 'zombie', seconds: Infinity }), { shut: 0, veil: 'zombie', veilOpacity: 1, down: 0, nod: 0 });
});

test('the meter tints the view more as it fills', () => {
  assert.equal(sickView({ kind: 'meter', percent: 0 }).veilOpacity, 0);
  assert.ok(sickView({ kind: 'meter', percent: 90 }).veilOpacity > sickView({ kind: 'meter', percent: 18 }).veilOpacity);
});

test('a body tips over in the fall and up again in the rise', () => {
  assert.equal(tippedOver(0, undefined), 0);
  assert.equal(tippedOver(1, undefined), 1);
  assert.equal(tippedOver(0, 0), 1);
  assert.equal(tippedOver(0, 10), 0);
});
