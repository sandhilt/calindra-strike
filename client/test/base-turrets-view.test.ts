import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import {
  TURRET_ARM_TICKS,
  TURRET_FIRE_COOLDOWN_TICKS,
  TURRET_SMOKE_HEAT,
  initialTurretsState,
  type TurretConsoleDef,
  type TurretDef,
  type TurretsState,
} from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { TURRET_HEAD_HEIGHT_UNITS, TurretsView, turretRound } from '../src/game/render/base-turrets.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

function stubCanvas(t: TestContext, texts: string[] = []): void {
  const noop = () => {};
  const context = new Proxy({}, {
    get: (_, key) => (key === 'measureText' ? () => ({ width: 20 }) : key === 'fillText' ? (text: unknown) => texts.push(String(text)) : noop),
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

const BOUNDS = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 };

const BASE_TURRETS: readonly TurretDef[] = [
  { id: 'A', side: 'east', x: 1545.6, y: 138, z: -1142.4, homeYaw: Math.PI / 2 + 0.26, range: 896, halfArc: 0.56 },
  { id: 'B', side: 'east', x: 350, y: 218, z: -330.4, homeYaw: 0, range: 700, halfArc: 0.72 },
  { id: 'C', side: 'west', x: -1545.6, y: 138, z: 1142.4, homeYaw: -Math.PI / 2 + 0.26, range: 896, halfArc: 0.56 },
  { id: 'D', side: 'west', x: -350, y: 218, z: 330.4, homeYaw: Math.PI, range: 700, halfArc: 0.72 },
];

const BASE_CONSOLES: readonly TurretConsoleDef[] = [
  { side: 'east', x: 1626.8, y: 0, z: 322 },
  { side: 'west', x: -1626.8, y: 0, z: -322 },
];

test('turret heads track yaw and pitch around the head pivot height and toggle muzzle flash on shots', (t) => {
  stubCanvas(t);
  const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.high, BOUNDS);
  t.after(() => view.dispose());

  const turretA = view.group.getObjectByName('turret-A');
  assert.ok(turretA, 'turret A root exists');
  assert.equal(turretA.position.y, BASE_TURRETS[0].y - TURRET_HEAD_HEIGHT_UNITS, 'base sits 42 units below head pivot');

  const headA = turretA.getObjectByName('turret-head');
  const flashA = turretA.getObjectByName('turret-muzzle-flash');
  assert.ok(headA && flashA instanceof THREE.Mesh);

  const baseState = initialTurretsState(BASE_TURRETS);
  view.update(baseState, true, 0);
  assert.equal(flashA.visible, false, 'muzzle flash is hidden at rest');

  const aimed: TurretsState = {
    consoles: { east: { wanted: true, armed: true, armTicks: 0 }, west: baseState.consoles.west },
    turrets: baseState.turrets.with(0, {
      ...baseState.turrets[0],
      yaw: 1.12,
      pitch: 0.28,
      cooldownTicks: TURRET_FIRE_COOLDOWN_TICKS,
      live: true,
    }),
  };
  view.update(aimed, true, 0.016);
  assert.equal(headA.rotation.order, 'YXZ');
  assert.ok(Math.abs(headA.rotation.y - 1.12) < 1e-6, 'head tracks yaw');
  assert.ok(Math.abs(headA.rotation.x - 0.28) < 1e-6, 'head tracks pitch');
  assert.equal(flashA.visible, true, 'muzzle flash appears when a shot fires');
  const firstBarrelX = flashA.position.x;

  // After cooldown decays and flash duration passes, the flash turns off.
  const settled: TurretsState = {
    ...aimed,
    turrets: aimed.turrets.with(0, { ...aimed.turrets[0], cooldownTicks: 1 }),
  };
  view.update(settled, true, 0.08);
  assert.equal(flashA.visible, false, 'muzzle flash hides between shots');

  // A subsequent shot alternates barrels.
  view.update(aimed, true, 0.016);
  assert.equal(flashA.visible, true);
  assert.equal(flashA.position.x, -firstBarrelX, 'consecutive shots alternate between the twin barrels');
});

test('console lamps, beacon and knife switch follow off, arming, armed, firing, overheated and blackout states', (t) => {
  stubCanvas(t);
  const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.high, BOUNDS);
  t.after(() => view.dispose());

  const eastConsole = view.group.getObjectByName('turret-console-east-0');
  assert.ok(eastConsole);
  const lamp0 = eastConsole.getObjectByName('console-lamp-0');
  const lamp1 = eastConsole.getObjectByName('console-lamp-1');
  const beacon = eastConsole.getObjectByName('console-beacon');
  const lever = eastConsole.getObjectByName('console-lever');
  assert.ok(
    lamp0 instanceof THREE.Mesh && lamp0.material instanceof THREE.MeshBasicMaterial
    && lamp1 instanceof THREE.Mesh && lamp1.material instanceof THREE.MeshBasicMaterial
    && beacon instanceof THREE.Mesh && beacon.material instanceof THREE.MeshBasicMaterial
    && lever,
  );

  const initial = initialTurretsState(BASE_TURRETS);
  view.update(initial, true, 0);
  const standbyHex = lamp0.material.color.getHex();
  const offLeverAngle = lever.rotation.x;

  // Arming swings lever and lights amber lamp/beacon.
  const arming: TurretsState = {
    ...initial,
    consoles: { ...initial.consoles, east: { wanted: true, armed: false, armTicks: TURRET_ARM_TICKS } },
  };
  view.update(arming, true, 0.05);
  assert.ok(lever.rotation.x > offLeverAngle, 'knife switch moves toward armed position');
  assert.ok(lamp0.material.color.r > 0.8 && lamp0.material.color.g > 0.35 && lamp0.material.color.b < 0.05, 'arming lamp turns amber');
  assert.notEqual(lamp0.material.color.getHex(), standbyHex);

  // Armed turns desk lamps green and beacon red.
  const armed: TurretsState = {
    consoles: { ...initial.consoles, east: { wanted: true, armed: true, armTicks: 0 } },
    turrets: initial.turrets.map((tr, i) => (i < 2 ? { ...tr, live: true } : tr)),
  };
  view.update(armed, true, 0.5);
  assert.ok(lamp0.material.color.g > 0.7 && lamp0.material.color.r < 0.3, 'armed lamp turns green');
  assert.ok(beacon.material.color.r > 0.8 && beacon.material.color.g < 0.3, 'armed beacon turns red');

  // Overheated turret turns only its own lamp red/amber while sibling stays green.
  const jammed: TurretsState = {
    ...armed,
    turrets: armed.turrets.with(0, { ...armed.turrets[0], jam: 'ready', live: false, heat: 100 }),
  };
  view.update(jammed, true, 0.05);
  assert.ok(lamp0.material.color.r > 0.8 && lamp0.material.color.g > 0.35 && lamp0.material.color.b < 0.05, 'ready-to-restart turret lamp turns amber');
  assert.ok(lamp1.material.color.g > 0.7 && lamp1.material.color.r < 0.3, 'healthy sibling lamp stays green');

  // Blackout darkens all lamps and beacon.
  view.update(jammed, false, 0.05);
  assert.ok(lamp0.material.color.r < 0.15 && lamp0.material.color.g < 0.15, 'blackout darkens desk lamp 0');
  assert.ok(lamp1.material.color.r < 0.15 && lamp1.material.color.g < 0.15, 'blackout darkens desk lamp 1');
  assert.ok(beacon.material.color.r < 0.15 && beacon.material.color.g < 0.15, 'blackout darkens beacon');
});

