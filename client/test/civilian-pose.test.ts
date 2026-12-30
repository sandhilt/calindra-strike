import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DUCK_EYE, PRONE_EYE, STAND_EYE, getMaps, type Vec3 } from '@calindra-strike/shared';
import {
  ALERT_RANGE_UNITS, LOST_HIDE_SECONDS, alertShown, crawlRoofsOf, isCrawling, lostPose, turnsToPlayer, type CrawlRoof,
} from '../src/game/render/civilian-pose.ts';

const baseRoofs = (): readonly CrawlRoof[] => {
  const base = getMaps().find((m) => m.id === 'base');
  if (!base) throw new Error('the base map exists');
  return crawlRoofsOf(base.boxes);
};

test('the base map has crawl vents, and a civilian on their floor crawls under the roof only', () => {
  const roofs = baseRoofs();
  assert.ok(roofs.length > 0, 'the bunker has crawl vents');
  const [roof] = roofs;
  const middle = { x: (roof.minX + roof.maxX) / 2, z: (roof.minZ + roof.maxZ) / 2 };
  assert.equal(isCrawling(roofs, { ...middle, y: 0 }), true);
  assert.equal(isCrawling(roofs, { ...middle, y: roof.y + 10 }), false, 'a civilian above the roof stands');
  assert.equal(isCrawling(roofs, { ...middle, y: roof.y - 240 }), false, 'a civilian on the level below stands');
});

test('a civilian in the open room beside the vents stands', () => {
  const roofs = baseRoofs();
  const [roof] = roofs;
  const outside: Vec3 = { x: roof.minX - 500, y: 0, z: roof.minZ - 500 };
  assert.equal(isCrawling(roofs, outside), false);
});

test('a lost civilian falls over, then is hidden', () => {
  const standing = lostPose(0);
  assert.equal(Math.abs(standing.tilt), 0);
  assert.equal(lostPose(1).tilt, -Math.PI / 2, 'it has fallen flat well before it is hidden');
  assert.equal(lostPose(1).visible, true);
  assert.equal(lostPose(LOST_HIDE_SECONDS).visible, false);
});

test('the alert shows for a civilian about the height of the player only', () => {
  const at: Vec3 = { x: 0, y: 0, z: 0 };
  assert.equal(alertShown(at, { x: 500, y: ALERT_RANGE_UNITS - 1, z: 0 }), true);
  assert.equal(alertShown(at, { x: 0, y: ALERT_RANGE_UNITS + 1, z: 0 }), false);
});

test('a waiting civilian turns to a player on its floor in any stance, not to one a floor away or far off', () => {
  const at = { x: 0, y: -200, z: 0 };
  for (const eye of [STAND_EYE, DUCK_EYE, PRONE_EYE]) assert.ok(turnsToPlayer(at, { x: 100, y: at.y + eye, z: 0 }));
  assert.ok(!turnsToPlayer(at, { x: 100, y: STAND_EYE, z: 0 }), 'the floor above');
  assert.ok(!turnsToPlayer(at, { x: 900, y: at.y + STAND_EYE, z: 0 }), 'far off');
});
