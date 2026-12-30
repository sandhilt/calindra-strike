import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import { TICK_RATE } from '../../shared/src/constants.ts';
import {
  AIRCRAFT_FIRE_TICKS,
  AIRCRAFT_SMOKE_END_TICKS,
  type AircraftKind,
  type CrashState,
} from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import {
  CrashWrecksView,
  HELI_PARKED_YAW_RAD,
  HELI_ROTOR_MAX_RAD_PER_S,
  HelicopterView,
  smokeStageMix,
  type HelicopterPose,
} from '../src/game/render/base-helicopter.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { markTexture } from '../src/game/render/uniforms.ts';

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

const PAD = { x: 0, y: 176, z: 0 } as const;

test('parked helicopter rests with a still rotor, then spools up and slows down gradually', (t) => {
  stubCanvas(t);
  const view = new HelicopterView(PAD, QUALITY.high);
  t.after(() => view.dispose());

  const craft = view.group.getObjectByName('helicopter-craft');
  const rotor = view.group.getObjectByName('heli-rotor');
  const tail = view.group.getObjectByName('heli-tail-rotor');
  assert.ok(craft && rotor && tail);

  // Parked at pad: rotor stays completely still.
  const parked: HelicopterPose = { status: 'ok' };
  view.update(parked, 0.5);
  assert.equal(craft.visible, true);
  assert.equal(craft.position.y, PAD.y);
  assert.ok(Math.abs(craft.rotation.y - HELI_PARKED_YAW_RAD) < 1e-6);
  assert.equal(view.rotorSpeed, 0);
  assert.equal(rotor.rotation.y, 0);
  assert.equal(tail.rotation.x, 0);

  // Spool up for take-off: rises smoothly over several seconds, never snaps immediately to max speed.
  const takeoff: HelicopterPose = { status: 'takeoff', rotorTarget: 1 };
  view.update(takeoff, 0.5);
  assert.ok(view.rotorSpeed > 0 && view.rotorSpeed < HELI_ROTOR_MAX_RAD_PER_S * 0.25, 'rotor starts slowly');
  const earlySpeed = view.rotorSpeed;
  const earlyAngle = rotor.rotation.y;
  for (let i = 0; i < 40; i++) view.update(takeoff, 0.15);
  assert.ok(view.rotorSpeed > earlySpeed && view.rotorSpeed >= HELI_ROTOR_MAX_RAD_PER_S - 0.1, 'rotor reaches full RPM');
  assert.ok(rotor.rotation.y > earlyAngle, 'main rotor turns');
  assert.ok(tail.rotation.x > 0, 'tail rotor turns');

  // Shutting down slows gradually instead of snapping to zero.
  view.update(parked, 0.5);
  assert.ok(view.rotorSpeed > 0 && view.rotorSpeed < HELI_ROTOR_MAX_RAD_PER_S, 'rotor slows down gradually');
  for (let i = 0; i < 55; i++) view.update(parked, 0.1);
  assert.equal(view.rotorSpeed, 0, 'rotor comes to a complete stop');
});

test('landing and take-off follow caller pose position and orientation, and gone/called hide the helicopter', (t) => {
  stubCanvas(t);
  const view = new HelicopterView(PAD, QUALITY.high);
  t.after(() => view.dispose());

  const craft = view.group.getObjectByName('helicopter-craft');
  assert.ok(craft);

  view.update({ status: 'gone' }, 0.1);
  assert.equal(craft.visible, false);
  view.update({ status: 'called' }, 0.1);
  assert.equal(craft.visible, false);

  // Appearing in landing starts flying with an active rotor and follows pose position/rotation.
  view.update({
    status: 'landing',
    position: { x: 400, y: 510, z: 600 },
    yaw: 0.62,
    pitch: -0.14,
    roll: 0.03,
  }, 0.1);
  assert.equal(craft.visible, true);
  assert.equal(craft.position.x, 400);
  assert.equal(craft.position.y, 510);
  assert.equal(craft.position.z, 600);
  assert.ok(Math.abs(craft.rotation.x - (-0.14)) < 1e-6);
  assert.ok(Math.abs(craft.rotation.z - 0.03) < 1e-6);
  assert.equal(view.rotorSpeed, HELI_ROTOR_MAX_RAD_PER_S, 'approaching helicopter arrives with spinning rotor');

  // Touching down slows the rotor gradually.
  view.update({ status: 'ok', position: PAD }, 0.4);
  assert.ok(view.rotorSpeed > 0 && view.rotorSpeed < HELI_ROTOR_MAX_RAD_PER_S);

  // Take-off climbs via pose argument.
  view.update({
    status: 'takeoff',
    position: { x: -120, y: 420, z: -210 },
    yaw: 0.62,
    pitch: -0.2,
  }, 0.1);
  assert.equal(craft.position.x, -120);
  assert.equal(craft.position.y, 420);
  assert.equal(craft.position.z, -210);
});