test('overheat smoke reuses DenseSmoke lazily only on ventSmoke tiers and never builds on performance', (t) => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].ventSmoke), ['high', 'low']);

  const initial = initialTurretsState(BASE_TURRETS);
  const hotState: TurretsState = {
    ...initial,
    turrets: initial.turrets.with(0, { ...initial.turrets[0], heat: TURRET_SMOKE_HEAT + 25, jam: 'cooling', jamTicks: 240 }),
  };

  // Performance tier builds zero Points even when overheated.
  const perf = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.performance, BOUNDS);
  t.after(() => perf.dispose());
  perf.update(hotState, true, 0.1);
  assert.equal(pointsOf(perf.group).length, 0, 'performance tier builds no overheat smoke');

  // High tier builds no smoke while cool, builds one Points when turret A overheats, updates in place, and disposes on cool.
  const high = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.high, BOUNDS);
  t.after(() => high.dispose());
  high.update(initial, true, 0.1);
  assert.equal(pointsOf(high.group).length, 0, 'no smoke built while all turrets are cool');

  high.update(hotState, true, 0.1);
  const smokeList = pointsOf(high.group);
  assert.equal(smokeList.length, 1, 'only the overheated turret builds a DenseSmoke column');
  const posAttr = smokeList[0].geometry.getAttribute('position');
  const posArrayRef = posAttr.array;
  const before = Array.from(posArrayRef);

  high.update(hotState, true, 0.25);
  assert.equal(posAttr.array, posArrayRef, 'smoke updates buffers in place without reallocating');
  assert.notDeepEqual(Array.from(posAttr.array), before, 'smoke puffs advance over time');

  let disposedGeo = 0;
  smokeList[0].geometry.addEventListener('dispose', () => { disposedGeo++; });

  // Switching to performance disposes active smoke immediately.
  high.setQuality(QUALITY.performance);
  assert.equal(pointsOf(high.group).length, 0);
  assert.equal(disposedGeo, 1);

  // Switching to low rebuilds smoke when still hot, then drops it when cooled.
  high.setQuality(QUALITY.low);
  high.update(hotState, true, 0.1);
  assert.equal(pointsOf(high.group).length, 1, 'low tier also supports ventSmoke');
  high.update(initial, true, 0.1);
  assert.equal(pointsOf(high.group).length, 0, 'cooling disposes the smoke column');
});

