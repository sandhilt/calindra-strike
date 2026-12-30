import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WEAPON } from '@calindra-strike/shared';
import { Avatar, uniformLook } from '../src/game/render/avatar.ts';
import { CAMOS, camoFor, UNIFORMS, uniformFor, uniformGear, type UniformId } from '../src/game/render/uniforms.ts';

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

/** The woodland olive of the gear, before a camouflage repaints it. */
const WOODLAND_OLIVE = 0x55603a;

test('the soldiers of a match spread over the five camouflages, and a player keeps the same one', () => {
  const worn = new Set(Array.from({ length: 200 }, (_, i) => camoFor(i + 1)));
  assert.equal(worn.size, CAMOS.length);
  assert.equal(camoFor(42), camoFor(42));
});

test('a uniform other than the task force ignores the camouflage', () => {
  assert.equal(uniformFor('zombie', 'blue'), UNIFORMS.zombie);
  assert.equal(uniformFor('task-force'), UNIFORMS['task-force']);
});

for (const camo of CAMOS.filter((c) => c !== 'woodland')) {
  test(`a soldier in the ${camo} camouflage wears it on cloth and trousers, its gear loses the woodland olive, and the mark stays`, (t) => {
    stubCanvas(t);
    const worn = uniformFor('task-force', camo);
    assert.equal(worn.cloth, camo);
    assert.equal(worn.trousers, camo);
    assert.ok(!worn.torso.some((b) => b.color === WOODLAND_OLIVE));
    const marks = meshes(new Avatar('Ana', '#ff0000', uniformLook('task-force', camo))).filter((m) => m.name === 'eitri-mark');
    assert.ok(marks.length > 0);
    for (const m of marks) assert.equal((m.material as THREE.MeshStandardMaterial).color.getHexString(), new THREE.Color(UNIFORMS['task-force'].mark).getHexString());
  });
}
