import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { STANCE } from '@calindra-strike/shared';
import * as THREE from 'three';
import { Avatar, type AvatarPose } from '../src/game/render/avatar.ts';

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

const still: AvatarPose = {
  speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false,
};

/** Lets the body settle: the fall blends over under half a second, so a few seconds of frames reach the end pose. */
function settle(avatar: Avatar, pose: AvatarPose): void {
  for (let i = 0; i < 60; i++) avatar.update(0.1, pose);
}

/** The box of the meshes the figure shows: hidden parts (the canopy when not dropping) and the name tag do not count. */
function shownBox(avatar: Avatar): THREE.Box3 {
  avatar.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  avatar.root.traverseVisible((o) => {
    if ((o as THREE.Mesh).isMesh) box.expandByObject(o);
  });
  return box;
}

test('a fallen figure lies on the floor, a standing one stands', (t) => {
  stubCanvas(t);
  const avatar = new Avatar('check', '#3d7a6b');
  settle(avatar, still);
  const standing = shownBox(avatar);
  assert.ok(standing.max.y - standing.min.y > 60, 'a standing soldier is taller than 60 units');

  settle(avatar, { ...still, fallen: true });
  const lying = shownBox(avatar);
  assert.ok(lying.max.y < 30, `a fallen body stays low, its top is at ${lying.max.y}`);
  assert.ok(lying.min.y > -2, `a fallen body does not sink through the floor, its bottom is at ${lying.min.y}`);
  avatar.dispose();
});

test('the eyes shut when the body goes down and open again when it stands', (t) => {
  stubCanvas(t);
  const avatar = new Avatar('check', '#3d7a6b');
  const eyes = () => avatar.root.getObjectByName('avatar-eyes-closed');
  settle(avatar, still);
  assert.equal(eyes()?.visible, false, 'a standing soldier looks out through the visor');
  settle(avatar, { ...still, fallen: true });
  assert.equal(eyes()?.visible, true, 'a fallen figure has its eyes shut');
  settle(avatar, still);
  assert.equal(eyes()?.visible, false, 'up again, the eyes open');
  avatar.dispose();
});
