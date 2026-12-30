import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RESTING_SANDBOX, sandboxOccupants, wakefulness } from '../src/base/sandbox.ts';
import { SPECIMEN_NAMES } from '../src/base/specimens.ts';

test('the Sandbox holds every creature but the one in the reactor', () => {
  for (const drawn of SPECIMEN_NAMES.keys()) {
    const there = sandboxOccupants(drawn);
    assert.equal(there.length, SPECIMEN_NAMES.length - 1);
    assert.ok(!there.includes(drawn));
    assert.equal(new Set(there).size, there.length);
  }
});

test('they start asleep, one stirs in the game, and a lost game wakes them all', () => {
  assert.equal(wakefulness(RESTING_SANDBOX, 3), 0);
  const game = { kind: 'game', player: 1, lamp: 0, stirring: 3, hits: 0, misses: 0 } as const;
  assert.ok(wakefulness(game, 3) > 0);
  assert.equal(wakefulness(game, 4), 0);
  assert.equal(wakefulness({ kind: 'awake', left: 10 }, 4), 1);
  assert.equal(wakefulness({ kind: 'soothed', left: 10 }, 4), 0);
});
