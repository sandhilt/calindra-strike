import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, readRewards, type RewardState } from '@calindra-strike/shared';
import { pickRewardPrompt, rewardPrompt } from '../src/game/base/reward-prompts.ts';

const places = getMaps().find((map) => map.id === 'base')?.rewards;
if (!places) throw new Error('Base Militar has reward places');
const locker = places.lockers[0];
const user = { ...locker.at, x: locker.at.x + 1, id: 4, alive: true, zombie: false, onFoot: true };

test('prompt carries rewardChoice distance and describes the shared choice', () => {
  const state = readRewards({ a: 1 }, places);
  const prompt = rewardPrompt(places, state, user, 'E');
  assert.equal(prompt?.line, 'E pega: Mjölnir');
  assert.ok(prompt && prompt.distance < 2);
  assert.equal(rewardPrompt(places, state, { ...user, zombie: true }, 'E'), null);
});

test('the reactor needle prompt wins even when an ordinary base prompt is nearer', () => {
  const state: RewardState = readRewards({ a: 1, h: [20, 1], g: [1, 4, 1, 0.2, 0] }, places);
  const byCore = places.core;
  const player = { ...byCore, id: 4, alive: true, zombie: false, onFoot: true };
  const prompt = rewardPrompt(places, state, player, 'F');
  assert.equal(prompt?.line, 'F para o ponteiro no verde');
  assert.equal(pickRewardPrompt({ distance: 1, line: 'F abre a porta', choice: prompt!.choice }, prompt), prompt?.line);
  assert.equal(pickRewardPrompt({ distance: 2, line: 'F abre a porta', choice: prompt!.choice }, null), 'F abre a porta');
});
