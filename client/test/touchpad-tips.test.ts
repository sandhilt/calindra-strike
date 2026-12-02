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
