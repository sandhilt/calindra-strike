import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STANCE, WEAPON, WEAPONS } from '@calindra-strike/shared';
import * as THREE from 'three';
import { ViewModel } from '../src/game/render/viewmodel.ts';
import { Avatar } from '../src/game/render/avatar.ts';
import { buildSingleWeapon } from '../src/game/render/weapons3d.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';
import {
  SHIELD_FACE_UNITS, SHIELD_SPARK_HEIGHT_UNITS, SHIELD_VIEWER_SIDEARM, avatarHand, blockCue, shieldSpark,
} from '../src/game/shield-view.ts';

test('the holder hears its own block plain, and everyone else hears it at the holder', () => {
  assert.equal(blockCue(4, 4), 'own');
  assert.equal(blockCue(4, 9), 'seen');
  assert.equal(blockCue(9, 4), 'seen', 'the shooter hears the clang too');
});

test('sparks fly off the shield face toward the shooter, at chest height', () => {
  const spark = shieldSpark({ x: 0, y: 10, z: 0 }, { x: 30, z: 40 });
  assert.ok(spark);
  const [px, py, pz] = spark.point;
  const reach = Math.hypot(px - 0, pz - 0);
  assert.ok(Math.abs(reach - SHIELD_FACE_UNITS) < 1e-9, 'the spark starts on the shield face');
  assert.equal(py, 10 + SHIELD_SPARK_HEIGHT_UNITS);
  const [nx, ny, nz] = spark.normal;
  assert.equal(ny, 0);
  assert.ok(Math.abs(Math.hypot(nx, nz) - 1) < 1e-12, 'the normal is a unit vector');
  assert.ok(Math.abs(nx - 0.6) < 1e-12 && Math.abs(nz - 0.8) < 1e-12, 'it points at the shooter');
});

test('a shot from the holder\'s own spot has no direction, so it has no spark', () => {
  assert.equal(shieldSpark({ x: 5, y: 0, z: 5 }, { x: 5, z: 5 }), null);
});

test('a remote avatar holds the shield on its left arm and any other gun on the right', () => {
  assert.equal(avatarHand(WEAPON.SHIELD), 'left');
  for (const def of WEAPONS) {
    if (def.id !== WEAPON.SHIELD) assert.equal(avatarHand(def.id), 'right', def.tag);
  }
});

test('the viewer shows the shield with a pistol in the other hand', () => {
  assert.equal(renderSpec(SHIELD_VIEWER_SIDEARM).family, 'pistol');
});

test('the shield is one connected piece, so no part floats', () => {
  const { group } = buildSingleWeapon(WEAPON.SHIELD);
  const boxes: THREE.Box3[] = [];
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) boxes.push(new THREE.Box3().setFromObject(object).expandByScalar(1e-6));
  });
  assert.ok(boxes.length > 10);
  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const i = queue.pop() as number;
    boxes.forEach((other, j) => {
      if (!seen.has(j) && boxes[i].intersectsBox(other)) {
        seen.add(j);
        queue.push(j);
      }
    });
  }
  assert.equal(seen.size, boxes.length, 'every part touches the rest of the shield');
});

test('the gilded shield keeps gold and drops the lime and the poly finish', () => {
  const colors = new Set<string>();
  buildSingleWeapon(WEAPON.SHIELD, 0, 'carrapeta').group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.MeshStandardMaterial;
    colors.add(material.color.getHexString());
  });
  assert.ok(colors.has('d9a520'));
  for (const banned of ['242427', 'a5fa00', '7fbf12']) assert.ok(!colors.has(banned), banned);
});

test('the sidearm is drawn with the shield and released when the shield goes', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  view.setWeapon(WEAPON.SHIELD);
  const alone = meshCount(view.scene);
  view.setWeapon(WEAPON.SHIELD, 'standard', WEAPON.PISTOL);
  const withSidearm = meshCount(view.scene);
  assert.ok(withSidearm > alone, 'the pistol in the right hand is on show');
  view.setWeapon(WEAPON.PISTOL);
  const pistolAlone = meshCount(view.scene);
  view.setWeapon(WEAPON.SHIELD, 'standard', WEAPON.PISTOL);
  assert.equal(meshCount(view.scene), withSidearm, 'the same sidearm comes back without a leftover copy');
  view.setWeapon(WEAPON.PISTOL);
  assert.equal(meshCount(view.scene), pistolAlone, 'no sidearm stays behind when the shield leaves');
  view.dispose();
});

