import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { isWalkIn } from '../src/game/render/mat-sides.ts';

test('a bush the players can walk into is drawn from both sides', () => {
  const bushes = getMaps().flatMap((map) => map.boxes.filter((box) => box.mat === 'plant' && !box.solid));
  assert.ok(bushes.length > 0, 'the maps have walk-through foliage');
  assert.equal(isWalkIn('plant'), true);
});

test('a solid wall keeps drawing one side only', () => {
  for (const mat of ['concrete', 'crate', 'metal', 'charcoal'] as const) assert.equal(isWalkIn(mat), false, mat);
});
