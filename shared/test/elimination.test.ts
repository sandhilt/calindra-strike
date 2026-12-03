import assert from 'node:assert/strict';
import { it } from 'node:test';
import { ELIMINATION_ENTRY_MS, ELIMINATION_ROUND_MS, TICK_MS } from '../src/constants.ts';
import { canStartEliminationRound, eliminationOutcome, eliminationRoundEnd, eliminationTimeoutOutcome, lateJoinOpen } from '../src/elimination.ts';

it('closes late entry exactly at the 30 s entry deadline', () => {
  const startedAt = 30_000;
  assert.equal(ELIMINATION_ENTRY_MS, 30_000);
  assert.equal(lateJoinOpen(startedAt, startedAt), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + 25_000), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_ENTRY_MS - TICK_MS), true);
  assert.equal(lateJoinOpen(startedAt, startedAt + ELIMINATION_ENTRY_MS), false);
  assert.equal(lateJoinOpen(startedAt, startedAt + 31_000), false);
});

it('caps the round deadline at the match end', () => {
  const now = 60_000;
  assert.equal(eliminationRoundEnd(now, now + ELIMINATION_ROUND_MS + 1), now + ELIMINATION_ROUND_MS);
  assert.equal(eliminationRoundEnd(now, now + 40_000), now + 40_000);
  assert.equal(eliminationRoundEnd(now, now - 1), now - 1);
});

it('starts a waiting round as soon as two players are ready, never with one alone', () => {
  const waiting = { kind: 'waiting', number: 0 } as const;
  assert.equal(canStartEliminationRound(waiting, 1, 0), false);
  assert.equal(canStartEliminationRound(waiting, 2, 0), true);
});

it('starts a pause-ended round only after its pause and with two ready players', () => {
  const pause = { kind: 'pause', number: 1, winner: 0, nextAt: 4_000 } as const;
  assert.equal(canStartEliminationRound(pause, 2, 3_999), false);
  assert.equal(canStartEliminationRound(pause, 2, 4_000), true);
  assert.equal(canStartEliminationRound(pause, 1, 4_000), false);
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
