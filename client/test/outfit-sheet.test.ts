import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OUTFITS, REALMS } from '@calindra-strike/shared';
import { DEFAULT_SHEET_REALMS, parseOutfitSheet, sheetFigures } from '../src/debug/outfit-sheet.ts';
import { opensScenario, viewerRequest } from '../src/debug/weapon-debug.ts';

const parse = (search: string) => parseOutfitSheet(new URLSearchParams(search));

test('every outfit stands on the page once for each side, in that side\'s colour, and no two figures share a place', () => {
  const figures = sheetFigures({ outfit: null, sides: { kind: 'teams', realms: [0, 8] } });
  assert.equal(figures.length, OUTFITS.length * 2);
  OUTFITS.forEach((_, outfit) => {
    const pair = figures.filter((f) => f.outfit === outfit);
    assert.deepEqual(pair.map((f) => f.color), [REALMS[0].color, REALMS[8].color]);
    assert.equal(pair[0].x, pair[1].x);
    assert.ok(pair[0].y > pair[1].y, 'the first side is above');
  });
  assert.equal(new Set(figures.map((f) => `${f.x},${f.y}`)).size, figures.length);
});

test('the page reads left to right for a camera that faces the figures, and starts at the top', () => {
  const [first, second] = sheetFigures({ outfit: null, sides: { kind: 'ffa' } });
  assert.ok(first.x > second.x);
  assert.equal(first.y, Math.max(...sheetFigures({ outfit: null, sides: { kind: 'ffa' } }).map((f) => f.y)));
});

test('free-for-all shows each outfit once, in its own colours, and one outfit alone stands in the middle', () => {
  const all = sheetFigures({ outfit: null, sides: { kind: 'ffa' } });
  assert.equal(all.length, OUTFITS.length);
  assert.ok(all.every((f) => !f.teams));
  assert.deepEqual(sheetFigures({ outfit: 2, sides: { kind: 'ffa' } }).map((f) => [f.outfit, f.x, f.y]), [[2, 0, 0]]);
});

test('the URL opens the outfits, falls back on values it does not know, and its vest does not open the explorer', () => {
  assert.equal(parse('viewer'), null);
  assert.deepEqual(parse('outfits=1'), { outfit: null, sides: { kind: 'teams', realms: DEFAULT_SHEET_REALMS }, vest: false });
  assert.deepEqual(parse('outfits=1&outfit=frog&realms=0,8&vest=1'), { outfit: 2, sides: { kind: 'teams', realms: [0, 8] }, vest: true });
  assert.deepEqual(parse('outfits=1&realms=ffa')?.sides, { kind: 'ffa' });
  for (const bad of ['9,0', '1', '-1,2', 'a,b', ',', '1.5,2']) assert.deepEqual(parse(`outfits=1&realms=${bad}`)?.sides, { kind: 'teams', realms: DEFAULT_SHEET_REALMS }, bad);
  assert.equal(parse('outfits=1&outfit=nope')?.outfit, null);
  assert.equal(opensScenario(viewerRequest('?viewer&outfits=1&vest=1')), false);
  assert.equal(opensScenario(viewerRequest('?viewer&vest=1')), true);
});
