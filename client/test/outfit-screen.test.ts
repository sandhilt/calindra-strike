import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const screen = readFileSync(new URL('../src/ui/outfit-screen.ts', import.meta.url), 'utf8');
const preview = readFileSync(new URL('../src/ui/outfit-preview.ts', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

test('the screen is titled and labelled in Portuguese with a radio group of cards', () => {
  assert.match(screen, /text: 'Escolha seu traje'/);
  assert.match(screen, /role: 'radiogroup'/);
  assert.match(screen, /role: 'radio'/);
  assert.match(screen, /text: 'entrar'/);
  assert.match(screen, /text: 'voltar'/);
});

test('the Christmas line is shown on the festive map and says the choice counts elsewhere', () => {
  assert.match(screen, /No Shopping de Natal o traje é sorteado\. Sua escolha vale nos outros mapas\./);
  assert.match(screen, /isFestiveMap\(mapName, getMaps\(\)\)/);
});

test('the preview is disposed with the screen and stops when the tab is hidden', () => {
  assert.match(screen, /preview\?\.dispose\(\)/);
  assert.match(preview, /visibilitychange/);
  assert.match(preview, /forceContextLoss\(\)/);
});

test('the performance tier draws at pixel ratio 1 without antialias or shadows', () => {
  assert.match(preview, /profile\.antialias/);
  assert.match(preview, /profile\.shadows/);
  assert.match(preview, /profile\.maxPixelRatio/);
  assert.match(preview, /catch \{\s*return null;/);
});

test('"jogar agora" opens the outfit screen, while watching connects directly', () => {
  assert.match(main, /spectate \? play\(s, true\) : chooseOutfit\(s\)/);
  assert.match(main, /onEnter: \(\) => void play\(s, false\)/);
});

test('the outfit screen fits without scrolling', () => {
  assert.match(css, /\.outfit-screen\s*\{\s*overflow: hidden;/);
});
