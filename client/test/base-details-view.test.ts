import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import {
  TICK_RATE,
  getMaps,
  restingBarrier,
  sealBarrier,
  type BarrierState,
  type NitrogenState,
} from '@calindra-strike/shared';
import * as THREE from 'three';
import { BASE_BARRIERS } from '../../shared/src/maps/base/doors.ts';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { BASE_SCENERY } from '../../shared/src/maps/base/scenery.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { BarrierView } from '../src/game/render/barriers.ts';
import { BaseCryoView } from '../src/game/render/base-cryo.ts';
import { BaseDormView, DORM_PENDING_SOLIDS } from '../src/game/render/base-dorm.ts';
import {
  DOOR_LAMP_COLORS,
  DoorPanelLamps,
  REFUSED_BLINK_SECONDS,
  doorPanelLampColor,
} from '../src/game/render/base-door-lamps.ts';
import { HazardsView } from '../src/game/render/base-hazards.ts';
import {
  POWER_DOWN_STUTTER_SECONDS,
  POWER_UP_STUTTER_SECONDS,
  PowerStutter,
  applyPowerStutterToScenery,
  powerAmbientShare,
  powerLightShare,
} from '../src/game/render/base-power-stutter.ts';
import { SceneryView } from '../src/game/render/base-scenery.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const context = new Proxy({}, {
    get: (_, key) => {
      if (key === 'measureText') return () => ({ width: 20 });
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => grad;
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

function drawnObjects(root: THREE.Object3D): (THREE.Mesh | THREE.Points | THREE.LineSegments)[] {
  const list: (THREE.Mesh | THREE.Points | THREE.LineSegments)[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.LineSegments) list.push(o);
  });
  return list;
}

function assertAllFinite(root: THREE.Object3D, label: string): void {
  for (const o of drawnObjects(root)) {
    const pos = o.geometry.getAttribute('position');
    assert.ok(pos, `${label}: ${o.name} has position attribute`);
    assert.ok(Array.from(pos.array).every(Number.isFinite), `${label}: ${o.name} positions are finite`);
    if (o instanceof THREE.InstancedMesh) {
      assert.ok(Array.from(o.instanceMatrix.array).every(Number.isFinite), `${label}: ${o.name} matrices finite`);
    }
  }
}

function assertNoLightsOrShadows(root: THREE.Object3D, label: string): void {
  root.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light), `${label}: adds no light (found ${o.type})`);
    assert.equal(o.castShadow, false, `${label}: casts no shadow (found ${o.name})`);
  });
}

function watchDisposals(root: THREE.Object3D): Map<{ dispose(): void }, number> {
  const resources = new Set<THREE.EventDispatcher<{ dispose: Record<string, never> }> & { dispose(): void }>();
  for (const obj of drawnObjects(root)) {
    resources.add(obj.geometry);
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      resources.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) resources.add(value);
      }
    }
  }
  const counts = new Map<{ dispose(): void }, number>();
  for (const r of resources) {
    counts.set(r, 0);
    r.addEventListener('dispose', () => counts.set(r, (counts.get(r) ?? 0) + 1));
  }
  return counts;
}

/** Builds simple mesh copies of the Base Militar map boxes inside `filter` to test coplanar clearance against real walls/solids. */
function mapBoxesGroup(filter: (min: THREE.Vector3, max: THREE.Vector3) => boolean): THREE.Group {
  const base = getMaps().find((m) => m.id === 'base');
  assert.ok(base, 'Base Militar map exists');
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x777777 });
  const min = new THREE.Vector3();
  const max = new THREE.Vector3();
  for (const b of base.boxes) {
    if (!b.visible) continue;
    min.set(b.min.x, b.min.y, b.min.z);
    max.set(b.max.x, b.max.y, b.max.z);
    if (!filter(min, max)) continue;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(max.x - min.x, max.y - min.y, max.z - min.z),
      mat,
    );
    mesh.name = `map-${b.mat}`;
    mesh.position.set((min.x + max.x) * 0.5, (min.y + max.y) * 0.5, (min.z + max.z) * 0.5);
    g.add(mesh);
  }
  return g;
}

// --- 1. Door panel lamps ---

