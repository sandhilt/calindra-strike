import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OUTFITS, STANCE } from '@calindra-strike/shared';
import { Avatar, playerLook } from '../src/game/render/avatar.ts';
import { outfitGeometry, outfitKitFor, outfitParts } from '../src/game/render/outfit-kits.ts';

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

/** The meshes under `root` drawn with this geometry. */
function meshesWith(root: THREE.Object3D, geometry: THREE.BufferGeometry): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry === geometry) found.push(o);
  });
  return found;
}

const HONEY_BEAR = OUTFITS.findIndex(({ key }) => key === 'honey-bear');

test('in a team mode every outfit wears the plain soldier colours, with only its id added', () => {
  OUTFITS.forEach((_, id) => {
    if (!outfitKitFor(id)) return;
    const { outfit, ...rest } = playerLook(id, false, true);
    assert.equal(outfit, id);
    assert.deepEqual(rest, playerLook(0, false, true), `outfit ${id} keeps the soldier colours in a team mode`);
  });
});

test('in a team mode the head box of every outfit takes the team colour', (t) => {
  stubCanvas(t);
  const team = new THREE.Color('#2f7fd1');
  OUTFITS.forEach((_, id) => {
    const kit = outfitKitFor(id);
    if (!kit) return;
    const avatar = new Avatar('P', '#2f7fd1', playerLook(id, false, true));
    const [helmet] = meshesWith(avatar.root, outfitParts(kit, false).helmet);
    assert.ok(helmet, `${kit.key} draws its helmet`);
    assert.ok((helmet.material as THREE.MeshStandardMaterial).color.equals(team), `${kit.key} head box takes the team colour`);
  });
});

test('in free-for-all an outfit keeps its own helmet and shirt colours', (t) => {
  stubCanvas(t);
  const frog = outfitKitFor(FROG);
  assert.ok(frog);
  const avatar = new Avatar('Ana', '#ff0000', playerLook(FROG, false, false));
  const [helmet] = meshesWith(avatar.root, outfitParts(frog, false).helmet);
  assert.ok((helmet.material as THREE.MeshStandardMaterial).color.equals(new THREE.Color(frog.helmet)));
  assert.equal(playerLook(HONEY_BEAR, false, false).shirt, outfitKitFor(HONEY_BEAR)?.shirt?.color);
});

test('the terminal cursor blinks in team colours and free-for-all', (t) => {
  stubCanvas(t);
  const id = OUTFITS.findIndex(o => o.key === 'open-terminal');
  const rest = { speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false } as const;
  for (const team of [true, false]) {
    const avatar = new Avatar('Ana', '#ff0000', playerLook(id, false, team));
    const cursor = avatar.root.getObjectByName('terminal-cursor');
    assert.ok(cursor?.visible);
    avatar.update(0.5, rest);
    assert.equal(cursor.visible, false);
    avatar.update(0.5, rest);
    assert.equal(cursor.visible, true);
  }
});
