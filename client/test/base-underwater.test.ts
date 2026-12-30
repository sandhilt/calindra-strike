import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { FloodState } from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { viewerUnderwater } from '../src/game/base/underwater.ts';

const DRY: FloodState = { level: 0, filling: false };
/** The middle of the long flooded trench (its surface rests at -850). */
const TRENCH = { x: 686, z: 714 };

test('a head under the surface of a flooded trench is under water; the feet alone are not', () => {
  assert.equal(viewerUnderwater(BASE_HAZARDS, DRY, { ...TRENCH, y: -930 }, false), true, 'standing, the eyes are 60 above the feet');
  assert.equal(viewerUnderwater(BASE_HAZARDS, DRY, { ...TRENCH, y: -860 }, false), false, 'wading at the floor of the tunnel');
});

test('a crouched head is lower, so it clears the surface sooner', () => {
  assert.equal(viewerUnderwater(BASE_HAZARDS, DRY, { ...TRENCH, y: -870 }, true), false, 'the crouched eyes are 27 above the feet');
  assert.equal(viewerUnderwater(BASE_HAZARDS, DRY, { ...TRENCH, y: -880 }, true), true);
});

test('dry ground is never under water', () => {
  assert.equal(viewerUnderwater(BASE_HAZARDS, DRY, { x: 0, y: 0, z: 0 }, false), false);
});
