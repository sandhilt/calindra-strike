import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLAYER_RADIUS } from '@calindra-strike/shared';
import { depthResolutionUnits, WORLD_FAR_UNITS, WORLD_NEAR_UNITS } from '../src/game/render/world-camera.ts';

test('the depth buffer tells faces 0.3 units apart across the whole mall', () => {
  const SHOPPING_LENGTH_UNITS = 3072;
  assert.ok(depthResolutionUnits(SHOPPING_LENGTH_UNITS) < 0.3);
  assert.ok(depthResolutionUnits(2000) < 0.1);
});

test('the near plane never clips a wall the player can stand against', () => {
  assert.ok(WORLD_NEAR_UNITS < PLAYER_RADIUS / 2);
  assert.ok(WORLD_FAR_UNITS > WORLD_NEAR_UNITS);
});
