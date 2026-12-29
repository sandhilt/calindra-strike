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

test('a new pair of realms, or the same pair on swapped sides, rebuilds them in a team mode only', () => {
  const scope = (mode: 'tdm' | 'ffa', realms?: number[]) => ({ mode, realms, festive: false });
  assert.equal(avatarsNeedRebuild(scope('tdm', [0, 4]), scope('tdm', [0, 4])), false);
  assert.equal(avatarsNeedRebuild(scope('tdm', [0, 4]), scope('tdm', [0, 8])), true);
  assert.equal(avatarsNeedRebuild(scope('tdm', [0, 4]), scope('tdm', [4, 0])), true);
  assert.equal(avatarsNeedRebuild(scope('tdm'), scope('tdm', [4, 0])), true);
  assert.equal(avatarsNeedRebuild(scope('ffa', [0, 4]), scope('ffa', [0, 8])), false);
});
