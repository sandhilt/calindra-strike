import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OUTFITS } from '@calindra-strike/shared';
import { Avatar, playerLook } from '../src/game/render/avatar.ts';
import { outfitKitFor, outfitParts } from '../src/game/render/outfit-kits.ts';

const TEAM = '#2f7fd1';
/** The tuning value of the darkened trousers in a team mode (a share of the team colour). */
const TROUSER_SHADE = 0.45;
/** The lime strips of the soldier are emissive; in a team mode they take the team colour. */
const LIME_STRIPS = 2;

/** The avatar's sprite tag draws a canvas label; a stub document is enough for it. */
function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = {
    translate: noop, createRadialGradient: () => ({ addColorStop: noop }),
    rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, closePath: noop, fill: noop, arc: noop,
    roundRect: noop, fillText: noop, fillRect: noop, measureText: () => ({ width: 20 }),
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
}

/** The meshes under `root` drawn with this geometry. */
function meshesWith(root: THREE.Object3D, geometry: THREE.BufferGeometry): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry === geometry) found.push(o);
  });
  return found;
}

/** The meshes that are direct children of the joint called `name`. */
function meshesUnder(root: THREE.Object3D, name: string): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.parent?.name === name) found.push(o);
  });
  return found;
}

function material(mesh: THREE.Mesh): THREE.MeshStandardMaterial {
  return mesh.material as THREE.MeshStandardMaterial;
}

test('every team-mode figure is marked as one, free-for-all ones are not', () => {
  OUTFITS.forEach((_, id) => {
    assert.equal(playerLook(id, false, true).team, true, 'outfit ' + id + ' in a team mode');
    assert.equal(playerLook(id, false, false).team, undefined, 'outfit ' + id + ' free-for-all');
  });
  assert.equal(playerLook(0, true, true).team, true, 'the Christmas kit in a team mode');
});

test('in a team mode the trousers are a darker shade of the team colour and the lime strips take the team colour', (t) => {
  stubCanvas(t);
  const team = new THREE.Color(TEAM);
  const shade = team.clone().multiplyScalar(TROUSER_SHADE);
  OUTFITS.forEach((_, id) => {
    const avatar = new Avatar('P', TEAM, playerLook(id, false, true));
    const [trousers] = meshesUnder(avatar.root, 'avatar-leg-l');
    assert.ok(material(trousers).color.equals(shade), 'outfit ' + id + ' trousers are a darker team shade');
    const strips = meshesUnder(avatar.root, 'avatar-upper').concat(meshesUnder(avatar.root, 'avatar-head'))
      .filter((m) => material(m).emissive.equals(team) && material(m).color.equals(team));
    assert.equal(strips.length, LIME_STRIPS, 'outfit ' + id + ' lime strips in the team colour');
  });
});

test('in a team mode no outfit draws its kit feet, the plain boots stay, corpse included', (t) => {
  stubCanvas(t);
  let withFeet = 0;
  OUTFITS.forEach((_, id) => {
    const kit = outfitKitFor(id);
    if (!kit) return;
    const feet = outfitParts(kit, false).feet;
    if (!feet) return;
    withFeet++;
    const avatar = new Avatar('P', TEAM, playerLook(id, false, true));
    assert.equal(meshesWith(avatar.root, feet).length, 0, kit.key + ' draws no kit feet in a team mode');
    assert.equal(meshesWith(avatar.corpse().obj, feet).length, 0, kit.key + ' corpse draws no kit feet');
  });
  assert.ok(withFeet > 0, 'some outfit has feet to check');
});

test('free-for-all keeps the outfit feet and the lime strips', (t) => {
  stubCanvas(t);
  const frog = OUTFITS.findIndex(({ key }) => key === 'frog');
  const kit = outfitKitFor(frog);
  assert.ok(kit);
  const feet = outfitParts(kit, false).feet;
  assert.ok(feet);
  const avatar = new Avatar('Ana', '#ff0000', playerLook(frog, false, false));
  assert.equal(meshesWith(avatar.root, feet).length, 2, 'the frog keeps its feet');
  const strips = meshesUnder(avatar.root, 'avatar-upper').concat(meshesUnder(avatar.root, 'avatar-head'))
    .filter((m) => material(m).color.equals(new THREE.Color('#a5fa00')));
  assert.equal(strips.length, LIME_STRIPS, 'the lime strips stay lime');
});
