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

test('a lean bound only to a side button names that side and keeps the other side\'s keys', () => {
  const text = tipText(setBinding({}, 'leanLeft', 'Mouse4'), 'Inclinar');
  assert.match(text, /^Inclinar para a esquerda está só em botão do mouse/);
  assert.match(text, /Troque o atalho na aba controles do menu Esc por uma tecla\./);
  assert.match(text, /Para a direita, use → \/ H\.$/);
  assert.ok(!text.includes('Mouse 4'));
  const both = tipText(setBinding(setBinding({}, 'leanLeft', 'Mouse4'), 'leanRight', 'Mouse5'), 'Inclinar');
  assert.match(both, /^Inclinar para a esquerda e a direita/);
  assert.ok(!both.includes('Para a'));
});

test('a partial wheel rebind names only the wheel that still switches weapons', () => {
  const text = tipText(setBinding({}, 'previousWeapon', 'KeyU'), 'Trocar de arma');
  assert.match(text, /\(Roda ↓\)/);
  assert.ok(!text.includes('U e'));
});

test('the aim tip lists the radio keys that cannot be bound and the sensitivity tip names its tab', () => {
  assert.match(tipText({}, 'Mirar'), /Z, X, V, B, N são do rádio/);
  assert.match(tipText({}, 'Sensibilidade'), /aba jogo/);
});
