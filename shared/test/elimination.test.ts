import assert from 'node:assert/strict';
import { it } from 'node:test';
import { ELIMINATION_LATE_JOIN_MS, ELIMINATION_ROUND_MS, TICK_MS } from '../src/constants.ts';
import { canStartEliminationRound, eliminationOutcome, eliminationRoundEnd, eliminationTimeoutOutcome, lateJoinOpen } from '../src/elimination.ts';

it('closes late entry exactly at the deadline', () => {
  const startedAt = 30_000;
  assert.equal(lateJoinOpen(startedAt, startedAt), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_LATE_JOIN_MS - TICK_MS), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_LATE_JOIN_MS), false);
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
