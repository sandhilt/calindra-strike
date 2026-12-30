import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, readRewards } from '@calindra-strike/shared';
import {
  armingLine, FIND_CHIME_UNITS, findChime, rewardChips, rewardNotice, rewardSound, rewardSpot,
} from '../src/game/base/reward-texts.ts';

test('reward notices use the rule text and target private messages at their owner', () => {
  assert.deepEqual(rewardNotice({ kind: 'cache', target: 2, cache: 0, reward: 'ammo' }, 2, 'Kernel'), {
    text: 'Munição perfurante: dano dobrado', tone: 'good',
  });
  assert.equal(rewardNotice({ kind: 'dog-left', target: 3 }, 2, 'Kernel'), null);
  assert.equal(rewardNotice({ kind: 'dog-left', target: 2 }, 2, 'Kernel')?.text, 'O cachorro farejou outra branch e foi embora');
  assert.equal(rewardNotice({ kind: 'reactor-item', target: 2, item: 'boron' }, 2, 'Kernel')?.text, 'Você pegou: barras de boro');
});

test('reactor outcomes distinguish heat, miss, sample, and stable notices', () => {
  assert.equal(rewardNotice({ kind: 'reactor', phase: 'hot' }, 1, 'Kernel')?.text,
    'Kernel acordou no reator! Pegue boro e reagente. Agitado, ele traz desastres mais rápidos.');
  assert.equal(rewardNotice({ kind: 'reactor', phase: 'overheated' }, 1, 'Kernel')?.text, 'O reator passou do limite! Blackout e vazamento radioativo.');
  assert.equal(rewardNotice({ kind: 'reactor-game', target: 1, station: 'core', phase: 'stable' }, 1, 'Kernel')?.text,
    'Reator estável! OOM Killer sem superaquecer por 120 s e você imune por 60 s. Os desastres voltam ao ritmo normal.');
  assert.equal(rewardNotice({ kind: 'reactor-game', target: 2, station: 'core', phase: 'miss' }, 1, 'Kernel'), null);
});

test('reward sounds are placed at the cache, the locker, the core and the station, and the notice-only events make none', () => {
  const places = getMaps().find((map) => map.id === 'base')?.rewards;
  if (!places) throw new Error('Base Militar has reward places');
  assert.equal(rewardSound({ kind: 'cache', target: 2, cache: 1, reward: 'kit' }), 'loot');
  assert.deepEqual(rewardSpot({ kind: 'cache', target: 2, cache: 1, reward: 'kit' }, places), places.caches[1].at);
  assert.deepEqual(rewardSpot({ kind: 'reactor', phase: 'hot' }, places), places.core);
  assert.equal(rewardSound({ kind: 'reactor', phase: 'overheated' }), 'boom');
  assert.deepEqual(rewardSpot({ kind: 'reactor-game', target: 2, station: 'tank', phase: 'hit' }, places), places.tank);
  assert.equal(rewardSound({ kind: 'reactor-game', target: 2, station: 'core', phase: 'miss' }), 'denied');
  assert.equal(rewardSound({ kind: 'reactor-game', target: 2, station: 'core', phase: 'stable' }), 'fanfare');
  assert.equal(rewardSound({ kind: 'boon', phase: 'appeared', nook: 0 }), null);
  assert.equal(rewardSound({ kind: 'dog-left', target: 2 }), null);
  assert.equal(rewardSpot({ kind: 'reactor-item', target: 2, item: 'boron' }, places), null);
});

test('the find chimes once when the viewer comes near its nook, and a find that is gone chimes nothing', () => {
  const places = getMaps().find((map) => map.id === 'base')?.rewards;
  if (!places) throw new Error('Base Militar has reward places');
  const near = { ...places.nooks[2], x: places.nooks[2].x + 10 };
  const state = readRewards({ a: 1, f: [0, 2, 0] }, places);
  const far = { x: places.nooks[2].x + FIND_CHIME_UNITS + 50, y: 0, z: places.nooks[2].z };
  assert.equal(findChime(state, places, far, null), null);
  const due = findChime(state, places, near, null);
  assert.equal(due?.key, `2:${state.boon?.kind}`);
  assert.deepEqual(due?.spot, places.nooks[2]);
  assert.equal(findChime(state, places, near, due?.key ?? null), null, 'the same find does not chime twice');
  assert.equal(findChime(readRewards({ a: 1 }, places), places, near, null), null, 'a find that is gone chimes nothing');
});

test('the HUD chips are the buffs with seconds left, the heat while hot and the items carried, and the arming line only for a survivor with the hammer', () => {
  assert.deepEqual(rewardChips({
    buffs: [{ kind: 'ammo', seconds: 42 }, { kind: 'pace', seconds: 7 }], heat: 41.6, carrying: ['reagent'], needle: null, scheduler: null,
  }), ['Munição perfurante 42 s', 'Passo rápido 7 s', 'Calor do reator 42%', 'Carregando: reagente azul']);
  assert.deepEqual(rewardChips({ buffs: [], heat: null, carrying: [], needle: null, scheduler: null }), []);
  assert.equal(armingLine({ survivor: true, pistolOnly: true, active: false }), 'Equipe-se no alojamento');
  assert.equal(armingLine({ survivor: true, pistolOnly: true, active: true }), null, 'the first zombie ends the objective');
  assert.equal(armingLine({ survivor: true, pistolOnly: false, active: false }), null, 'a gun in hand ends it');
  assert.equal(armingLine({ survivor: false, pistolOnly: true, active: false }), null);
});

test('everybody hears how the Escalonador ended, only the player how it goes, naming the reactor creature', () => {
  for (const phase of ['started', 'hit', 'miss'] as const) {
    assert.equal(rewardNotice({ kind: 'sandbox', target: 2, phase }, 1, 'Kernel'), null);
    assert.ok(rewardNotice({ kind: 'sandbox', target: 2, phase }, 2, 'Kernel'));
  }
  assert.equal(rewardNotice({ kind: 'sandbox', target: 2, phase: 'won' }, 1, 'Kernel')?.text, 'A Sandbox dorme fundo e Kernel se acalmou no reator.');
  assert.equal(rewardNotice({ kind: 'sandbox', target: 2, phase: 'lost' }, 1, 'Kernel')?.tone, 'bad');
});
