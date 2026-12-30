import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { TICK_RATE } from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { DogView } from '../src/game/render/base-dog.ts';
import { QUALITY } from '../src/game/render/quality.ts';

function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = new Proxy({}, {
    get: (_, key) => (key === 'measureText' ? () => ({ width: 20 }) : noop),
    set: () => true,
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ width: 0, height: 0, getContext: () => context }) },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  });
}

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) found.push(obj);
  });
  return found;
}

test('DogView rests flush on the ground with its mouth branch and two leaves, and animates idle, run and bite poses', (t) => {
  stubCanvas(t);
  const view = new DogView({ x: 100, y: -860, z: 50, yaw: 0.4 }, QUALITY.high);
  t.after(() => view.dispose());

  const fl = view.group.getObjectByName('dog-leg-fl');
  const fr = view.group.getObjectByName('dog-leg-fr');
  const bl = view.group.getObjectByName('dog-leg-bl');
  const br = view.group.getObjectByName('dog-leg-br');
  const head = view.group.getObjectByName('dog-head');
  const tail = view.group.getObjectByName('dog-tail');
  const body = view.group.getObjectByName('dog-body');
  const leaves = view.group.getObjectByName('dog-branch-leaves');
  assert.ok(fl && fr && bl && br && head && tail && body && leaves instanceof THREE.Mesh);

  // At idle t = 0: paws rest flush at floor y = -860 and legs are vertical.
  view.update({ pose: 'idle', tick: 0 });
  view.group.updateMatrixWorld(true);
  const restBox = new THREE.Box3().setFromObject(view.group);
  assert.ok(Math.abs(restBox.min.y - (-860)) < 0.05, `paws rest flush on floor y=-860 (min.y=${restBox.min.y.toFixed(3)})`);
  assert.equal(fl.rotation.x, 0);
  assert.equal(fr.rotation.x, 0);

  // Idle wags the tail as time advances.
  view.update({ pose: 'idle', tick: Math.round(TICK_RATE * 0.15) });
  assert.ok(Math.abs(tail.rotation.y) > 0.1, 'idle wags the tail');

  // Run drives diagonal legs in opposite phase and adds stride bounce.
  view.update({ pose: 'run', position: { x: 140, y: -860, z: 80 }, yaw: 1.2, tick: Math.round(TICK_RATE * 0.1) });
  assert.equal(view.group.position.x, 140);
  assert.equal(view.group.rotation.y, 1.2);
  assert.ok(Math.abs(fl.rotation.x) > 0.3, 'front-left leg swings in run pose');
  assert.ok(Math.abs(fl.rotation.x + fr.rotation.x) < 1e-5, 'front legs swing in opposite phase');
  assert.ok(Math.abs(fl.rotation.x - br.rotation.x) < 1e-5, 'diagonal legs swing in phase');
  assert.ok(body.position.y > 0.5, 'run pose adds stride bounce');

  // Bite braces the legs forward and drives rapid head snapping.
  const biteHeads: number[] = [];
  for (let tick = 0; tick < TICK_RATE; tick += 4) {
    view.update({ pose: 'bite', tick });
    biteHeads.push(head.rotation.x);
  }
  assert.ok(fl.rotation.x < -0.2 && bl.rotation.x > 0.15, 'bite braces front and hind legs');
  assert.ok(Math.max(...biteHeads) - Math.min(...biteHeads) > 0.45, 'bite drives snapping head pitch motion');

  // Hidden state hides the whole dog.
  view.update({ pose: 'idle', visible: false });
  assert.equal(view.group.visible, false);
});

test('DogView respects shadow quality gating, mesh sharing, zero lights, coplanar and disposal budgets', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const view = new DogView({ x: 0, y: 0, z: 0 }, QUALITY.high);
  parent.add(view.group);

  let lights = 0;
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'dog adds zero lights');

  const meshes = meshesOf(view.group);
  const uniqueGeos = new Set(meshes.map((m) => m.geometry));
  assert.ok(meshes.length <= 12, `dog uses <= 12 draw calls (got ${meshes.length})`);
  assert.ok(uniqueGeos.size < meshes.length, `left and right legs share geometry (${uniqueGeos.size} unique for ${meshes.length} meshes)`);
  assert.equal(meshes.every((m) => m.castShadow), true, 'high tier casts shadows');

  view.setQuality(QUALITY.performance);
  assert.equal(meshes.every((m) => !m.castShadow), true, 'performance tier disables shadows');

  // Check coplanar faces across all three poses.
  for (const pose of ['idle', 'run', 'bite'] as const) {
    view.update({ pose, tick: 12 });
    const hits = coplanarFaces(view.group)
      .filter((hit) => !hit.pulled)
      .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
    assert.deepEqual(hits, [], `${pose} pose has no coplanar visible faces`);
  }

  // Dispose frees every geometry, material and texture once and is idempotent.
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  for (const mesh of meshes) {
    geos.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) {
      mats.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) texs.add(value);
      }
    }
  }
  const counts = new Map<{ dispose(): void }, number>();
  for (const r of [...geos, ...mats, ...texs]) {
    counts.set(r, 0);
    r.addEventListener('dispose', () => counts.set(r, (counts.get(r) ?? 0) + 1));
  }
  view.dispose();
  assert.equal(view.group.parent, null);
  for (const r of [...geos, ...mats, ...texs]) assert.equal(counts.get(r), 1);
  view.dispose();
  for (const r of [...geos, ...mats, ...texs]) assert.equal(counts.get(r), 1);
});

test('DogView works without a DOM document and disposes cleanly', () => {
  assert.equal(typeof document, 'undefined');
  const view = new DogView({ x: 0, y: 0, z: 0 }, QUALITY.performance);
  view.update({ pose: 'run' }, 0.1);
  assert.ok(meshesOf(view.group).length > 0);
  view.dispose();
});
