import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, readRewards, REACTOR_HITS, REACTOR_ZONE, type RewardEvent } from '@calindra-strike/shared';
import { RewardSync, rewardHud } from '../src/game/base/reward-sync.ts';

const places = getMaps().find((map) => map.id === 'base')?.rewards;
if (!places) throw new Error('Base Militar has reward places');

test('reward sync decodes snapshots, blends the needle from server phases, and holds the newest state', () => {
  const sync = new RewardSync();
  const first = { a: 1 as const, h: [30, 1] as const, i: [[0, 7], [1, 0, 0, 0]] as const, g: [0, 7, 1, 0.2, 0] as const };
  const next = { ...first, h: [32, 1] as const, g: [0, 7, 2, 0.3, 2] as const };
  sync.push(first, places, 100);
  sync.push(next, places, 200);
  assert.equal(sync.sample(150)?.reactor.kind, 'hot');
  const middle = sync.sample(150);
  assert.equal(middle?.reactor.kind === 'hot' ? middle.reactor.game?.phase : null, 1);
  const held = sync.sample(250);
  assert.equal(held?.reactor.kind === 'hot' ? held.reactor.game?.phase : null, 2);
  sync.event({ kind: 'reactor', phase: 'hot' });
  assert.deepEqual(sync.takeEvents(), [{ kind: 'reactor', phase: 'hot' } satisfies RewardEvent]);
  assert.deepEqual(sync.takeEvents(), []);
  sync.reset();
  assert.equal(sync.latest, null);
  assert.equal(sync.sample(300), null);
});

test('reward HUD contains only viewer buffs, hot heat, and items carried by the viewer; rest is empty', () => {
  const sync = new RewardSync();
  sync.push({ a: 1, b: [[3, 1, 61, 0, 0], [8, 40, 0, 90, 1]], h: [41, 1], i: [[0, 8], [1, 3], [2, 0, 0, 0]] }, places, 0);
  assert.deepEqual(rewardHud(sync.latest, 3), {
    buffs: [{ kind: 'ammo', seconds: 1 }, { kind: 'immune', seconds: 2 }], dog: null, heat: 41, carrying: ['reagent'], needle: null, scheduler: null,
  });
  assert.deepEqual(rewardHud(null, 3), { buffs: [], dog: null, heat: null, carrying: [], needle: null, scheduler: null });
  sync.push({}, places, 10);
  assert.deepEqual(rewardHud(sync.latest, 3), { buffs: [], dog: null, heat: null, carrying: [], needle: null, scheduler: null });
});

test('the HUD counts down only the own dog of the viewer, in whole seconds', () => {
  const sync = new RewardSync();
  sync.push({ a: 1, d: [[3, 1, 0, 2, 450]] }, places, 0);
  assert.equal(rewardHud(sync.latest, 3).dog, 8);
  assert.equal(rewardHud(sync.latest, 7).dog, null);
});

test('the needle is in the HUD only for the one who plays it', () => {
  const sync = new RewardSync();
  sync.push({ a: 1, h: [30, 1], i: [[0, 7], [1, 0, 0, 0]], g: [0, 7, 1, 0.2, 0] }, places, 0);
  assert.deepEqual(rewardHud(sync.latest, 7).needle, { at: 0.5, green: 0.2, zone: REACTOR_ZONE, hits: 1, needed: REACTOR_HITS });
  assert.equal(rewardHud(sync.latest, 3).needle, null);
});

test('only the player of the Escalonador gets its panel: the creature under the lamp and the counts', () => {
  const places = getMaps().find((map) => map.id === 'base')?.rewards;
  if (!places) throw new Error('Base Militar has reward places');
  const state = readRewards({ a: 1, s: 1, q: [0, 3, 1, 9, 2, 1] }, places);
  assert.deepEqual(rewardHud(state, 3).scheduler, { creature: 'Daemon', hits: 2, needed: 4, misses: 1, allowed: 3 });
  assert.equal(rewardHud(state, 4).scheduler, null);
});