test('broken, critical and burning states swap charred hull, flames, sinking and grey -> black -> white smoke on high only', (t) => {
  stubCanvas(t);
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].denseSmoke), ['high']);

  // Verify pure grey -> black -> white colour stage transition.
  const greyStage = smokeStageMix(0, 4, 19, 26);
  const blackStage = smokeStageMix(10, 4, 19, 26);
  const whiteStage = smokeStageMix(26, 4, 19, 26);
  assert.equal(greyStage.black, 0);
  assert.equal(greyStage.white, 0);
  assert.equal(blackStage.black, 1);
  assert.equal(blackStage.white, 0);
  assert.equal(whiteStage.black, 0);
  assert.equal(whiteStage.white, 1);

  const high = new HelicopterView(PAD, QUALITY.high);
  const low = new HelicopterView(PAD, QUALITY.low);
  const perf = new HelicopterView(PAD, QUALITY.performance);
  t.after(() => {
    high.dispose();
    low.dispose();
    perf.dispose();
  });

  const bodyMesh = high.group.getObjectByName('heli-body');
  const rotor = high.group.getObjectByName('heli-rotor');
  const craft = high.group.getObjectByName('helicopter-craft');
  const flames = high.group.getObjectByName('heli-flames');
  assert.ok(bodyMesh instanceof THREE.Mesh && rotor && craft && flames);
  const intactMaterial = bodyMesh.material;

  // Broken: intact paint, no flames, DenseSmoke on high only.
  high.update({ status: 'broken' }, 0.1);
  low.update({ status: 'broken' }, 0.1);
  perf.update({ status: 'broken' }, 0.1);
  assert.equal(bodyMesh.material, intactMaterial);
  assert.equal(flames.visible, false);
  assert.equal(pointsOf(high.group).length, 1, 'high builds DenseSmoke for broken engine');
  assert.equal(pointsOf(low.group).length, 0, 'low builds no DenseSmoke');
  assert.equal(pointsOf(perf.group).length, 0, 'performance builds no DenseSmoke');

  // Burning: charred material, tilted slumped hull & bent rotor, flames visible, grey -> black -> white smoke.
  const meanSmokeLuma = (pts: THREE.Points): number => {
    const col = pts.geometry.getAttribute('color').array as Float32Array;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < col.length; i += 4) {
      sum += (col[i] + col[i + 1] + col[i + 2]) / 3;
      count++;
    }
    return sum / Math.max(1, count);
  };

  high.update({ status: 'burning', stateSeconds: 0.2 }, 0.1);
  assert.notEqual(bodyMesh.material, intactMaterial, 'burning swaps to charred material');
  assert.ok(craft.position.y < PAD.y, 'burning helicopter slumps down');
  assert.ok(Math.abs(craft.rotation.z - 0.13) < 1e-6);
  assert.ok(Math.abs(rotor.rotation.z - 0.16) < 1e-6);
  assert.equal(viewRotorStopped(high), true);
  assert.equal(flames.visible, true, 'burning shows flames');
  const greyLuma = meanSmokeLuma(pointsOf(high.group)[0]);

  high.update({ status: 'burning', stateSeconds: 10 }, 0.2);
  const blackLuma = meanSmokeLuma(pointsOf(high.group)[0]);

  high.update({ status: 'burning', stateSeconds: 27 }, 0.2);
  const whiteLuma = meanSmokeLuma(pointsOf(high.group)[0]);

  assert.ok(blackLuma < greyLuma, `black smoke (${blackLuma.toFixed(3)}) is darker than initial grey (${greyLuma.toFixed(3)})`);
  assert.ok(whiteLuma > greyLuma, `final white smoke (${whiteLuma.toFixed(3)}) is brighter than grey (${greyLuma.toFixed(3)})`);

  // Sinking after 28 s lowers and shrinks the burnt wreck.
  high.update({ status: 'burning', stateSeconds: 32 }, 0.1);
  assert.ok(craft.position.y < PAD.y - 20, 'burning wreck sinks past 28 s');
  assert.ok(craft.scale.x < 1, 'burning wreck shrinks as it sinks');

  // Performance tier still shows minimal flames while burning and never builds DenseSmoke.
  perf.update({ status: 'burning', stateSeconds: 8 }, 0.1);
  assert.equal(pointsOf(perf.group).length, 0);
  const perfFlames = perf.group.getObjectByName('heli-flames-sheets');
  assert.ok(perfFlames instanceof THREE.InstancedMesh);
  assert.equal(perfFlames.count, QUALITY.performance.burning.sheets * 2);

  // Returning to ok restores intact paint and disposes smoke.
  high.update({ status: 'ok' }, 0.1);
  assert.equal(bodyMesh.material, intactMaterial);
  assert.equal(pointsOf(high.group).length, 0);
  assert.equal(flames.visible, false);
});

