import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISASTER_PACE_AT_LIMIT, DISASTER_PACE_AT_WAKE, disasterPace, type ReactorView } from '../src/base/reactor.ts';

const hot = (heat: number): ReactorView => ({
  kind: 'hot', heat, items: { boron: null, reagent: null, sample: null }, game: null,
});

test('the disasters run at pace 1 while the being sleeps, also while its heat falls after a loss', () => {
  assert.equal(disasterPace({ kind: 'calm', heat: 0, cool: 0 }), 1);
  assert.equal(disasterPace({ kind: 'calm', heat: 35, cool: 0 }), 1);
});

test('a hot reactor runs the disasters 1.5 times faster at its wake heat and 3 times faster at the limit', () => {
  assert.equal(disasterPace(hot(12)), DISASTER_PACE_AT_WAKE);
  assert.equal(disasterPace(hot(100)), DISASTER_PACE_AT_LIMIT);
  assert.equal(DISASTER_PACE_AT_WAKE, 1.5);
  assert.equal(DISASTER_PACE_AT_LIMIT, 3);
});

test('between the wake heat and the limit the pace rises in a straight line', () => {
  assert.equal(disasterPace(hot(56)), 2.25);
  assert.ok(disasterPace(hot(30)) < disasterPace(hot(80)));
});

test('a heat below the wake heat does not slow the disasters under the wake pace', () => {
  assert.equal(disasterPace(hot(5)), DISASTER_PACE_AT_WAKE);
});
