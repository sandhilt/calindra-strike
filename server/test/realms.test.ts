import assert from 'node:assert/strict';
import { test } from 'node:test';
import { realmPairFor } from '@calindra-strike/shared';
import { Game } from '../src/game.ts';

const base = { maxPlayers: 24, matchMs: 300_000, podiumMs: 5000, warmupMinPlayers: 2 };

test('the match info carries the realms of the two sides, from the server seed', () => {
  const game = new Game({ ...base, weatherSeed: 424_242 });
  assert.deepEqual(game['matchInfo']().realms, realmPairFor(0, 424_242));
});

test('a new match draws its own pair, and the info keeps the pair for the whole match', () => {
  const game = new Game({ ...base, weatherSeed: 99 });
  game.startMatch();
  const first = game['matchInfo']().realms;
  assert.deepEqual(first, realmPairFor(1, 99));
  assert.deepEqual(game['matchInfo']().realms, first);
  game.startMatch();
  assert.deepEqual(game['matchInfo']().realms, realmPairFor(2, 99));
});

test('the realms come from the seed, not from the injected random source', () => {
  const game = new Game({ ...base, weatherSeed: 7, random: () => 0.123 });
  game.startMatch();
  assert.deepEqual(game['matchInfo']().realms, realmPairFor(1, 7));
});

test('a server started without a seed draws its pairs from seed 0', () => {
  assert.deepEqual(new Game(base)['matchInfo']().realms, realmPairFor(0, 0));
});

test('the realms field survives the wire, and a message without it has none', () => {
  const info = new Game(base)['matchInfo']();
  assert.deepEqual((JSON.parse(JSON.stringify(info)) as { realms?: number[] }).realms, info.realms);
  assert.equal((JSON.parse(JSON.stringify({ ...info, realms: undefined })) as { realms?: number[] }).realms, undefined);
});
