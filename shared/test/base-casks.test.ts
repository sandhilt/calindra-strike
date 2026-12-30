import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_FURNITURE, CASK_DRUMS, DRUM_SOLID } from '../src/maps/base/furniture.ts';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';

const DRUM_COUNT = 68;

test('every cask stands on a drum of its own spot', () => {
  assert.equal(CASK_DRUMS.length, BASE_HAZARDS.casks.length);
  for (const [i, cask] of BASE_HAZARDS.casks.entries()) {
    const drum = CASK_DRUMS[i];
    assert.ok(drum.kind === 'rad' || drum.kind === 'toxic', 'cask ' + i + ' is a drum');
    assert.equal(drum.y, cask.y, 'cask ' + i + ' floor');
    assert.ok(Math.hypot(drum.x - cask.x, drum.z - cask.z) < 0.01, 'cask ' + i + ' spot');
  }
});

test('one drum per spot, every drum solid, all 68 drums of Base Militar placed', () => {
  const drums = BASE_FURNITURE.filter((place) => place.kind === 'rad' || place.kind === 'toxic');
  assert.equal(drums.length, DRUM_COUNT);
  const spots = new Set<string>();
  for (const drum of drums) {
    const key = drum.x + ',' + drum.y + ',' + drum.z;
    assert.ok(!spots.has(key), 'one drum at ' + key);
    spots.add(key);
    assert.deepEqual(drum.solid, DRUM_SOLID, 'drum at ' + key + ' has the drum solid');
  }
});