function viewRotorStopped(view: HelicopterView): boolean {
  return view.rotorSpeed === 0;
}

test('CrashWrecksView draws falling aircraft, jet and heli wrecks, sinking and quality-gated dense smoke', (t) => {
  stubCanvas(t);
  const high = new CrashWrecksView(QUALITY.high);
  const perf = new CrashWrecksView(QUALITY.performance);
  t.after(() => {
    high.dispose();
    perf.dispose();
  });

  const empty: Readonly<Record<AircraftKind, CrashState | null>> = { jet: null, heli: null };
  high.update(empty, 0.1);
  assert.equal(high.group.getObjectByName('jet-wreck')?.visible, false);
  assert.equal(high.group.getObjectByName('heli-wreck')?.visible, false);
  assert.equal(pointsOf(high.group).length, 0);

  const fallingJet: CrashState = {
    kind: 'jet', zone: 'base', phase: 'falling',
    x: 600, z: -500, yaw: 0.8, startX: 1600, startY: 960, startZ: -1200,
    elapsedTicks: 120, fallDurationTicks: 240, warned: true, solid: false,
  };
  const burningHeli: CrashState = {
    kind: 'heli', zone: 'desert', phase: 'burning',
    x: -2800, z: 400, yaw: 1.5, startX: -2000, startY: 660, startZ: 900,
    elapsedTicks: 10 * TICK_RATE, fallDurationTicks: 240, warned: true, solid: true,
  };
  high.update({ jet: fallingJet, heli: burningHeli }, 0.1);
  perf.update({ jet: fallingJet, heli: burningHeli }, 0.1);

  const fallingNode = high.group.getObjectByName('falling-jet');
  const heliWreckNode = high.group.getObjectByName('heli-wreck');
  assert.ok(fallingNode && heliWreckNode);
  assert.equal(fallingNode.visible, true);
  assert.ok(fallingNode.position.y > 400 && fallingNode.position.y < 520, 'falling jet tracks descent height');
  assert.equal(heliWreckNode.visible, true);
  assert.equal(heliWreckNode.position.x, -2800);
  assert.equal(heliWreckNode.position.y, 0);
  assert.equal(pointsOf(high.group).length, 2, 'high tier builds DenseSmoke for both active crashes');
  assert.equal(pointsOf(perf.group).length, 0, 'performance tier builds zero wreck smoke');

  // Impact jet, advance heli to smoking and sinking.
  const burningJet: CrashState = { ...fallingJet, phase: 'burning', elapsedTicks: 2 * TICK_RATE, solid: true };
  const sinkingHeli: CrashState = { ...burningHeli, phase: 'sinking', elapsedTicks: AIRCRAFT_SMOKE_END_TICKS + TICK_RATE, solid: true };
  high.update({ jet: burningJet, heli: sinkingHeli }, 0.1);
  assert.equal(high.group.getObjectByName('jet-wreck')?.visible, true);
  assert.equal(high.group.getObjectByName('falling-jet')?.visible, false);
  assert.ok(heliWreckNode.position.y < -20, 'sinking wreck lowers into the ground');
  assert.equal(pointsOf(high.group).length, 1, 'sinking wreck disposes its DenseSmoke');

  // Smoking phase after fire ends hides flames and keeps white smoke on high.
  const smokingJet: CrashState = { ...burningJet, phase: 'smoking', elapsedTicks: AIRCRAFT_FIRE_TICKS + 2 * TICK_RATE };
  high.update({ jet: smokingJet, heli: null }, 0.1);
  assert.equal(high.group.getObjectByName('jet-wreck-flames')?.visible, false);
  assert.equal(pointsOf(high.group).length, 1);

  high.update(empty, 0.1);
  assert.equal(pointsOf(high.group).length, 0);
});

