import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isLavaKill, lavaFeedLine, LAVA_FEED_VERB } from '../src/game/lava-kill.ts';

test('only a kill the server marks lava: 1 is a lava death', () => {
  assert.equal(isLavaKill({ lava: 1 }), true);
  assert.equal(isLavaKill({}), false);
  assert.equal(isLavaKill({ lava: undefined }), false);
});

test('the lava feed line names the victim and the burn, with no killer', () => {
  assert.equal(lavaFeedLine('Ana'), 'Ana queimou na lava');
  assert.equal(lavaFeedLine('Ana'), `Ana ${LAVA_FEED_VERB}`);
});