test('TurretsView respects mesh, sharing, light, coplanar and disposal budgets', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.high, BOUNDS);
  parent.add(view.group);
  t.after(() => view.dispose());

  let lights = 0;
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'turrets and consoles add no lights');

  const allMeshes = meshesOf(view.group);
  const uniqueGeos = new Set(allMeshes.map((m) => m.geometry));
  assert.ok(allMeshes.length <= 40, `total meshes stay compact (got ${allMeshes.length})`);
  assert.ok(uniqueGeos.size < allMeshes.length / 2, `geometries are shared (${uniqueGeos.size} unique for ${allMeshes.length} meshes)`);

  const formatCoplanar = (root: THREE.Object3D): string[] =>
    coplanarFaces(root)
      .filter((hit) => !hit.pulled)
      .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);

  // Check coplanar faces with muzzle flash hidden and visible.
  const state = initialTurretsState(BASE_TURRETS);
  view.update(state, true, 0);
  assert.deepEqual(formatCoplanar(view.group), [], 'no coplanar visible faces at rest');
  const firing: TurretsState = {
    consoles: { east: { wanted: true, armed: true, armTicks: 0 }, west: { wanted: true, armed: true, armTicks: 0 } },
    turrets: state.turrets.map((tr) => ({ ...tr, yaw: 0.4, pitch: 0.15, cooldownTicks: TURRET_FIRE_COOLDOWN_TICKS, live: true })),
  };
  view.update(firing, true, 0.016);
  assert.deepEqual(formatCoplanar(view.group), [], 'no coplanar visible faces while firing');

  // Verify dispose frees every geometry, material and texture once.
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  for (const mesh of allMeshes) {
    geometries.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) {
      materials.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  }
  const counts = new Map<{ dispose(): void }, number>();
  for (const r of [...geometries, ...materials, ...textures]) {
    counts.set(r, 0);
    r.addEventListener('dispose', () => counts.set(r, (counts.get(r) ?? 0) + 1));
  }
  view.dispose();
  assert.equal(view.group.parent, null);
  for (const r of [...geometries, ...materials, ...textures]) assert.equal(counts.get(r), 1);
  view.dispose();
  for (const r of [...geometries, ...materials, ...textures]) assert.equal(counts.get(r), 1);
});

