import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarsNeedRebuild } from '../src/game/look-rebuild.ts';

test('a match on the same mode and map keeps the avatars', () => {
  assert.equal(avatarsNeedRebuild({ mode: 'tdm', festive: false }, { mode: 'tdm', festive: false }), false);
});

test('a new map in the same mode rebuilds them when the Christmas kit comes or goes', () => {
  assert.equal(avatarsNeedRebuild({ mode: 'ffa', festive: false }, { mode: 'ffa', festive: true }), true);
  assert.equal(avatarsNeedRebuild({ mode: 'ffa', festive: true }, { mode: 'ffa', festive: false }), true);
});

test('a new mode rebuilds them', () => {
  assert.equal(avatarsNeedRebuild({ mode: 'ffa', festive: false }, { mode: 'tdm', festive: false }), true);
});
