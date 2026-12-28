import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const screen = readFileSync(new URL('../src/ui/outfit-screen.ts', import.meta.url), 'utf8');
const preview = readFileSync(new URL('../src/ui/outfit-preview.ts', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

test('the screen is titled and labelled in Portuguese with a radio group of cards', () => {
  assert.match(screen, /text: 'Escolha seu traje'/);
  assert.match(screen, /role: 'radio'/);
  assert.match(screen, /text: 'entrar'/);
  assert.match(screen, /text: 'voltar'/);
});

test('the outfits stand on three shelves with their headings', () => {
  assert.match(screen, /SHELVES\.map/);
  assert.match(screen, /role: 'radiogroup'/);
  assert.match(screen, /role: 'group'/);
});

test('the Christmas line is shown on the festive map and says the choice counts elsewhere', () => {
  assert.match(screen, /No Shopping de Natal o traje é sorteado\. Sua escolha vale nos outros mapas\./);
  assert.match(screen, /isFestiveMap\(mapName, getMaps\(\)\)/);
});

test('the arrow keys follow the cards on screen', () => {
  assert.match(screen, /nearestOutfit\(points\(\), selected, e\.key\)/);
});

test('the preview is disposed with the screen and stops when the tab is hidden', () => {
  assert.match(screen, /preview\?\.dispose\(\)/);
  assert.match(preview, /visibilitychange/);
  assert.match(preview, /forceContextLoss\(\)/);
});


test('"jogar agora" opens the outfit screen, while watching connects directly', () => {
  assert.match(main, /spectate \? play\(s, true\) : chooseOutfit\(s\)/);
  assert.match(main, /onEnter: \(\) => void play\(s, false\)/);
});

test('the outfit screen fits without scrolling', () => {
  assert.match(css, /\.outfit-screen\s*\{\s*overflow: hidden;/);
});

test('each card carries its picture, and the compact layout is used without WebGL', () => {
  assert.match(screen, /class: 'outfit-thumb'/);
  assert.match(screen, /pictures \? 'outfit-grid' : 'outfit-grid no-pictures'/);
  assert.match(preview, /const pictures: string\[\] = \[\]/);
  assert.match(css, /\.outfit-grid\.no-pictures \.outfit-card\s*\{/);
});

test('the pictures are dropped when the screen closes', () => {
  assert.match(screen, /thumb\.removeAttribute\('src'\)/);
});

test('the cover is dimmed on this screen', () => {
  assert.match(css, /\.outfit-screen \.lobby-cover\s*\{\s*opacity: 0\.1;/);
});

test('the cards are locked once the player presses entrar, so the server gets the chosen outfit', () => {
  assert.match(screen, /for \(const c of cards\) c\.disabled = true;/);
  assert.match(screen, /if \(entering\) return;\n    if \(outfit !== selected\)/);
});
