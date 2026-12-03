import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discAlpha, softSpriteTexture } from '../src/game/render/soft-sprite.ts';

test('a weather sprite is full in its core and empty at its rim, so flakes and embers draw round', () => {
  assert.equal(discAlpha(0), 1);
  assert.equal(discAlpha(0.1), 1);
  assert.equal(discAlpha(0.5), 0);
  assert.equal(discAlpha(0.7), 0);
  let last = 1;
  for (let r = 0.15; r <= 0.5; r += 0.01) {
    const a = discAlpha(r);
    assert.ok(a <= last + 1e-9, `fades outward at ${r.toFixed(2)}`);
    last = a;
  }
  assert.ok(discAlpha(0.33) > 0 && discAlpha(0.33) < 1, 'a soft edge, not a hard cut');
});

test('the sprite is one shared texture whose corners are transparent', () => {
  const texture = softSpriteTexture();
  assert.equal(softSpriteTexture(), texture, 'built once and shared');
  const data = texture.image.data as Uint8Array;
  const size = texture.image.width;
  assert.equal(data[3], 0, 'the corner pixel is clear');
  const centre = 4 * ((size / 2) * size + size / 2);
  assert.equal(data[centre + 3], 255, 'the centre pixel is opaque');
});
