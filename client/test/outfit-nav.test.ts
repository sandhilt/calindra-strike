import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_OUTFIT, OUTFITS } from '@calindra-strike/shared';
import { OUTFIT_COLUMNS, isFestiveMap, isOutfitArrow, moveOutfit, startingOutfit } from '../src/ui/outfit-nav.ts';

test('arrow keys move one card, a row with Up and Down, and stop at the ends', () => {
  assert.equal(moveOutfit(0, 'ArrowRight'), 1);
  assert.equal(moveOutfit(1, 'ArrowLeft'), 0);
  assert.equal(moveOutfit(0, 'ArrowLeft'), 0);
  assert.equal(moveOutfit(OUTFITS.length - 1, 'ArrowRight'), OUTFITS.length - 1);
  assert.equal(moveOutfit(1, 'ArrowDown'), 1 + OUTFIT_COLUMNS);
  assert.equal(moveOutfit(4, 'ArrowUp'), 4 - OUTFIT_COLUMNS);
  assert.equal(moveOutfit(1, 'ArrowUp'), 0);
  assert.equal(moveOutfit(OUTFITS.length - 2, 'ArrowDown'), OUTFITS.length - 1, 'a short last row stops at the last card');
  assert.equal(moveOutfit(OUTFITS.length - 1, 'ArrowDown'), OUTFITS.length - 1);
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