test('TurretsView works without a DOM document and disposes cleanly', () => {
  assert.equal(typeof document, 'undefined');
  const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.performance, BOUNDS);
  const state = initialTurretsState(BASE_TURRETS);
  view.update(state, true, 0.05);
  const meshes = meshesOf(view.group);
  assert.ok(meshes.length > 0);
  const resources = new Set<THREE.EventDispatcher<{ dispose: Record<string, never> }> & { dispose(): void }>([
    ...meshes.map((m) => m.geometry),
    ...meshes.flatMap((m) => (Array.isArray(m.material) ? m.material : [m.material])),
  ]);
  let disposed = 0;
  for (const r of resources) r.addEventListener('dispose', () => { disposed++; });
  view.dispose();
  assert.equal(disposed, resources.size);
});

test('a turret round leaves the barrels and ends on the chest of its target', () => {
  const turret = BASE_TURRETS[0];
  const feet = { x: turret.x - 300, y: 0, z: turret.z + 120 };
  const { muzzle, end } = turretRound(turret, feet);
  assert.deepEqual(end, { ...feet, y: 42 });
  const reach = Math.hypot(muzzle.x - turret.x, muzzle.y - turret.y, muzzle.z - turret.z);
  assert.ok(Math.abs(reach - 62) < 0.01);
  assert.ok(muzzle.y < turret.y && muzzle.x < turret.x);
});

test('the red fan shows what a live turret covers, on high and low only', (t) => {
  stubCanvas(t);
  const initial = initialTurretsState(BASE_TURRETS);
  const live = { ...initial, turrets: initial.turrets.map((state) => ({ ...state, live: true })) };
  for (const tier of QUALITY_TIERS) {
    const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY[tier], BOUNDS);
    t.after(() => view.dispose());
    const fans = view.group.children.filter((o) => o.name === 'turret-fan') as THREE.Mesh[];
    assert.equal(fans.length, tier === 'performance' ? 0 : BASE_TURRETS.length);
    const shown = () => fans.filter((fan) => fan.visible).length;
    view.update(initial, true, 0);
    assert.equal(shown(), 0, 'dark while the turrets are off');
    view.update(live, true, 0);
    assert.equal(shown(), fans.length);
    view.update(live, false, 0);
    assert.equal(shown(), 0, 'dark in a blackout');
    fans.forEach((fan, i) => {
      const { range } = BASE_TURRETS[i];
      const at = fan.geometry.getAttribute('position');
      for (let k = 1; k < at.count; k++) assert.ok(Math.abs(Math.hypot(at.getX(k), at.getZ(k)) - range) < 0.01);
    });
  }
  const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.high, BOUNDS);
  t.after(() => view.dispose());
  view.setQuality(QUALITY.performance);
  assert.ok(!view.group.getObjectByName('turret-fan'));
});

test('the console radar shows the zombies the turrets could engage, only with a viewer near, at most five times a second', (t) => {
  const texts: string[] = [];
  stubCanvas(t, texts);
  const view = new TurretsView(BASE_TURRETS, BASE_CONSOLES, QUALITY.high, BOUNDS);
  const armed: TurretsState = {
    consoles: { east: { wanted: true, armed: true, armTicks: 0 }, west: { wanted: false, armed: false, armTicks: 0 } },
    turrets: initialTurretsState(BASE_TURRETS).turrets.map((turret) => ({ ...turret, live: true })),
  };
  const near = { x: BASE_CONSOLES[0].x, y: 0, z: BASE_CONSOLES[0].z };
  const far = { x: 1e6, y: 0, z: 1e6 };
  const blips: [number, number][] = [[0, 0]];
  view.update(armed, true, 0.05, far, blips);
  const paints = texts.length;
  assert.ok(paints > 0, 'a change of state shows from any distance');
  for (let i = 0; i < 60; i++) view.update(armed, true, 1 / 60, far, blips);
  assert.equal(texts.length, paints, 'the radar does not repaint with no viewer near');
  view.update(armed, true, 0.05, near, blips);
  assert.ok(texts.includes('1 zumbi à vista'), 'the count of the zombies on the radar');
  texts.length = 0;
  for (let i = 0; i < 60; i++) view.update(armed, true, 1 / 60, near, blips);
  const repaints = texts.filter((s) => s.startsWith('TORRETAS')).length;
  assert.ok(repaints >= 4 && repaints <= 6, `repainted ${repaints} times in one second`);
});
