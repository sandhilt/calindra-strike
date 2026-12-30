import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { TICK_RATE } from '@calindra-strike/shared';
import { BASE_SCENERY } from '../../shared/src/maps/base/scenery.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { RADAR_DISH_RAD_PER_S, VehiclesView } from '../src/game/render/base-vehicles.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { markTexture } from '../src/game/render/uniforms.ts';

function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const gradient = { addColorStop: noop };
  const context = new Proxy({}, {
    get: (_, key) => {
      if (key === 'measureText') return () => ({ width: 20 });
      if (key === 'createRadialGradient') return () => gradient;
      return noop;
    },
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

test('VehiclesView renders tank, jeep and all four truck variants with white Eitri marks over every solid box', (t) => {
  stubCanvas(t);
  const view = new VehiclesView(BASE_SCENERY.vehicles, QUALITY.high);
  t.after(() => view.dispose());

  const marks = view.group.getObjectByName('vehicles-eitri-marks');
  assert.ok(marks instanceof THREE.InstancedMesh, 'Eitri marks are instanced in one draw call');
  assert.ok(marks.count >= BASE_SCENERY.vehicles.length * 2, `every vehicle carries multiple Eitri marks (got ${marks.count})`);
  assert.ok(marks.material instanceof THREE.MeshStandardMaterial);
  assert.equal(marks.material.color.getHex(), 0xffffff, 'Eitri mark is painted white');
  assert.equal(marks.material.map, markTexture(), 'uses shared Eitri mark texture');

  // Verify each individual vehicle sits grounded on y = 0 and matches its solid cover box footprint closely.
  for (const def of BASE_SCENERY.vehicles) {
    const single = new VehiclesView([def], QUALITY.high);
    single.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(single.group);
    const w = box.max.x - box.min.x;
    const d = box.max.z - box.min.z;
    assert.ok(Math.abs(box.min.y - def.y) < 1.5, `${def.id} sits grounded on y=${def.y} (min.y=${box.min.y.toFixed(2)})`);
    assert.ok(box.max.y >= def.footprint.height - 2, `${def.id} reaches cover box height (${box.max.y.toFixed(1)} vs ${def.footprint.height})`);
    // Tank barrel and truck mirrors extend slightly beyond the hull cover box, while the body covers the solid box.
    assert.ok(w >= def.footprint.width - 14, `${def.id} covers solid box width (${w.toFixed(1)} vs ${def.footprint.width})`);
    assert.ok(d >= def.footprint.depth - 14, `${def.id} covers solid box depth (${d.toFixed(1)} vs ${def.footprint.depth})`);
    single.dispose();
  }
});

test('radar truck dishes rotate on ambientMotion tiers when powered, pause in blackout and stay still on performance', (t) => {
  stubCanvas(t);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].ambientMotion), ['high', 'low']);

  const radars = BASE_SCENERY.vehicles.filter((v) => v.variant === 'radar');
  assert.equal(radars.length, 2);

  const high = new VehiclesView(radars, QUALITY.high);
  const perf = new VehiclesView(radars, QUALITY.performance);
  t.after(() => {
    high.dispose();
    perf.dispose();
  });

  const dishHigh = high.group.getObjectByName('vehicles-truck-radar-dish');
  const dishPerf = perf.group.getObjectByName('vehicles-truck-radar-dish');
  assert.ok(dishHigh instanceof THREE.InstancedMesh && dishPerf instanceof THREE.InstancedMesh);

  const readYaw = (mesh: THREE.InstancedMesh, i: number): number => {
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    mesh.getMatrixAt(i, m);
    m.decompose(pos, quat, scl);
    return new THREE.Euler().setFromQuaternion(quat, 'YXZ').y;
  };

  const initialYaw = readYaw(dishHigh, 0);
  high.update(TICK_RATE, true);
  const spunYaw = readYaw(dishHigh, 0);
  assert.ok(Math.abs(spunYaw - initialYaw) > RADAR_DISH_RAD_PER_S * 0.5, 'radar dish turns on high when powered');

  // Blackout freezes the radar dish in place.
  high.update(TICK_RATE * 3, false);
  assert.equal(readYaw(dishHigh, 0), spunYaw, 'radar dish stops turning during a blackout');

  // Performance tier does not rotate the dish.
  const perfStart = readYaw(dishPerf, 0);
  perf.update(TICK_RATE * 2, true);
  assert.equal(readYaw(dishPerf, 0), perfStart, 'performance tier leaves radar dish stationary');

  // Switching quality down to performance stops further motion.
  high.setQuality(QUALITY.performance);
  high.update(TICK_RATE * 5, true);
  assert.equal(readYaw(dishHigh, 0), spunYaw);
});

test('VehiclesView stays within draw-call, light, coplanar and disposal budgets', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const view = new VehiclesView(BASE_SCENERY.vehicles, QUALITY.high);
  parent.add(view.group);
  view.update(30, true);

  let lights = 0;
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'vehicles add no lights');

  const meshes = meshesOf(view.group);
  assert.ok(meshes.length <= 22, `all 14 vehicles stay within 22 draw calls (got ${meshes.length})`);

  // Check coplanar faces on one representative of every vehicle type & variant.
  const reps = BASE_SCENERY.vehicles.slice(0, 7);
  for (const def of reps) {
    const single = new VehiclesView([def], QUALITY.high);
    const hits = coplanarFaces(single.group)
      .filter((hit) => !hit.pulled)
      .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
    assert.deepEqual(hits, [], `${def.id} has no coplanar visible faces`);
    single.dispose();
  }

  // Verify dispose frees every owned resource once and preserves the shared markTexture.
  const sharedMark = markTexture();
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
  for (const g of geos) assert.equal(counts.get(g), 1);
  for (const m of mats) assert.equal(counts.get(m), 1);
  for (const tx of texs) assert.equal(counts.get(tx), tx === sharedMark ? 0 : 1);
  // Idempotent second dispose.
  view.dispose();
  for (const g of geos) assert.equal(counts.get(g), 1);
});

test('VehiclesView works without a DOM document and disposes cleanly', () => {
  assert.equal(typeof document, 'undefined');
  const view = new VehiclesView(BASE_SCENERY.vehicles, QUALITY.performance);
  view.update(60, true);
  const meshes = meshesOf(view.group);
  assert.ok(meshes.length > 0);
  view.dispose();
});
