import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_OUTFIT, OUTFITS } from '@calindra-strike/shared';
import { OUTFIT_COLUMNS, START_YAW_RAD, TURN_SECONDS, faceAngleToCamera, isFestiveMap, isOutfitArrow, moveOutfit, startingOutfit, turnRadPerSecond } from '../src/ui/outfit-nav.ts';

test('arrow keys move one card, a row with Up and Down, and stop at the ends', () => {
  assert.equal(moveOutfit(0, 'ArrowRight'), 1);
  assert.equal(moveOutfit(1, 'ArrowLeft'), 0);
  assert.equal(moveOutfit(0, 'ArrowLeft'), 0);
  assert.equal(moveOutfit(OUTFITS.length - 1, 'ArrowRight'), OUTFITS.length - 1);
  assert.equal(moveOutfit(1, 'ArrowDown'), 1 + OUTFIT_COLUMNS);
  assert.equal(moveOutfit(4, 'ArrowUp'), 4 - OUTFIT_COLUMNS);
  assert.equal(moveOutfit(1, 'ArrowUp'), 0);
  assert.equal(moveOutfit(5, 'ArrowDown'), 5);
});

test('only the four arrow keys are recognised', () => {
  assert.equal(isOutfitArrow('ArrowUp'), true);
  assert.equal(isOutfitArrow('Enter'), false);
  assert.equal(isOutfitArrow('toString'), false);
});

test('the screen opens on the saved outfit, or the plain soldier when nothing valid was saved', () => {
  assert.equal(startingOutfit(3), 3);
  assert.equal(startingOutfit(undefined), NO_OUTFIT);
  assert.equal(startingOutfit(99), NO_OUTFIT);
  assert.equal(startingOutfit(-1), NO_OUTFIT);
  assert.equal(startingOutfit('frog'), NO_OUTFIT);
});

test('a map is festive only when the server reports that map and it is flagged', () => {
  const maps = [{ name: 'Shopping' }, { name: 'Shopping de Natal', festive: true as const }];
  assert.equal(isFestiveMap('Shopping de Natal', maps), true);
  assert.equal(isFestiveMap('Shopping', maps), false);
  assert.equal(isFestiveMap('Desconhecido', maps), false);
});

test('the figure turns once every 20 seconds, starting from a three quarter view', () => {
  assert.equal(TURN_SECONDS, 20);
  assert.ok(Math.abs(turnRadPerSecond() * TURN_SECONDS - 2 * Math.PI) < 1e-9);
  assert.ok(START_YAW_RAD > Math.PI && START_YAW_RAD < 2 * Math.PI);
});

test('the figure starts with its face towards the camera, within 45 degrees', () => {
  assert.ok(faceAngleToCamera(START_YAW_RAD) < Math.PI / 4);
  assert.ok(faceAngleToCamera(0) > Math.PI * 0.99, 'yaw 0 shows the back');
  assert.ok(faceAngleToCamera(Math.PI) < 1e-9, 'half a turn faces the camera');
});
