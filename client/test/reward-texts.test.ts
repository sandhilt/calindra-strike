import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rewardNotice } from '../src/game/base/reward-texts.ts';

test('reward notices use the rule text and target private messages at their owner', () => {
  assert.deepEqual(rewardNotice({ kind: 'cache', target: 2, cache: 0, reward: 'ammo' }, 2), {
    text: 'Munição perfurante: dano dobrado', tone: 'good',
  });
  assert.equal(rewardNotice({ kind: 'dog-left', target: 3 }, 2), null);
  assert.equal(rewardNotice({ kind: 'dog-left', target: 2 }, 2)?.text, 'O cachorro farejou outra branch e foi embora');
  assert.equal(rewardNotice({ kind: 'reactor-item', target: 2, item: 'boron' }, 2)?.text, 'Você pegou: barras de boro');
});

test('reactor outcomes distinguish heat, miss, sample, and stable notices', () => {
  assert.equal(rewardNotice({ kind: 'reactor', phase: 'hot' }, 1)?.text, 'O reator está esquentando e o ser acordou! Pegue boro e reagente.');
  assert.equal(rewardNotice({ kind: 'reactor', phase: 'overheated' }, 1)?.text, 'O reator passou do limite! Blackout e vazamento radioativo.');
  assert.equal(rewardNotice({ kind: 'reactor-game', target: 1, station: 'core', phase: 'stable' }, 1)?.text,
    'Reator estável! Torretas sem superaquecer por 120 s e você imune por 60 s.');
  assert.equal(rewardNotice({ kind: 'reactor-game', target: 2, station: 'core', phase: 'miss' }, 1), null);
});
