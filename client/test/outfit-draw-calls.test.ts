import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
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

const meshes = (avatar: Avatar): number => avatar.root.getObjectsByProperty('isMesh', true).length;

/** A player's outfit costs the frame at most two more draw calls than the plain soldier, in either kind of match. */
const EXTRA_MESHES_LIMIT = 2;

test('every outfit adds at most two meshes to the plain soldier, in free-for-all and in a team mode', (t) => {
  stubCanvas(t);
  const soldier = meshes(new Avatar('P', '#2f7fd1'));
  for (const [id, o] of OUTFITS.entries()) {
    for (const teams of [false, true]) {
      const extra = meshes(new Avatar('P', '#2f7fd1', playerLook(id, false, teams))) - soldier;
      assert.ok(extra <= EXTRA_MESHES_LIMIT, `${o.key} (teams ${teams}) adds ${extra} meshes`);
    }
  }
});