test('doorPanelLampColor shows green open, red shut/card, blinking red on refusal or seal, amber broken, off in blackout', () => {
  const shut: BarrierState = { open: false, since: 0, from: 0, health: 25, sealed: false, sensed: 0 };
  const open: BarrierState = { ...shut, open: true, from: 1 };
  const sealed: BarrierState = { ...shut, sealed: true };
  const broken: BarrierState = { ...open, health: 0 };

  assert.equal(doorPanelLampColor(open, true, 1.0), DOOR_LAMP_COLORS.open);
  assert.equal(doorPanelLampColor(shut, true, 1.0), DOOR_LAMP_COLORS.shut);
  assert.equal(doorPanelLampColor(broken, true, 1.0), DOOR_LAMP_COLORS.broken);

  // Refused door alternates bright red and dark red over the 0.9 s window.
  const refColors = new Set<number>();
  for (let t = 0; t < REFUSED_BLINK_SECONDS; t += 0.03) {
    refColors.add(doorPanelLampColor(shut, true, t, REFUSED_BLINK_SECONDS));
  }
  assert.deepEqual(refColors, new Set([DOOR_LAMP_COLORS.shut, DOOR_LAMP_COLORS.blinkDark]));
  assert.equal(doorPanelLampColor(shut, true, REFUSED_BLINK_SECONDS + 0.05, REFUSED_BLINK_SECONDS), DOOR_LAMP_COLORS.shut);

  // Sealed door blinks bright red and dark red.
  const sealColors = new Set<number>();
  for (let t = 0; t < 0.8; t += 0.05) sealColors.add(doorPanelLampColor(sealed, true, t));
  assert.deepEqual(sealColors, new Set([DOOR_LAMP_COLORS.shut, DOOR_LAMP_COLORS.blinkDark]));

  // Blackout darkens every state (open, shut, refused, sealed, broken).
  assert.equal(doorPanelLampColor(open, false, 0.2), DOOR_LAMP_COLORS.off);
  assert.equal(doorPanelLampColor(shut, false, 0.2, 1.0), DOOR_LAMP_COLORS.off);
  assert.equal(doorPanelLampColor(sealed, false, 0.2), DOOR_LAMP_COLORS.off);
  assert.equal(doorPanelLampColor(broken, false, 0.2), DOOR_LAMP_COLORS.off);
});

test('DoorPanelLamps binds every BarrierView lamp with zero added draw calls and drives refusal & blackout states', (t) => {
  stubCanvas(t);
  const barrierView = new BarrierView(BASE_BARRIERS);
  t.after(() => barrierView.dispose());

  const meshCountBefore = drawnObjects(barrierView.group).length;
  const lamps = new DoorPanelLamps(BASE_BARRIERS, barrierView.group);
  t.after(() => lamps.dispose());

  assert.equal(lamps.boundCount, BASE_BARRIERS.length, 'binds every barrier lamp on Base Militar');
  assert.equal(drawnObjects(barrierView.group).length, meshCountBefore, 'adds zero meshes or draw calls');

  const panelIdx = BASE_BARRIERS.findIndex((b) => b.kind === 'panel');
  const cardIdx = BASE_BARRIERS.findIndex((b) => b.kind === 'card');
  const fireIdx = BASE_BARRIERS.findIndex((b) => b.kind === 'fire');
  assert.ok(panelIdx >= 0 && cardIdx >= 0 && fireIdx >= 0);

  const states = BASE_BARRIERS.map(restingBarrier);
  barrierView.update(states, 0, true);
  lamps.update(states, 1.0, true);

  // Shut panel & card doors are red; open resting fire shutter is green.
  assert.equal(lamps.colorAt(panelIdx), DOOR_LAMP_COLORS.shut);
  assert.equal(lamps.colorAt(cardIdx), DOOR_LAMP_COLORS.shut);
  assert.equal(lamps.colorAt(fireIdx), DOOR_LAMP_COLORS.open);

  // Opening the panel door turns its light green.
  const opened = states.slice();
  opened[panelIdx] = { ...states[panelIdx], open: true, since: 10, from: 0 };
  barrierView.update(opened, 60, true);
  lamps.update(opened, 1.0, true);
  assert.equal(lamps.colorAt(panelIdx), DOOR_LAMP_COLORS.open);

  // Refusing the card door blinks it over 0.9 s then returns to steady red.
  lamps.refuse(cardIdx, 2.0);
  assert.equal(lamps.isRefused(cardIdx, 2.4), true);
  const seen = new Set<number>();
  for (let s = 2.0; s < 2.89; s += 0.03) {
    lamps.update(opened, s, true);
    seen.add(lamps.colorAt(cardIdx)!);
  }
  assert.deepEqual(seen, new Set([DOOR_LAMP_COLORS.shut, DOOR_LAMP_COLORS.blinkDark]));
  lamps.update(opened, 3.0, true);
  assert.equal(lamps.isRefused(cardIdx, 3.0), false);
  assert.equal(lamps.colorAt(cardIdx), DOOR_LAMP_COLORS.shut);

  // Sealing the fire shutter blinks it; zombie break shows amber until shut.
  const sealedStates = opened.slice();
  sealedStates[fireIdx] = sealBarrier(BASE_BARRIERS[fireIdx], opened[fireIdx], true, 120);
  lamps.markBroken(panelIdx);
  lamps.update(sealedStates, 3.1, true);
  assert.equal(lamps.colorAt(panelIdx), DOOR_LAMP_COLORS.broken);

  // Blackout turns every lamp off.
  barrierView.update(sealedStates, 130, false);
  lamps.update(sealedStates, 3.2, false);
  assert.equal(lamps.colorAt(panelIdx), DOOR_LAMP_COLORS.off);
  assert.equal(lamps.colorAt(cardIdx), DOOR_LAMP_COLORS.off);
  assert.equal(lamps.colorAt(fireIdx), DOOR_LAMP_COLORS.off);

  // Dispose does not dispose BarrierView's own materials and can run twice.
  lamps.dispose();
  lamps.dispose();
  assert.equal(lamps.boundCount, 0);
});

