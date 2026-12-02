import assert from 'node:assert/strict';
import test from 'node:test';
import { touchpadTips } from '../src/ui/controls-list.ts';
import { setBinding, type Bindings } from '../src/game/bindings.ts';

const allText = (bindings: Bindings) => touchpadTips(bindings).map((tip) => `${tip.title} ${tip.text}`).join('\n');
const tipText = (bindings: Bindings, title: string) => touchpadTips(bindings).find((tip) => tip.title === title)?.text ?? '';

test('default bindings name the mouse buttons a touchpad sends', () => {
  assert.match(tipText({}, 'Tocar'), /Mouse 1/);
  assert.match(tipText({}, 'Mirar'), /Mouse 2/);
});

test('tips follow rebound fire and aim', () => {
  const rebound = setBinding(setBinding({}, 'fire', 'KeyJ'), 'aim', 'KeyG');
  assert.match(tipText(rebound, 'Tocar'), /^Atirar está em J,/);
  assert.match(tipText(rebound, 'Mirar'), /^Mirar está em G,/);
  assert.ok(!allText(rebound).includes('botão direito'));
  assert.ok(!allText(rebound).includes('Mouse 1'));
});

test('lean tips use the keyboard keys of the bindings, not the side buttons', () => {
  assert.match(tipText({}, 'Inclinar'), /Use ← \/ F e → \/ H\./);
  assert.ok(!tipText({}, 'Inclinar').includes('Mouse 4'));
  const rebound = setBinding(setBinding({}, 'leanLeft', 'KeyU'), 'leanRight', 'KeyO');
  assert.match(tipText(rebound, 'Inclinar'), /Use U e O\./);
});

test('weapon tips name the scroll bindings and no tip is empty', () => {
  assert.match(tipText({}, 'Trocar de arma'), /\(Roda ↑ e Roda ↓\)/);
  for (const tip of touchpadTips({})) {
    assert.ok(tip.title.trim().length > 0, tip.title);
    assert.ok(tip.text.trim().length > 0, tip.title);
  }
});

test('scroll advice only shows while the wheel is bound, and the key list follows the bindings', () => {
  const keys = setBinding(setBinding({}, 'previousWeapon', 'KeyU'), 'nextWeapon', 'KeyO');
  const text = tipText(keys, 'Trocar de arma');
  assert.match(text, /^Rolar com dois dedos não troca de arma\./);
  assert.ok(!text.includes('(U e O)'));
  const remapped = setBinding({}, 'primary', 'KeyK');
  assert.match(tipText(remapped, 'Trocar de arma'), /ou use K, 2, 3, Q\./);
});

test('aim tip says to hold the click and every gesture tip points at the controls tab', () => {
  assert.match(tipText({}, 'Mirar'), /segure para mirar/);
  for (const tip of touchpadTips({})) assert.ok(!tip.text.includes('nesta página'), tip.title);
});

test('a lean bound only to side buttons tells the player to pick a key', () => {
  const sideOnly = setBinding({}, 'leanLeft', 'Mouse4');
  assert.match(tipText(sideOnly, 'Inclinar'), /Troque os atalhos na aba controles do menu Esc por uma tecla\./);
  assert.ok(!tipText(sideOnly, 'Inclinar').includes('Mouse 4'));
});
