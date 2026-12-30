import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RESTING_REACTOR } from '../src/base/reactor.ts';
import { readRewards, rewardRows, type RewardRows, type RewardState } from '../src/base/rewards-wire.ts';
import type { SandboxState } from '../src/base/sandbox.ts';
import { BASE_REWARDS } from '../src/maps/base/rewards.ts';

const state = (sandbox: SandboxState): RewardState => ({
  active: true, lockers: [], caches: [], boon: null, reactor: RESTING_REACTOR, sandbox, coreReady: false,
  specimen: 0, patients: 0, buffs: [], dogs: [],
});

const sent = (sandbox: SandboxState): RewardRows => JSON.parse(JSON.stringify(rewardRows(state(sandbox))));

test('the Sandbox survives the wire, and costs nothing while they sleep', () => {
  assert.equal(sent({ kind: 'asleep' }).q, undefined);
  for (const sandbox of [
    { kind: 'asleep' },
    { kind: 'game', player: 4, lamp: 12, stirring: 9, hits: 3, misses: 2 },
    { kind: 'awake', left: 2700 },
    { kind: 'soothed', left: 1 },
  ] as const) assert.deepEqual(readRewards(sent(sandbox), BASE_REWARDS).sandbox, sandbox);
});

test('a row naming a tube, a count or a time that does not exist reads as asleep', () => {
  for (const q of [
    [0, 4, 17, 0, 0, 0], [0, 4, 0, -1, 0, 0], [0, 4, 0, 1.5, 0, 0], [0, 4, 0, 1, 4, 0], [0, 4, 0, 1, 0, 3], [0, Infinity, 0, 1, 0, 0],
    [0, 4, 13, 0, 0, 0], [1, 0], [2, -5], [3, 100], {}, 7,
  ]) assert.deepEqual(readRewards({ q } as unknown as RewardRows, BASE_REWARDS).sandbox, { kind: 'asleep' }, JSON.stringify(q));
});
