import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { OUTFITS } from '@calindra-strike/shared';
import { Avatar, playerLook } from '../src/game/render/avatar.ts';

/** The avatar's canvas name tag is drawn on a canvas that node does not have. */
function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = {
    createRadialGradient: () => ({ addColorStop: noop }), roundRect: noop, fillText: noop, fillRect: noop,
    fill: noop, beginPath: noop, measureText: () => ({ width: 20 }),
  };
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => context }) } });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
}

const drawn = (root: THREE.Object3D): number => {
  let n = 0;
  root.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) n++; });
  return n;
};
const vestOf = (avatar: Avatar) => avatar.root.getObjectByName('vest') as THREE.Mesh | undefined;

test('a figure wears the vest exactly while told to, for one draw call, in every outfit', (t) => {
  stubCanvas(t);
  for (const [id, outfit] of OUTFITS.entries()) {
    for (const teams of [false, true]) {
      const avatar = new Avatar('P', '#2f7fd1', playerLook(id, false, teams));
      const bare = drawn(avatar.root);
      assert.equal(vestOf(avatar), undefined, 'nothing is built before somebody wears one');
      avatar.setVest(true);
      assert.equal(vestOf(avatar)?.visible, true);
      assert.ok(drawn(avatar.root) <= bare + 1, `${outfit.key} (teams ${teams})`);
      avatar.setVest(false);
      assert.equal(vestOf(avatar)?.visible, false);
      assert.equal(drawn(avatar.root), bare, `${outfit.key} (teams ${teams}) is back to how it was`);
    }
  }
});

test('every figure shares the vest geometry, and a corpse keeps what its player wore', (t) => {
  stubCanvas(t);
  const a = new Avatar('A', '#2f7fd1');
  const b = new Avatar('B', '#d14b2f');
  a.setVest(true);
  b.setVest(true);
  assert.equal(vestOf(a)?.geometry, vestOf(b)?.geometry);
  const corpse = a.corpse();
  assert.equal(corpse.obj.getObjectByName('vest')?.visible, true);
  corpse.releaseWeapon();
});

test('the vest covers an outfit\'s chest decoration, which would poke through it', (t) => {
  stubCanvas(t);
  const bear = OUTFITS.findIndex((o) => o.key === 'honey-bear');
  const avatar = new Avatar('P', '#2f7fd1', playerLook(bear as never, false));
  const frontOfKit = () => {
    let front = 0;
    avatar.backMount.children.forEach((child) => {
      const mesh = child as THREE.Mesh;
      // The kit's meshes are the vertex-coloured and shirt meshes on the torso, not its plain boxes or the head.
      if (!mesh.isMesh || !mesh.visible || mesh.name === 'vest' || mesh.geometry instanceof THREE.BoxGeometry) return;
      mesh.geometry.computeBoundingBox();
      front = Math.min(front, mesh.geometry.boundingBox?.min.z ?? 0);
    });
    return front;
  };
  const bare = frontOfKit();
  avatar.setVest(true);
  assert.ok(bare < -11, 'the shirt and belly stand out from the chest');
  assert.ok(frontOfKit() > -9.6, 'and are under the vest');
});
