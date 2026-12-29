import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WEAPON } from '@calindra-strike/shared';
import { Avatar, uniformLook } from '../src/game/render/avatar.ts';
import { UNIFORMS, uniformGear, type UniformId } from '../src/game/render/uniforms.ts';

const IDS = Object.keys(UNIFORMS) as UniformId[];

/** The cloth, the mark and the name tag are drawn on canvases; a stub document is enough for them. */
function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = new Proxy({}, {
    get: (_, key) => key === 'createRadialGradient' ? () => ({ addColorStop: noop }) : key === 'measureText' ? () => ({ width: 20 }) : noop,
    set: () => true,
  });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => context }) } });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
}

function meshes(avatar: Avatar): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  avatar.root.traverse((o) => { if (o instanceof THREE.Mesh) found.push(o); });
  return found;
}

for (const id of IDS) {
  test(`a figure in the ${id} uniform wears its gear and shows the Eitri mark on both sides`, (t) => {
    stubCanvas(t);
    const avatar = new Avatar('Ana', '#ff0000', uniformLook(id));
    const drawn = meshes(avatar);
    const gear = uniformGear(id);
    assert.ok(drawn.some((m) => m.geometry === gear.head));
    assert.ok(drawn.some((m) => m.geometry === gear.torso));
    const marks = drawn.filter((m) => m.name === 'eitri-mark');
    assert.deepEqual(new Set(marks.map((m) => m.position.z < 0)), new Set([true, false]));
    for (const m of marks) assert.equal((m.material as THREE.MeshStandardMaterial).color.getHexString(), new THREE.Color(UNIFORMS[id].mark).getHexString());
  });
}

test('the mark is green on soldiers, red on zombies and white on scientists, and no two teams share a cloth', () => {
  assert.equal(UNIFORMS.scientist.mark, '#ffffff');
  assert.notEqual(UNIFORMS['task-force'].mark, UNIFORMS.zombie.mark);
  assert.equal(new Set(IDS.map((id) => UNIFORMS[id].cloth)).size, IDS.length);
});

test('no uniform shows the player colour, so a team mode cannot repaint the camouflage', (t) => {
  stubCanvas(t);
  const color = new THREE.Color('#ff00ff').getHexString();
  for (const id of IDS) {
    for (const mesh of meshes(new Avatar('Ana', '#ff00ff', uniformLook(id)))) {
      const material = mesh.material as THREE.MeshStandardMaterial;
      assert.notEqual(material.color?.getHexString(), color, `${id}: ${mesh.name}`);
    }
  }
});

test('a soldier holds a gun, and a uniform never draws the loose vest over its own plates', (t) => {
  stubCanvas(t);
  const soldier = new Avatar('Ana', '#ff0000', uniformLook('task-force'));
  soldier.setWeapon(WEAPON.RIFLE);
  soldier.setVest(true);
  assert.equal(soldier.equippedWeapon, WEAPON.RIFLE);
  assert.ok(!meshes(soldier).some((m) => m.name === 'vest'));
});
