import assert from 'node:assert/strict';
import { it } from 'node:test';
import { ELIMINATION_JOIN_MS, ELIMINATION_LATE_JOIN_MS, ELIMINATION_ROUND_MS, TICK_MS } from '../src/constants.ts';
import { canStartEliminationRound, eliminationEntryWindowMs, eliminationOutcome, eliminationRoundEnd, eliminationTimeoutOutcome, eliminationWaitingRound, lateJoinOpen } from '../src/elimination.ts';

it('sizes the entry window by the wait setting', () => {
  assert.equal(eliminationEntryWindowMs(true), ELIMINATION_LATE_JOIN_MS);
  assert.equal(eliminationEntryWindowMs(false), ELIMINATION_JOIN_MS);
  assert.equal(ELIMINATION_LATE_JOIN_MS, 20_000);
  assert.equal(ELIMINATION_JOIN_MS, 30_000);
});

it('closes late entry exactly at the deadline, 20 s with the wait on', () => {
  const startedAt = 30_000;
  assert.equal(lateJoinOpen(startedAt, startedAt, true), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_LATE_JOIN_MS - TICK_MS, true), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_LATE_JOIN_MS, true), false);
});

it('closes late entry exactly at the deadline, 30 s with the wait off', () => {
  const startedAt = 30_000;
  assert.equal(lateJoinOpen(startedAt, startedAt + 25_000, false), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_JOIN_MS - TICK_MS, false), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_JOIN_MS, false), false);
  assert.equal(lateJoinOpen(startedAt, startedAt + 31_000, false), false);
});

it('caps the round deadline at the match end', () => {
  const now = 60_000;
  assert.equal(eliminationRoundEnd(now, now + ELIMINATION_ROUND_MS + 1), now + ELIMINATION_ROUND_MS);
  assert.equal(eliminationRoundEnd(now, now + 40_000), now + 40_000);
  assert.equal(eliminationRoundEnd(now, now - 1), now - 1);
});

it('requires two ready players and an elapsed join deadline', () => {
  const waiting = { kind: 'waiting', number: 0, startsAt: 30_000 } as const;
  assert.equal(canStartEliminationRound(waiting, 2, 29_999), false);
  assert.equal(canStartEliminationRound(waiting, 2, 30_000), true);
  assert.equal(canStartEliminationRound(waiting, 1, 30_001), false);
  assert.equal(canStartEliminationRound({ kind: 'waiting', number: 0 }, 2, 0), true);
});

it('ends a round only when at most one group survives', () => {
  assert.equal(eliminationOutcome([1, 1, 0]), undefined);
  assert.equal(eliminationOutcome([0, 0]), 0);
  assert.equal(eliminationOutcome([42]), 42);
  assert.equal(eliminationOutcome([]), null);
});

it('awards a timed-out round only to the group with strictly the most survivors', () => {
  assert.equal(eliminationTimeoutOutcome([1, 2, 3]), null);
  assert.equal(eliminationTimeoutOutcome([42]), 42);
  assert.equal(eliminationTimeoutOutcome([0, 1, 0]), 0);
  assert.equal(eliminationTimeoutOutcome([1, 0, 1]), 1);
  assert.equal(eliminationTimeoutOutcome([1, 0]), null);
  assert.equal(eliminationTimeoutOutcome([]), null);
});

it('omits the join deadline when elimination waiting is disabled', () => {
  const now = 1_000;
  assert.deepEqual(eliminationWaitingRound(3, now, true), {
    kind: 'waiting', number: 3, startsAt: now + ELIMINATION_JOIN_MS,
  });

  const waiting = eliminationWaitingRound(3, now, false);
  assert.deepEqual(waiting, { kind: 'waiting', number: 3 });
  assert.equal(canStartEliminationRound(waiting, 1, now), false);
  assert.equal(canStartEliminationRound(waiting, 2, now), true);
});
