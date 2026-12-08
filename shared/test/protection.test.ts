import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPAWN_PROTECT_TICKS, isUntouchable } from '../src/index.ts';

test('a player is untouchable while gliding, protected or in a lift cab, and touchable otherwise', () => {
  for (const dropping of [false, true]) {
    for (const protect of [0, 1, SPAWN_PROTECT_TICKS]) {
      for (const inCab of [false, true]) {
        const expected = dropping || protect > 0 || inCab;
        assert.equal(isUntouchable({ dropping, protect }, inCab), expected, `dropping ${dropping} protect ${protect} cab ${inCab}`);
      }
    }
  }
});
