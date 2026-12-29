import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markerLook } from '../src/game/render/accent.ts';

test('a marker on a light accent keeps the dark ink of the lime markers', () => {
  assert.equal(markerLook('#a5fa00').ink, '#112000');
});

test('a marker on the Vulcao red takes white ink, so its glyph reads', () => {
  assert.equal(markerLook('#e0141c').ink, '#ffffff');
});

test('the glow is the accent at 80 percent', () => {
  assert.equal(markerLook('#e0141c').glow, 'rgba(224, 20, 28, 0.8)');
});