// --- 2. Power transition lamp stutter ---

test('PowerStutter runs 1.3 s stutter on blackout start and 0.8 s stutter on power restore with zero initial phantom stutter', () => {
  const stutter = new PowerStutter();

  // First snapshot syncs silently with no stutter (even if joining mid-blackout).
  const first = stutter.update(0, 1 / 60, 0);
  assert.equal(first.stuttering, false);
  assert.equal(first.power, 1);
  assert.equal(first.powered, true);
  assert.equal(first.lightShare, 1);
  assert.equal(first.ambientShare, 1);

  const lateJoin = new PowerStutter();
  const joinedBlackout = lateJoin.update(30_000, 1 / 60, 10);
  assert.equal(joinedBlackout.stuttering, false);
  assert.equal(joinedBlackout.power, 0);
  assert.equal(joinedBlackout.powered, false);
  assert.equal(joinedBlackout.lightShare, 0.05);

  // Power loss triggers 1.3 s stutter oscillating between 1 and 0.1 (lightShare 1 and 0.145).
  const powerDownSamples = new Set<number>();
  let t = 0;
  let elapsed = 0;
  const dt = 1 / 60;
  while (elapsed < POWER_DOWN_STUTTER_SECONDS - 0.03) {
    const f = stutter.update(45_000, dt, t);
    assert.equal(f, first, 'reuses the same frame object with zero allocations');
    assert.equal(f.stuttering, true);
    powerDownSamples.add(f.power);
    t += dt;
    elapsed += dt;
  }
  assert.deepEqual(powerDownSamples, new Set([1, 0.1]), 'stutter alternates between 1 and 0.1');

  // After 1.3 s it settles cleanly at power = 0.
  const settledOff = stutter.update(43_000, 0.1, t + 0.1);
  assert.equal(settledOff.stuttering, false);
  assert.equal(settledOff.power, 0);
  assert.equal(settledOff.powered, false);
  assert.equal(settledOff.lightShare, powerLightShare(0));
  assert.equal(settledOff.ambientShare, powerAmbientShare(0));

  // Power restore triggers 0.8 s stutter oscillating between 1 and 0.1, then settles at power = 1.
  const powerUpSamples = new Set<number>();
  elapsed = 0;
  while (elapsed < POWER_UP_STUTTER_SECONDS - 0.03) {
    const f = stutter.update(0, dt, t);
    assert.equal(f.stuttering, true);
    powerUpSamples.add(f.power);
    t += dt;
    elapsed += dt;
  }
  assert.deepEqual(powerUpSamples, new Set([1, 0.1]));

  const settledOn = stutter.update(0, 0.1, t + 0.1);
  assert.equal(settledOn.stuttering, false);
  assert.equal(settledOn.power, 1);
  assert.equal(settledOn.powered, true);
  assert.equal(settledOn.lightShare, 1);
});

