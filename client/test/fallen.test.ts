import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { EliminationRound, GameMode } from '@calindra-strike/shared';
import { isFallen } from '../src/game/fallen.ts';

const playing: EliminationRound = { number: 2, kind: 'playing', endsAt: 90_000 };
const pause: EliminationRound = { number: 2, kind: 'pause', nextAt: 4_000, winner: 7 };
const waiting: EliminationRound = { number: 0, kind: 'waiting' };

test('only one-life rounds fade fallen players', () => {
  const modes: GameMode[] = ['ffa', 'tdm', 'ctf', 'defuse', 'almoco', 'carrapeta', 'lms', 'gincana', 'negocio'];
  const faded = modes.filter(mode => isFallen(mode, 'live', playing, false));
  assert.deepEqual(faded, ['lms', 'gincana', 'negocio']);
});

test('fading needs a live match', () => {
  assert.equal(isFallen('lms', 'warmup', playing, false), false, 'warmup shows no rounds');
  assert.equal(isFallen('gincana', 'podium', pause, false), false, 'the podium keeps every row as it was');
  assert.equal(isFallen('lms', 'live', playing, false), true);
});

test('a waiting round and no round at all fade nobody', () => {
  assert.equal(isFallen('lms', 'live', waiting, false), false, 'before the first round everyone waits');
  assert.equal(isFallen('lms', 'live', undefined, false), false, 'no round snapshot yet');
});

test('an alive player is never faded', () => {
  assert.equal(isFallen('lms', 'live', playing, true), false);
  assert.equal(isFallen('gincana', 'live', pause, true), false, 'survivors stay alive through the pause');
});

test('a player who is not alive is faded while the round plays and through its pause', () => {
  assert.equal(isFallen('lms', 'live', playing, false), true, 'eliminated this round');
  assert.equal(isFallen('lms', 'live', pause, false), true, 'eliminated in the round that just ended');
});

