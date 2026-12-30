import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeHarms, HARM_CAUSE, type HarmIcon, type HarmShown } from '../src/game/base/escape-texts.ts';
import { harmIconSvg } from '../src/ui/harm-icons.ts';

const ICONS = [...new Set(Object.values(HARM_CAUSE).map((c) => c.icon))];

test('every cause of harm has an icon of its own, drawn in SVG', () => {
  const drawings = new Set(ICONS.map((icon: HarmIcon) => harmIconSvg(icon)));
  assert.equal(drawings.size, ICONS.length, 'two icons draw the same');
  for (const drawing of drawings) assert.match(drawing, /^<svg viewBox="0 0 24 24"[^>]*>.+<\/svg>$/);
});

test('several kinds of harm show together, and each leaves when its time is up', () => {
  const shown = new Map<HarmIcon, HarmShown>([
    ['fire', { icon: 'fire', word: 'fogo', until: 2000 }],
    ['cold', { icon: 'cold', word: 'frio', until: 1000 }],
    ['shock', { icon: 'shock', word: 'choque', until: 3000 }],
  ]);
  assert.deepEqual(activeHarms(shown, 500).map((h) => h.word), ['fogo', 'frio', 'choque']);
  assert.deepEqual(activeHarms(shown, 1500).map((h) => h.word), ['fogo', 'choque']);
  assert.deepEqual(activeHarms(shown, 3000).map((h) => h.word), []);
});
