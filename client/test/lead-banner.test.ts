import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasLeadBanner, leadBanner, type LeadMoment } from '../src/game/lead-banner.ts';

const base: LeadMoment = { mode: 'ffa', what: 'takes', leader: 3, score: 7, previous: null, viewer: 9, leaderName: 'Ana', leaderColor: '#ffd23f', unit: 'kills' };

test('only the two deathmatch modes get the big lead banner', () => {
  assert.deepEqual(['ffa', 'tdm'].map(mode => hasLeadBanner(mode as LeadMoment['mode'])), [true, true]);
  for (const mode of ['ctf', 'defuse', 'almoco', 'carrapeta', 'lms', 'gincana'] as const) {
    assert.equal(hasLeadBanner(mode), false, mode);
    assert.equal(leadBanner({ ...base, mode }), null, mode);
  }
});

test('another player taking the lead names them in their colour with the score', () => {
  assert.deepEqual(leadBanner(base), { big: 'Ana', verb: 'assumiu a liderança', detail: '', score: '7 kills', tone: 'other', color: '#ffd23f' });
  assert.equal(leadBanner({ ...base, leader: 9, viewer: 9 })?.color, '', 'the viewer\'s own headline takes the tone colour');
});

test('another player keeping the lead reads as continuing', () => {
  assert.equal(leadBanner({ ...base, what: 'continues', previous: 3 })?.verb, 'segue na liderança');
});

test('the viewer taking the lead, keeping it and losing it each get their own wording', () => {
  const taken = leadBanner({ ...base, leader: 9, viewer: 9, previous: 3 });
  assert.equal(taken?.big, 'VOCÊ');
  assert.equal(taken?.verb, 'assumiu a liderança');
  assert.equal(taken?.tone, 'gain');
  const kept = leadBanner({ ...base, what: 'continues', leader: 9, viewer: 9, previous: 9 });
  assert.equal(kept?.verb, 'segura a liderança');
  assert.equal(kept?.tone, 'keep');
  const lost = leadBanner({ ...base, leader: 3, viewer: 9, previous: 9 });
  assert.deepEqual([lost?.big, lost?.verb, lost?.detail, lost?.tone], ['VOCÊ', 'perdeu a liderança', 'para Ana', 'loss']);
});

test('in team modes the viewer speaks for their team, and a rival team is named', () => {
  const team = { ...base, mode: 'tdm' as const, unit: 'kills', leaderName: 'Martelos', leaderColor: '#4da3ff' };
  assert.equal(leadBanner({ ...team, leader: 1, viewer: 1, previous: 0 })?.big, 'SEU TIME');
  assert.equal(leadBanner({ ...team, leader: 1, viewer: 1, previous: 0 })?.tone, 'gain');
  assert.equal(leadBanner({ ...team, leader: 1, viewer: 0, previous: null })?.verb, 'assumiu a liderança');
  assert.equal(leadBanner({ ...team, leader: 1, viewer: 0, previous: null })?.big, 'Martelos');
  const lost = leadBanner({ ...team, leader: 1, viewer: 0, previous: 0 });
  assert.equal(lost?.tone, 'loss');
  assert.equal(lost?.big, 'SEU TIME');
  assert.equal(leadBanner({ ...team, leader: 0, viewer: 0, previous: 0, what: 'continues' })?.verb, 'segura a liderança');
});

test('a spectator (no viewer key) only ever sees the leader, never a gain or a loss', () => {
  const banner = leadBanner({ ...base, viewer: -1, previous: -1 });
  assert.equal(banner?.tone, 'other');
  assert.equal(banner?.big, 'Ana');
});
