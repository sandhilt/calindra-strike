import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OUTFITS } from '@calindra-strike/shared';
import { Avatar, playerLook } from '../src/game/render/avatar.ts';
import { outfitGeometry, outfitKitFor } from '../src/game/render/outfit-kits.ts';

const FROG = OUTFITS.findIndex(({ key }) => key === 'frog');

/** The avatar's sprite tag draws a canvas label; a stub document is enough for it. */
function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = {
    translate: noop, createRadialGradient: () => ({ addColorStop: noop }),
    rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, fill: noop, arc: noop,
    roundRect: noop, fillText: noop, fillRect: noop, measureText: () => ({ width: 20 }),
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
}

/** The names of the parents of every mesh drawn with this geometry under `root`. */
function parentsOf(root: THREE.Object3D, geometry: THREE.BufferGeometry): string[] {
  const names: string[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry === geometry) names.push(o.parent?.name ?? '');
  });
  return names.sort();
}

test('a player with an outfit wears its head, torso and feet kit on the figure', (t) => {
  stubCanvas(t);
  const kit = outfitKitFor(FROG);
  assert.ok(kit);
  const geometry = outfitGeometry(kit);
  assert.ok(geometry.feet, 'the frog has feet');
  const avatar = new Avatar('Ana', '#ff0000', playerLook(FROG, false));
  assert.deepEqual(parentsOf(avatar.root, geometry.head), ['avatar-head']);
  assert.deepEqual(parentsOf(avatar.root, geometry.torso), ['avatar-upper']);
  assert.deepEqual(parentsOf(avatar.root, geometry.feet), ['avatar-leg-l', 'avatar-leg-r']);
});

test('the corpse of a player with an outfit keeps the outfit on its joints', (t) => {
  stubCanvas(t);
  const kit = outfitKitFor(FROG);
  assert.ok(kit);
  const geometry = outfitGeometry(kit);
  const corpse = new Avatar('Ana', '#ff0000', playerLook(FROG, false)).corpse();
  assert.deepEqual(parentsOf(corpse.obj, geometry.head), ['avatar-head']);
  assert.deepEqual(parentsOf(corpse.obj, geometry.torso), ['avatar-upper']);
  assert.deepEqual(parentsOf(corpse.obj, geometry.feet!), ['avatar-leg-l', 'avatar-leg-r']);
});

test('a plain soldier wears no outfit meshes', (t) => {
  stubCanvas(t);
  const kit = outfitKitFor(FROG);
  assert.ok(kit);
  const geometry = outfitGeometry(kit);
  const avatar = new Avatar('Ana', '#ff0000', playerLook(0, false));
  assert.deepEqual(parentsOf(avatar.root, geometry.head), []);
});