test('HelicopterView and CrashWrecksView stay within mesh, light, coplanar and disposal budgets', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const heli = new HelicopterView(PAD, QUALITY.high);
  const wrecks = new CrashWrecksView(QUALITY.high);
  parent.add(heli.group, wrecks.group);

  let lights = 0;
  parent.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'helicopter and wrecks add no lights');

  const formatCoplanar = (root: THREE.Object3D): string[] =>
    coplanarFaces(root)
      .filter((hit) => !hit.pulled)
      .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);

  // Check intact helicopter and both grounded wrecks for coplanar faces.
  heli.update({ status: 'ok' }, 0);
  const heliMeshes = meshesOf(heli.group);
  assert.ok(heliMeshes.length <= 10, `helicopter uses <= 10 meshes (got ${heliMeshes.length})`);
  assert.deepEqual(formatCoplanar(heli.group), [], 'no coplanar visible faces on intact helicopter');

  const jetGrounded: CrashState = {
    kind: 'jet', zone: 'base', phase: 'smoking',
    x: 400, z: 0, yaw: 0, startX: 0, startY: 500, startZ: 0,
    elapsedTicks: AIRCRAFT_FIRE_TICKS + TICK_RATE, fallDurationTicks: 240, warned: true, solid: true,
  };
  const heliGrounded: CrashState = {
    kind: 'heli', zone: 'base', phase: 'smoking',
    x: -400, z: 0, yaw: 0, startX: 0, startY: 500, startZ: 0,
    elapsedTicks: AIRCRAFT_FIRE_TICKS + TICK_RATE, fallDurationTicks: 240, warned: true, solid: true,
  };
  wrecks.update({ jet: jetGrounded, heli: heliGrounded }, 0);
  const wreckMeshes = meshesOf(wrecks.group);
  assert.ok(wreckMeshes.length <= 16, `wrecks stay compact (got ${wreckMeshes.length} meshes)`);
  assert.deepEqual(formatCoplanar(wrecks.group), [], 'no coplanar visible faces on jet and helicopter wrecks');

  // Dispose preserves shared markTexture and disposes all owned resources once.
  const sharedMark = markTexture();
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  for (const mesh of [...heliMeshes, ...wreckMeshes]) {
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
  heli.dispose();
  wrecks.dispose();
  assert.equal(heli.group.parent, null);
  assert.equal(wrecks.group.parent, null);
  for (const g of geos) assert.equal(counts.get(g), 1);
  for (const m of mats) assert.equal(counts.get(m), 1);
  for (const tx of texs) assert.equal(counts.get(tx), tx === sharedMark ? 0 : 1);
});

test('HelicopterView and CrashWrecksView work without a DOM document', () => {
  assert.equal(typeof document, 'undefined');
  const heli = new HelicopterView(PAD, QUALITY.performance);
  const wrecks = new CrashWrecksView(QUALITY.performance);
  heli.update({ status: 'ok' }, 0.1);
  wrecks.update({ jet: null, heli: null }, 0.1);
  assert.ok(meshesOf(heli.group).length > 0);
  assert.ok(meshesOf(wrecks.group).length > 0);
  heli.dispose();
  wrecks.dispose();
});
