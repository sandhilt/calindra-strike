import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_OUTFIT, OUTFITS } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { START_YAW_RAD, SHELVES, previewRenderOptions, previewStepSeconds, TURN_SECONDS, faceAngleToCamera, isFestiveMap, isOutfitArrow, nearestOutfit, shelfOf, startingOutfit, turnRadPerSecond } from '../src/ui/outfit-nav.ts';

/** Cards laid out as rows of centres: row r, column c sits at (c * 100, r * 100). */
function grid(rows: readonly (readonly number[])[]) {
  return rows.flatMap((row, r) => row.map((id, c) => ({ id, x: c * 100, y: r * 100 })));
}

test('arrow keys go to the card the eye sees next, and stay put at an edge', () => {
  const cards = grid([[0, 1, 2], [3, 4, 5]]);
  assert.equal(nearestOutfit(cards, 0, 'ArrowRight'), 1);
  assert.equal(nearestOutfit(cards, 2, 'ArrowRight'), 2);
  assert.equal(nearestOutfit(cards, 1, 'ArrowLeft'), 0);
  assert.equal(nearestOutfit(cards, 1, 'ArrowDown'), 4);
  assert.equal(nearestOutfit(cards, 4, 'ArrowUp'), 1);
  assert.equal(nearestOutfit(cards, 0, 'ArrowUp'), 0);
});

test('a card straight below wins over one further along the row below', () => {
  const cards = [
    { id: 0, x: 0, y: 0 }, { id: 1, x: 100, y: 0 },
    { id: 2, x: 0, y: 100 }, { id: 3, x: 100, y: 100 }, { id: 4, x: 200, y: 100 },
  ];
  assert.equal(nearestOutfit(cards, 1, 'ArrowDown'), 3);
  assert.equal(nearestOutfit(cards, 0, 'ArrowDown'), 2);
});

test('a missing current card leaves the selection alone', () => {
  assert.equal(nearestOutfit(grid([[0, 1]]), 9, 'ArrowRight'), 9);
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

test('the shelves are the house, Nordic, Christmas and tool outfits, in that order', () => {
  assert.deepEqual(SHELVES.map((s) => s.title), ['Da casa', 'Nórdicos', 'Natal', 'Ferramentas']);
  for (const outfit of OUTFITS) assert.ok(['house', 'nordic', 'christmas', 'tools'].includes(shelfOf(outfit)));
  assert.equal(shelfOf({}), 'house', 'an outfit without a group stands on the house shelf');
  assert.equal(shelfOf({ group: 'nordic' }), 'nordic');
});

test('the performance tier draws at pixel ratio 1 with no antialiasing and no shadows, even on a retina screen', () => {
  assert.deepEqual(previewRenderOptions(QUALITY.performance, 2), { antialias: false, shadows: false, pixelRatio: 1 });
});

test('the high tier keeps antialiasing and shadows, and its pixel ratio stays under its cap', () => {
  const options = previewRenderOptions(QUALITY.high, 3);
  assert.equal(options.antialias, true);
  assert.equal(options.shadows, true);
  assert.equal(options.pixelRatio, QUALITY.high.maxPixelRatio);
});

test('the preview never steps back in time, and a stall is cut short', () => {
  assert.equal(previewStepSeconds(1000, 1400), 0);
  assert.equal(previewStepSeconds(1016, 1000), 0.016);
  assert.equal(previewStepSeconds(9000, 1000), 0.1);
});

test('arrows reach the last Nordic card and continue onto the Christmas shelf', () => {
  const ids = SHELVES.map(({ group }) => OUTFITS.flatMap((o, id) => shelfOf(o) === group ? [id] : []));
  const [house, nordic, christmas, tools] = ids;
  assert.equal(nordic.length, 11);
  const cards = grid([house, nordic.slice(0, 6), nordic.slice(6), christmas, tools.slice(0, 6), tools.slice(6)]);
  assert.equal(tools.length, 10);
  assert.equal(nearestOutfit(cards, christmas[0], 'ArrowDown'), 19);
  assert.equal(nearestOutfit(cards, 22, 'ArrowDown'), 28);
  assert.equal(nearestOutfit(cards, 28, 'ArrowUp'), 22);
  assert.equal(startingOutfit(28), 28);
  assert.equal(nearestOutfit(cards, nordic[4], 'ArrowDown'), 18);
  assert.equal(nearestOutfit(cards, 18, 'ArrowLeft'), 17);
  assert.equal(nearestOutfit(cards, 16, 'ArrowDown'), christmas[2]);
  assert.equal(startingOutfit(18), 18);
});
