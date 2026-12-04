import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dropPanelAltitude } from '../src/game/drop-panel.ts';

test('the panel shows the altitude while the pointer steers the dive', () => {
  assert.equal(dropPanelAltitude(1200, true, false), 1200);
});

test('the panel hides while an overlay frees the pointer, so it never covers the weapon list', () => {
  assert.equal(dropPanelAltitude(1200, false, false), null);
});

test('the buy menu frees the pointer but the panel stays, docked on the other side', () => {
  assert.equal(dropPanelAltitude(1200, false, true), 1200);
});

test('no altitude means no panel', () => {
  assert.equal(dropPanelAltitude(null, true, false), null);
  assert.equal(dropPanelAltitude(null, false, true), null);
});