test('applyPowerStutterToScenery dims non-emergency ceiling lamps to 14.5% during stutter dips and keeps emergency red', (t) => {
  stubCanvas(t);
  const scenery = new SceneryView(BASE_SCENERY, QUALITY.performance);
  t.after(() => scenery.dispose());

  const stutter = new PowerStutter();
  stutter.update(0, 1 / 60, 0);
  stutter.trigger(false);

  // Advance until we land on a 0.1 dip frame inside the 1.3 s stutter.
  let dipFrame = stutter.update(45_000, 1 / 60, 0);
  for (let s = 0; s < 0.5 && dipFrame.power !== 0.1; s += 0.01) {
    dipFrame = stutter.update(45_000, 0.01, s);
  }
  assert.equal(dipFrame.power, 0.1);
  assert.equal(dipFrame.powered, false);

  scenery.update(TICK_RATE, dipFrame.powered);
  applyPowerStutterToScenery(scenery.group, BASE_SCENERY.lamps, dipFrame);

  const glowMesh = scenery.group.getObjectByName('scenery-lamp-glows');
  assert.ok(glowMesh instanceof THREE.InstancedMesh);
  const offIdx = BASE_SCENERY.lamps.findIndex((l) => l.emergency === 'off');
  const redIdx = BASE_SCENERY.lamps.findIndex((l) => l.emergency === 'red');
  const cOff = new THREE.Color();
  const cRed = new THREE.Color();
  glowMesh.getColorAt(offIdx, cOff);
  glowMesh.getColorAt(redIdx, cRed);

  const lamp = BASE_SCENERY.lamps[offIdx];
  const expectedR = (((lamp.color >> 16) & 0xff) / 255) * dipFrame.lightShare;
  assert.ok(Math.abs(cOff.r - expectedR) < 0.01, `non-emergency lamp dips to 14.5% (got ${cOff.r}, expected ${expectedR})`);
  assert.ok(cRed.r > 0.35 && cRed.r > cRed.g * 4, 'emergency red lamp stays red during stutter dip');
});

// --- 3. S2 cryogenic plant details ---

test('BaseCryoView builds striped bases, valves, gauges, frosted pipes, wall coolers and O2 monitors on every tier', (t) => {
  stubCanvas(t);
  for (const tier of QUALITY_TIERS) {
    const view = new BaseCryoView(BASE_HAZARDS, QUALITY[tier]);
    view.update(undefined, 1 / 60, 0);
    assertAllFinite(view.group, `cryo-${tier}`);
    assertNoLightsOrShadows(view.group, `cryo-${tier}`);

    const mist = view.group.getObjectByName('cryo-ambient-mist');
    if (QUALITY[tier].ventSmoke) {
      assert.ok(mist instanceof THREE.Points, `${tier} builds ambient cold mist`);
    } else {
      assert.equal(mist, undefined, `${tier} never builds ambient cold mist`);
    }

    const totalDrawCalls = drawnObjects(view.group).length;
    assert.ok(totalDrawCalls <= 16, `cryo draw calls stay compact on ${tier} (got ${totalDrawCalls})`);
    view.dispose();
  }
});

test('BaseCryoView O2 monitors react to leaks in their room only and quality switching disposes mist cleanly', (t) => {
  stubCanvas(t);
  const view = new BaseCryoView(BASE_HAZARDS, QUALITY.high);
  t.after(() => view.dispose());

  assert.equal(view.oxygenAt(0), 20.9);
  assert.equal(view.oxygenAt(1), 20.9);

  const leakRoom0: NitrogenState = { leak: { room: 0, age: 60 }, next: 1000 };
  for (let s = 0; s < 5; s += 0.25) view.update(leakRoom0, 0.25, s);
  const o0 = view.oxygenAt(0)!;
  const o1 = view.oxygenAt(1)!;
  assert.ok(o0 < 15, `leaking room O2 drops below alert threshold (got ${o0.toFixed(1)})`);
  assert.ok(Math.abs(o1 - 20.9) < 0.01, `other S2 room O2 stays at 20.9% (got ${o1.toFixed(1)})`);

  // Beacon flashes during alert; stays dark when O2 recovers.
  const beacon0 = view.group.getObjectByName('cryo-o2-beacon-0') as THREE.Mesh;
  const bMat = beacon0.material as THREE.MeshStandardMaterial;
  view.update(leakRoom0, 0.05, 0.1);
  assert.equal(bMat.emissiveIntensity, 2);
  view.update(leakRoom0, 0.05, 0.5);
  assert.equal(bMat.emissiveIntensity, 0);

  // Quality switch high -> performance disposes mist immediately; switching back restores it.
  const mistBefore = view.group.getObjectByName('cryo-ambient-mist') as THREE.Points;
  let mistGeoDisposed = 0;
  mistBefore.geometry.addEventListener('dispose', () => { mistGeoDisposed++; });
  view.setQuality(QUALITY.performance);
  assert.equal(view.group.getObjectByName('cryo-ambient-mist'), undefined);
  assert.equal(mistGeoDisposed, 1);
  view.setQuality(QUALITY.low);
  assert.ok(view.group.getObjectByName('cryo-ambient-mist') instanceof THREE.Points);
});

