import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { OUTFITS, type OutfitId } from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { Avatar, playerLook, VIP_LOOK } from '../src/game/render/avatar.ts';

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

/** Every figure the game draws: the plain soldier and each outfit, unarmed so the body is what is checked. */
const figures = (): OutfitId[] => OUTFITS.map((_, id) => id);

test('no two parts of a figure share a plane where they overlap, for the soldier and every outfit', (t) => {
  stubCanvas(t);
  const vip = new Avatar('client', '#3d7a6b', { ...VIP_LOOK, armed: false });
  vip.setVest(true);
  vip.root.updateMatrixWorld(true);
  assert.deepEqual(coplanarFaces(vip.root).map(hit => hit.at), []);
  vip.dispose();
  for (const id of figures()) {
    const avatar = new Avatar('check', '#3d7a6b', { ...playerLook(id, false), armed: false });
    avatar.root.updateMatrixWorld(true);
    assert.deepEqual(coplanarFaces(avatar.root), [], `${OUTFITS[id].key} has coplanar faces`);
    avatar.dispose();
  }
});
