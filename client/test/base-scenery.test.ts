import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { TICK_RATE, mineLampCycle } from '@calindra-strike/shared';
import { BASE_SCENERY } from '../../shared/src/maps/base/scenery.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { computeLampColor, SceneryView, type LampRgb } from '../src/game/render/base-scenery.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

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

function pointsOf(root: THREE.Object3D): THREE.Points[] {
  const found: THREE.Points[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Points) found.push(obj);
  });
  return found;
}

test('lamps dim in a blackout, switch designated lamps to red emergency glow, and flicker in corridors and mine', (t) => {
  stubCanvas(t);
  const view = new SceneryView(BASE_SCENERY, QUALITY.high);
  t.after(() => view.dispose());

  const glowMesh = view.group.getObjectByName('scenery-lamp-glows');
  assert.ok(glowMesh instanceof THREE.InstancedMesh);
  assert.equal(glowMesh.count, BASE_SCENERY.lamps.length);

  const offIdx = BASE_SCENERY.lamps.findIndex((l) => l.emergency === 'off' && l.flicker === 'steady');
  const redIdx = BASE_SCENERY.lamps.findIndex((l) => l.emergency === 'red');
  const corridorFlickerIdx = BASE_SCENERY.lamps.findIndex((l) => l.area === 'corridor' && l.flicker === 'flicker');
  const mineFailIdx = BASE_SCENERY.lamps.findIndex((l) => l.area === 'mine' && l.flicker === 'failing');
  assert.ok(offIdx >= 0 && redIdx >= 0 && corridorFlickerIdx >= 0 && mineFailIdx >= 0);

  const colorAt = (idx: number): THREE.Color => {
    const c = new THREE.Color();
    glowMesh.getColorAt(idx, c);
    return c;
  };

  // Powered: off-category steady lamp is bright; blackout dims it sharply and turns red-emergency lamp red.
  view.update(0, true);
  const litOff = colorAt(offIdx);
  assert.ok(litOff.r + litOff.g + litOff.b > 1.5, 'steady lamp glows brightly when powered');

  view.update(0, false);
  const darkOff = colorAt(offIdx);
  assert.ok(darkOff.r < 0.1 && darkOff.g < 0.1 && darkOff.b < 0.1, 'non-emergency lamp dims out in blackout');

  const emRed = colorAt(redIdx);
  assert.ok(emRed.r > 0.35 && emRed.r > emRed.g * 4 && emRed.r > emRed.b * 4, 'emergency lamp shifts to red glow in blackout');

  // Verify corridor flicker and mine failing lamps actually vary brightness over time when powered.
  const out: LampRgb = { r: 0, g: 0, b: 0, halo: 0 };
  let corridorMin = 1;
  let corridorMax = 0;
  let mineMin = 1;
  let mineMax = 0;
  const mineFailing = BASE_SCENERY.lamps.flatMap((l, i) => (l.area === 'mine' && l.flicker === 'failing' ? [i] : []));
  for (let tick = 0; tick < TICK_RATE * 16; tick += 3) {
    const sec = tick / TICK_RATE;
    computeLampColor(BASE_SCENERY.lamps[corridorFlickerIdx], sec, true, out);
    corridorMin = Math.min(corridorMin, out.halo);
    corridorMax = Math.max(corridorMax, out.halo);
    for (const i of mineFailing) {
      computeLampColor(BASE_SCENERY.lamps[i], sec, true, out, mineLampCycle(i, sec));
      mineMin = Math.min(mineMin, out.halo);
      mineMax = Math.max(mineMax, out.halo);
    }
  }
  assert.ok(corridorMax > 0.9 && corridorMin < 0.4, `corridor lamp flickers (min=${corridorMin}, max=${corridorMax})`);
  assert.ok(mineMax > 0.85 && mineMin < 0.05, `a mine lantern drops out and recovers (min=${mineMin}, max=${mineMax})`);

  // Halo colour buffer updates in place without reallocating its Float32Array.
  const halo = pointsOf(view.group)[0];
  assert.ok(halo);
  const attr = halo.geometry.getAttribute('color');
  const bufRef = attr.array;
  view.update(TICK_RATE * 2, true);
  assert.equal(attr.array, bufRef, 'halo colours update in place with zero per-frame allocations');
});

test('lamp halos are gated at the source on neonWash (high & low only, never built on performance)', (t) => {
  stubCanvas(t);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].neonWash), ['high', 'low']);

  const perf = new SceneryView(BASE_SCENERY, QUALITY.performance);
  const low = new SceneryView(BASE_SCENERY, QUALITY.low);
  const high = new SceneryView(BASE_SCENERY, QUALITY.high);
  t.after(() => {
    perf.dispose();
    low.dispose();
    high.dispose();
  });

  assert.equal(pointsOf(perf.group).length, 0, 'performance tier builds zero lamp halos');
  assert.equal(pointsOf(low.group).length, 1, 'low tier builds one shared Points object for all lamp halos');
  assert.equal(pointsOf(high.group).length, 1, 'high tier builds one shared Points object for all lamp halos');

  // Switching high -> performance disposes the halo geometry/material immediately; switching back rebuilds it.
  let disposedGeo = 0;
  pointsOf(high.group)[0].geometry.addEventListener('dispose', () => { disposedGeo++; });
  high.setQuality(QUALITY.performance);
  assert.equal(pointsOf(high.group).length, 0);
  assert.equal(disposedGeo, 1);

  high.setQuality(QUALITY.low);
  assert.equal(pointsOf(high.group).length, 1);
});

test('SceneryView packs all signs, lamps and S4 broken cage into minimal draw calls and zero coplanar faces', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const view = new SceneryView(BASE_SCENERY, QUALITY.high);
  parent.add(view.group);
  view.update(45, true);

  let lights = 0;
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, QUALITY.high.lampLights, 'high tier has the fixed lamp pool');

  const meshes = meshesOf(view.group);
  const points = pointsOf(view.group);
  const totalDrawCalls = meshes.length + points.length;
  assert.ok(totalDrawCalls <= 10, `whole signs + lamps + cage scenery stays under 10 draw calls (got ${totalDrawCalls})`);

  // Verify the broken cage sits on S4 floor y = -860.
  const cageSteel = view.group.getObjectByName('scenery-cage-steel');
  assert.ok(cageSteel instanceof THREE.Mesh);
  cageSteel.updateMatrixWorld(true);
  const cageBox = new THREE.Box3().setFromObject(cageSteel);
  assert.ok(Math.abs(cageBox.min.y - BASE_SCENERY.cage.y) < 0.1, `cage rests flush on S4 floor (min.y=${cageBox.min.y.toFixed(2)})`);

  // Check coplanar faces across the entire scenery (signs, frames, lamp housings, lamp glows, cage).
  const hits = coplanarFaces(view.group)
    .filter((hit) => !hit.pulled)
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(hits, [], 'no coplanar visible faces across signs, lamps and cage');

  // Verify dispose frees every geometry, material and texture once and is idempotent.
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  for (const obj of [...meshes, ...points]) {
    geos.add(obj.geometry);
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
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

test('SceneryView works without a DOM document and disposes cleanly', () => {
  assert.equal(typeof document, 'undefined');
  const view = new SceneryView(BASE_SCENERY, QUALITY.high);
  view.update(10, true);
  view.update(20, false);
  assert.ok(meshesOf(view.group).length > 0);
  assert.equal(pointsOf(view.group).length, 1, 'procedural DataTexture halos still work without DOM');
  view.dispose();
});
