import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Drip, HazardEvent } from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { hazardNotice } from '../src/game/base/hazard-texts.ts';
import { dripPictures } from '../src/game/render/base-hazard-radiation.ts';
import { hazardPictures } from '../src/debug/scenario-hazards.ts';

test('a drip that hits the viewer says so, and the others hear nothing', () => {
  const hit: HazardEvent = { kind: 'drip', phase: 'hit', target: 4 };
  assert.equal(hazardNotice(hit, BASE_HAZARDS, 4)?.text, 'Pingou radiação em você');
  assert.equal(hazardNotice(hit, BASE_HAZARDS, 5), null);
});

test('a drop from the wire is drawn at its floor spot, with its release height and age', () => {
  const drip: Drip = { x: 10, z: -20, floor: -420, fromY: -268, age: 33 };
  assert.deepEqual(dripPictures([drip]), [{ at: { x: 10, y: -420, z: -20 }, fromY: -268, age: 33 }]);
});

test('the explorer shows drops on the perigos row, falling and on the floor', () => {
  const picture = hazardPictures('drips', BASE_HAZARDS, { x: 0, y: -400, z: 0 }, 10);
  const drops = picture.drips ?? [];
  assert.equal(drops.length, 3);
  for (const drop of drops) assert.ok(drop.age >= 0);
  assert.ok(drops.some((d) => d.at.y === -200 || d.at.y === -420));
});