test('the shield stays up in the left hand while a one-handed gun is in hand, and leaves with the carrier', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  view.setWeapon(WEAPON.PISTOL);
  const pistolAlone = meshCount(view.scene);
  view.setWeapon(WEAPON.PISTOL, 'standard', WEAPON.PISTOL, true);
  assert.ok(meshCount(view.scene) > pistolAlone, 'the shield is on show beside the pistol');
  view.setWeapon(WEAPON.PISTOL, 'standard', WEAPON.PISTOL, true);
  const withShield = meshCount(view.scene);
  view.setWeapon(WEAPON.HAMMER, 'standard', WEAPON.PISTOL, true);
  view.setWeapon(WEAPON.PISTOL, 'standard', WEAPON.PISTOL, true);
  assert.equal(meshCount(view.scene), withShield, 'no leftover copy comes back');
  view.setWeapon(WEAPON.PISTOL, 'standard', WEAPON.PISTOL, false);
  assert.equal(meshCount(view.scene), pistolAlone, 'the shield goes when the carrier loses it');
  view.dispose();
});

test('two guns leave no hand for the shield', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  const corvos = WEAPONS.find((def) => def.tag === 'CORVOS')?.id;
  assert.ok(corvos !== undefined);
  view.setWeapon(corvos);
  const alone = meshCount(view.scene);
  view.setWeapon(corvos, 'standard', WEAPON.PISTOL, true);
  assert.equal(meshCount(view.scene), alone);
  view.dispose();
});

test('a remote carrier keeps the shield on its left arm with a gun in its right hand', (t) => {
  stubCanvas(t);
  const avatar = new Avatar('P', '#ff0000');
  avatar.setWeapon(WEAPON.PISTOL);
  const alone = meshCount(avatar.root);
  avatar.setWeapon(WEAPON.PISTOL, 'standard', true);
  assert.ok(meshCount(avatar.root) > alone, 'the shield is drawn');
  avatar.setWeapon(WEAPON.PISTOL, 'standard', false);
  assert.equal(meshCount(avatar.root), alone, 'and goes when the flag clears');
  avatar.setWeapon(WEAPON.SHIELD, 'standard', true);
  const shieldInHand = meshCount(avatar.root);
  avatar.setWeapon(WEAPON.SHIELD, 'standard', false);
  assert.equal(meshCount(avatar.root), shieldInHand, 'a shield in hand is not drawn twice');
  avatar.dispose();
});

test('the shield window is a clear pane with nothing opaque across it', () => {
  const { group } = buildSingleWeapon(WEAPON.SHIELD);
  const glass: THREE.Mesh[] = [];
  const solid: THREE.Box3[] = [];
  group.updateMatrixWorld(true);
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const material = object.material as THREE.MeshStandardMaterial;
    if (material.transparent) glass.push(object);
    else solid.push(new THREE.Box3().setFromObject(object));
  });
  assert.equal(glass.length, 1, 'one pane');
  const pane = glass[0].material as THREE.MeshStandardMaterial;
  assert.ok(pane.opacity < 0.5, 'clear enough to see through');
  assert.equal(pane.depthWrite, false, 'it never hides what is behind it');
  const centre = new THREE.Box3().setFromObject(glass[0]).getCenter(new THREE.Vector3());
  for (const box of solid) assert.ok(!box.containsPoint(centre), 'the window is cut out of the slab');
});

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

function meshCount(root: THREE.Object3D): number {
  let count = 0;
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) count += 1;
  });
  return count;
}

test('with a pistol equipped, the raised shield centres its window and drops the pistol', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  t.after(() => view.dispose());
  view.setWeapon(WEAPON.PISTOL, 'standard', -1, true);
  const pistol = view['model']?.group;
  const shield = view['sidearmGroup'];
  assert.ok(pistol && shield);
  const loweredPistolY = pistol.position.y;
  const pane = shield.children.find((child) => child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial && child.material.transparent && !child.material.depthWrite);
  assert.ok(pane);
  const pose = {
    dt: 1, speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, firing: false,
    onGround: true, lookDX: 0, lookDY: 0, reloadElapsed: -1, reloadShells: 0, deployFrac: -1, aim: 0, hidden: false,
  };
  view.update({ ...pose, shieldUp: true });
  const window = pane.getWorldPosition(new THREE.Vector3()).project(view.camera);
  assert.ok(Math.hypot(window.x, window.y) < 0.001);
  assert.ok(pistol.position.y < loweredPistolY);
  view.update({ ...pose, shieldUp: false });
  assert.equal(pistol.position.y, loweredPistolY);
});
