import assert from 'node:assert/strict';
import test from 'node:test';
import { BTN } from '@calindra-strike/shared';
import { walkButtons } from '../src/debug/scenario-walk.ts';
import { Input } from '../src/game/input.ts';
import { holdLean } from '../src/game/lean-input.ts';

test('holding lean replaces only strafe and chooses a side only with one direction down', () => {
  const other = BTN.FWD | BTN.ATTACK | BTN.DUCK | BTN.JUMP | BTN.SPRINT | BTN.PRONE;
  assert.equal(holdLean(other | BTN.LEFT | BTN.RIGHT, false), other | BTN.LEFT | BTN.RIGHT);
  assert.equal(holdLean(other | BTN.LEFT, true), other | BTN.LEAN_LEFT);
  assert.equal(holdLean(other | BTN.RIGHT, true), other | BTN.LEAN_RIGHT);
  assert.equal(holdLean(other | BTN.LEFT | BTN.RIGHT, true), other);
  assert.equal(holdLean(other, true), other);
});

test('explorer walking converts the remapped strafe keys while lean is held', () => {
  const bindings = { lean: ['Mouse5'], left: ['KeyJ'], right: ['KeyL'] };
  assert.equal(walkButtons(new Set(['Mouse5', 'KeyJ']), bindings), BTN.LEAN_LEFT);
  assert.equal(walkButtons(new Set(['Mouse5', 'KeyL']), bindings), BTN.LEAN_RIGHT);
  assert.equal(walkButtons(new Set(['Mouse5', 'KeyJ', 'KeyL']), bindings), 0);
  assert.equal(walkButtons(new Set(['KeyL']), bindings), BTN.RIGHT);
});

test('match input converts strafe while lean is held and restores it on release', (t) => {
  const doc = new EventTarget();
  class FakeElement extends EventTarget {}
  for (const [key, value] of Object.entries({ document: doc, window: new EventTarget(), HTMLElement: FakeElement })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }

  const input = new Input(new FakeElement() as unknown as HTMLElement, { left: ['KeyJ'], right: ['KeyL'] });
  input.debug = true;
  try {
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyJ' }));
    assert.equal(input.buttons(), BTN.LEFT);
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyF' }));
    assert.equal(input.buttons(), BTN.LEAN_LEFT);
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyL' }));
    assert.equal(input.buttons(), 0);
    doc.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyJ' }));
    assert.equal(input.buttons(), BTN.LEAN_RIGHT);
    doc.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyF' }));
    assert.equal(input.buttons(), BTN.RIGHT);
    doc.dispatchEvent(Object.assign(new Event('mousedown'), { button: 3 }));
    assert.equal(input.buttons(), BTN.LEAN_RIGHT);
    doc.dispatchEvent(Object.assign(new Event('mouseup'), { button: 3 }));
    assert.equal(input.buttons(), BTN.RIGHT);

    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyF' }));
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyC' }));
    doc.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyC' }));
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyC' }));
    doc.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyC' }));
    assert.equal(input.buttons(), BTN.LEAN_RIGHT | BTN.PRONE);
    doc.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ShiftLeft' }));
    assert.equal(input.buttons(), BTN.LEAN_RIGHT | BTN.SPRINT);
  } finally {
    input.dispose();
  }
});