test('BaseCryoView has zero coplanar faces alone, with HazardsView tanks, and against real S2 map geometry', (t) => {
  stubCanvas(t);
  const cryo = new BaseCryoView(BASE_HAZARDS, QUALITY.high);
  const hazards = new HazardsView(BASE_HAZARDS, QUALITY.high);
  t.after(() => {
    cryo.dispose();
    hazards.dispose();
  });

  // Check standalone cryo geometry.
  cryo.group.updateMatrixWorld(true);
  const ownHits = coplanarFaces(cryo.group)
    .filter((hit) => !hit.pulled)
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(ownHits, [], 'BaseCryoView has zero internal coplanar faces');

  // Check combined with HazardsView's existing tanks/frost and S2 map walls/floor/ceiling.
  const combined = new THREE.Group();
  const s2Map = mapBoxesGroup((min, max) => max.y > -425 && min.y < -255 && Math.abs((min.x + max.x) * 0.5) < 1120);
  combined.add(cryo.group, hazards.group, s2Map);
  combined.updateMatrixWorld(true);
  const crossHits = coplanarFaces(combined)
    .filter((hit) => !hit.pulled && (hit.a.name.startsWith('cryo-') || hit.b.name.startsWith('cryo-')))
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(crossHits, [], 'BaseCryoView has zero coplanar faces against HazardsView tanks or S2 map geometry');
});

test('BaseCryoView works without DOM and disposes every resource once (idempotent)', () => {
  assert.equal(typeof document, 'undefined');
  const scene = new THREE.Scene();
  const view = new BaseCryoView(BASE_HAZARDS, QUALITY.high);
  scene.add(view.group);
  view.update(undefined, 1 / 60, 0.2);
  assertAllFinite(view.group, 'cryo-no-dom');
  assertNoLightsOrShadows(view.group, 'cryo-no-dom');

  const counts = watchDisposals(view.group);
  assert.ok(counts.size > 0);
  view.dispose();
  assert.equal(scene.children.length, 0);
  for (const [, count] of counts) assert.equal(count, 1);
  view.dispose();
  for (const [, count] of counts) assert.equal(count, 1);
});

// --- 4. Barracks furniture ---

test('BaseDormView packs both barracks into 4 merged draw calls with zero lights, zero shadows and blackout lamp dimming', (t) => {
  stubCanvas(t);
  const view = new BaseDormView();
  t.after(() => view.dispose());

  assertAllFinite(view.group, 'dorm');
  assertNoLightsOrShadows(view.group, 'dorm');

  const drawn = drawnObjects(view.group);
  assert.equal(drawn.length, 4, `all wall & bunk-frame dorm furniture fits in 4 merged draw calls (got ${drawn.length})`);

  // Desk lamp emissive dims in blackout and tracks stutter lightShare.
  const bulb = view.group.getObjectByName('dorm-lamp-glow') as THREE.Mesh;
  const bulbMat = bulb.material as THREE.MeshStandardMaterial;
  view.update(true);
  const lit = bulbMat.emissiveIntensity;
  view.update(false);
  const dark = bulbMat.emissiveIntensity;
  assert.ok(lit > 0.8 && dark < 0.1, `desk lamp dims in blackout (lit=${lit}, dark=${dark})`);
  view.update(false, 0.145);
  assert.ok(bulbMat.emissiveIntensity > dark && bulbMat.emissiveIntensity < lit);

  // Pending open-floor solids list covers card table, 3 footlockers and 2 south bunks per barracks (mirrored).
  assert.equal(DORM_PENDING_SOLIDS.filter((s) => s.kind === 'cardTable').length, 2);
  assert.equal(DORM_PENDING_SOLIDS.filter((s) => s.kind === 'footlocker').length, 6);
  assert.equal(DORM_PENDING_SOLIDS.filter((s) => s.kind === 'bunkSouth').length, 8);
});

