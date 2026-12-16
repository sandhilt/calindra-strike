import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Scene } from 'three';
import { DeliveryTargetView } from '../src/game/render/delivery-target.ts';

test('the delivery beacon shows its target, hides without one, and leaves the scene on dispose', () => {
  const text: string[] = [];
  const document = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({
        getContext: () => ({
          strokeText() {},
          fillText(value: string) { text.push(value); },
          measureText: () => ({ width: 100 }),
        }),
      }),
    },
  });
  const view = new DeliveryTargetView();
  try {
    const scene = new Scene();
    scene.add(view.group);
    assert.equal(view.group.visible, false);
    view.update({ name: 'Lendárium', x: 20, y: 384, z: -100 });
    assert.equal(view.group.visible, true);
    assert.deepEqual(view.group.position.toArray(), [20, 385, -100]);
    assert.deepEqual(text, ['ENTREGUE AQUI', 'Lendárium']);
    view.update(null);
    assert.equal(view.group.visible, false);
    view.dispose();
    assert.equal(scene.children.length, 0);
  } finally {
    if (document) Object.defineProperty(globalThis, 'document', document);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
