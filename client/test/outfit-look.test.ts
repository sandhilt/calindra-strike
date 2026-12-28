import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_OUTFIT } from '@calindra-strike/shared';
import { playerLook } from '../src/game/render/avatar.ts';

test('a player wears the chosen outfit on every map but the festive one', () => {
  assert.equal(playerLook(NO_OUTFIT, false).outfit, undefined);
  assert.equal(playerLook(2, false).outfit, 2);
});

test('the Christmas kit picked from the name wins over the chosen outfit', () => {
  for (const outfit of [NO_OUTFIT, 2]) {
    const look = playerLook(outfit, true);
    assert.equal(look.festive, true);
    assert.equal(look.outfit, undefined);
  }
});
