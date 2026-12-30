import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, readRewards, type RewardState } from '@calindra-strike/shared';
import { rewardPrompt } from '../src/game/base/reward-prompts.ts';
import { pickUseLine } from '../src/game/base/escape-prompts.ts';

const places = getMaps().find((map) => map.id === 'base')?.rewards;
if (!places) throw new Error('Base Militar has reward places');
const locker = places.lockers[0];
const user = { ...locker.at, x: locker.at.x + 1, id: 4, alive: true, zombie: false, onFoot: true, ill: false };

test('prompt carries rewardChoice distance and describes the shared choice', () => {
  const state = readRewards({ a: 1 }, places);
  const prompt = rewardPrompt(places, state, user, 'E');
  assert.equal(prompt?.line, 'E pega: Mjölnir');
  assert.ok(prompt && prompt.distance < 2);
  assert.equal(prompt?.first, false);
  assert.equal(rewardPrompt(places, state, { ...user, zombie: true }, 'E'), null);
});

test('the reactor needle prompt is first and wins even when an ordinary base prompt is nearer', () => {
  const state: RewardState = readRewards({ a: 1, h: [20, 1], g: [1, 4, 1, 0.2, 0] }, places);
  const player = { ...places.core, id: 4, alive: true, zombie: false, onFoot: true, ill: false };
  const prompt = rewardPrompt(places, state, player, 'F');
  assert.equal(prompt?.line, 'F para o ponteiro no verde');
  assert.equal(prompt?.first, true);
  const base = { distance: 1, line: 'F abre a porta' };
  assert.equal(pickUseLine(base, null, null, prompt), prompt?.line);
  assert.equal(pickUseLine({ distance: 2, line: 'F abre a porta' }, null, null, null), 'F abre a porta');
});

test('the nearest of base, escape, hazard and reward wins, a tie going to the one applied first', () => {
  const reward = { distance: 30, line: 'E pega munição' };
  assert.equal(pickUseLine({ distance: 40, line: 'base' }, null, null, reward), 'E pega munição');
  assert.equal(pickUseLine({ distance: 30, line: 'base' }, null, null, reward), 'base', 'a tie goes to the base');
  assert.equal(pickUseLine({ distance: 50, line: 'base' }, { distance: 40, line: 'escape' }, { distance: 35, line: 'hazard' }, reward), 'E pega munição');
  assert.equal(pickUseLine({ distance: 50, line: 'base' }, { distance: 40, line: 'escape' }, { distance: 35, line: 'hazard' }, { distance: 36, line: 'E pega munição' }), 'hazard');
  assert.equal(pickUseLine(null, null, null, null), null);
});
