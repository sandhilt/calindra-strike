import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/game.ts';

const base = { maxPlayers: 24, matchMs: 300_000, podiumMs: 5000, warmupMinPlayers: 2 };

test('the match info carries the weather seed the server was started with', () => {
  assert.equal(new Game({ ...base, weatherSeed: 424_242 })['matchInfo']().weatherSeed, 424_242);
});

test('a server started without a seed sends 0, the fixed table', () => {
  assert.equal(new Game(base)['matchInfo']().weatherSeed, 0);
});