test('BaseDormView has zero coplanar faces alone and against real barracks walls, floor and existing bunk solids', (t) => {
  stubCanvas(t);
  const dorm = new BaseDormView();
  t.after(() => dorm.dispose());

  dorm.group.updateMatrixWorld(true);
  const ownHits = coplanarFaces(dorm.group)
    .filter((hit) => !hit.pulled)
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(ownHits, [], 'BaseDormView has zero internal coplanar faces');

  // Combine with real west & east barracks map boxes (walls, floor, existing north bunks and lockers).
  const combined = new THREE.Group();
  const barracksMap = mapBoxesGroup((min, max) => {
    if (max.y <= -40 || min.y >= 165) return false;
    const west = max.x > -1825 && min.x < -1135 && max.z > -1420 && min.z < -865;
    const east = max.x > 1135 && min.x < 1825 && max.z > 865 && min.z < 1420;
    return west || east;
  });
  combined.add(dorm.group, barracksMap);
  combined.updateMatrixWorld(true);
  const crossHits = coplanarFaces(combined)
    .filter((hit) => !hit.pulled && (hit.a.name.startsWith('dorm-') || hit.b.name.startsWith('dorm-')))
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(crossHits, [], 'BaseDormView has zero coplanar faces against barracks walls, floor or existing bunk solids');
});

test('BaseCryoView and BaseDormView keep every vertex inside their room walls, floor and ceiling', () => {
  const p = new THREE.Vector3();
  const m = new THREE.Matrix4();

  const cryo = new BaseCryoView(BASE_HAZARDS, QUALITY.high);
  cryo.group.updateMatrixWorld(true);
  for (const obj of drawnObjects(cryo.group)) {
    const pos = obj.geometry.getAttribute('position');
    const count = obj instanceof THREE.InstancedMesh ? obj.count : 1;
    for (let inst = 0; inst < count; inst++) {
      if (obj instanceof THREE.InstancedMesh) {
        obj.getMatrixAt(inst, m);
        m.premultiply(obj.matrixWorld);
      } else {
        m.copy(obj.matrixWorld);
      }
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(m);
        const inRoom = BASE_HAZARDS.nitrogenRooms.some((r) =>
          p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ && p.y >= -420 && p.y <= -260);
        assert.ok(inRoom, `cryo ${obj.name} vertex outside S2 room at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
      }
    }
  }
  cryo.dispose();

  const dorm = new BaseDormView();
  dorm.group.updateMatrixWorld(true);
  for (const obj of drawnObjects(dorm.group)) {
    const pos = obj.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      const inWest = p.x >= -1792 && p.x <= -1164.8 && p.z >= -1388.8 && p.z <= -896.0 && p.y >= 0 && p.y <= 144;
      const inEast = p.x >= 1164.8 && p.x <= 1792 && p.z >= 896.0 && p.z <= 1388.8 && p.y >= 0 && p.y <= 144;
      assert.ok(inWest || inEast, `dorm ${obj.name} vertex outside barracks at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
    }
  }
  dorm.dispose();
});

test('BaseDormView leaves every omitted open-floor pending-solid zone completely clear of drawn vertices', () => {
  const view = new BaseDormView();
  view.group.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  for (const obj of drawnObjects(view.group)) {
    const pos = obj.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
      for (const box of DORM_PENDING_SOLIDS) {
        const inside =
          p.x > box.minX && p.x < box.maxX &&
          p.y > box.minY && p.y < box.maxY &&
          p.z > box.minZ && p.z < box.maxZ;
        assert.equal(inside, false, `no vertex inside pending solid ${box.kind} (${box.side}) at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
      }
    }
  }
  view.dispose();
});

test('BaseDormView works without DOM and disposes every resource once (idempotent)', () => {
  assert.equal(typeof document, 'undefined');
  const scene = new THREE.Scene();
  const view = new BaseDormView();
  scene.add(view.group);
  view.update(false);
  assertAllFinite(view.group, 'dorm-no-dom');
  assertNoLightsOrShadows(view.group, 'dorm-no-dom');

  const counts = watchDisposals(view.group);
  assert.ok(counts.size > 0);
  view.dispose();
  assert.equal(scene.children.length, 0);
  for (const [, count] of counts) assert.equal(count, 1);
  view.dispose();
  for (const [, count] of counts) assert.equal(count, 1);
});
