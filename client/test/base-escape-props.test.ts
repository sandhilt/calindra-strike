import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import * as THREE from 'three';
import {
  CODE_RED_ALARM_TICKS,
  CODE_RED_COOLDOWN_TICKS,
  initialCodeRedState,
  type CodeRedPostDef,
  type CodeRedState,
} from '@calindra-strike/shared';
import {
  PART_KINDS,
  startSupplies,
  type PartSpots,
  type SupplyState,
} from '@calindra-strike/shared';
import {
  SATELLITE_SWEEP_TICKS,
  dropSatellite,
  initialSatelliteState,
  type SatelliteState,
} from '@calindra-strike/shared';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { EscapePropsView, type EscapePropsPlaces } from '../src/game/render/base-escape-props.ts';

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

const CODE_RED_POSTS: readonly CodeRedPostDef[] = [
  { id: 'bunker', x: -170, y: 0, z: 120 },
  { id: 'reator', x: 1751.8, y: 0, z: 280 },
  { id: 'laboratorio', x: -1751.8, y: 0, z: -280 },
];

const PLACES: EscapePropsPlaces = {
  satellite: { x: -540, y: 0, z: 240 },
  codeRedPosts: CODE_RED_POSTS,
  fuelTanks: [
    { x: 1500, y: 0, z: -620 },
    { x: -1500, y: 0, z: 620 },
  ],
};

const SPOTS: PartSpots = {
  pa: [{ x: 2184, y: 0, z: 20 }],
  bateria: [{ x: -1480, y: 0, z: -1130 }],
  mangueira: [{ x: -2200, y: 0, z: -30 }],
  vela: [{ x: -740, y: -640, z: 456 }],
};

test('satellite dish droops when down, sweeps axis 1 in yaw and axis 2 in pitch, and drives LED colour', (t) => {
  stubCanvas(t);
  const view = new EscapePropsView({ satellite: PLACES.satellite });
  t.after(() => view.dispose());

  const head = view.group.getObjectByName('satellite-head');
  const led = view.group.getObjectByName('satellite-led');
  assert.ok(head && led instanceof THREE.Mesh && led.material instanceof THREE.MeshBasicMaterial);

  const okSat = initialSatelliteState(() => 0.5);
  view.update({ satellite: okSat }, 0.1);
  const okTilt = head.rotation.x;
  assert.equal(head.rotation.y, 0);
  assert.ok(led.material.color.g > 0.7 && led.material.color.r < 0.3, 'operational satellite LED is green');

  const downSat = dropSatellite(okSat, 'storm').state;
  view.update({ satellite: downSat }, 0.1);
  assert.ok(head.rotation.x > okTilt + 0.5, 'down satellite dish droops visibly');
  assert.ok(led.material.color.r > 0.7 && led.material.color.g < 0.2, 'down satellite LED turns red');

  // Axis 1 alignment sweeps yaw while holding drooping pitch, LED turns amber.
  const axis1: SatelliteState = { ...downSat, aligningBy: 'p1', axis: 1, phaseTicks: Math.round(SATELLITE_SWEEP_TICKS * 0.25) };
  view.update({ satellite: axis1 }, 0.1);
  assert.ok(head.rotation.y > 0.2, 'axis 1 sweeps dish yaw');
  assert.ok(led.material.color.r > 0.8 && led.material.color.g > 0.35 && led.material.color.b < 0.05, 'aligning LED is amber');

  // Axis 2 alignment returns yaw to 0 and sweeps pitch.
  const axis2: SatelliteState = { ...axis1, axis: 2, phaseTicks: Math.round(SATELLITE_SWEEP_TICKS * 0.25) };
  view.update({ satellite: axis2 }, 0.1);
  assert.equal(head.rotation.y, 0, 'axis 2 holds yaw steady');
  assert.ok(head.rotation.x > okTilt + 0.2 && head.rotation.x < okTilt + 0.5, 'axis 2 sweeps dish pitch');
});

test('Code Red posts pulse when ready, depress and flash during alarm, and dim when locked or cooling', (t) => {
  stubCanvas(t);
  const view = new EscapePropsView({ codeRedPosts: CODE_RED_POSTS });
  t.after(() => view.dispose());

  const bunker = view.group.getObjectByName('code-red-post-bunker');
  assert.ok(bunker);
  const knob = bunker.getObjectByName('code-red-knob');
  assert.ok(knob instanceof THREE.Mesh && knob.material instanceof THREE.MeshBasicMaterial);

  const idle = initialCodeRedState();
  // Locked before first zombie: dim red knob, unpressed.
  view.update({ codeRed: idle, firstZombieRisen: false }, 0);
  const lockedHex = knob.material.color.getHex();
  const upY = knob.position.y;

  // Unlocked and ready: brighter pulsing red knob.
  view.update({ codeRed: idle, firstZombieRisen: true }, 0.35);
  assert.notEqual(knob.material.color.getHex(), lockedHex);
  assert.ok(knob.material.color.r > 0.4, 'ready button glows bright red');
  assert.equal(knob.position.y, upY);

  // Just pressed: button depresses and flashes during alarm.
  const justPressed: CodeRedState = {
    cooldownTicks: CODE_RED_COOLDOWN_TICKS - 5,
    alarmTicks: CODE_RED_ALARM_TICKS - 5,
    lastPostId: 'bunker',
    lastActorId: 'p1',
    lastTick: 100,
  };
  view.update({ codeRed: justPressed, firstZombieRisen: true }, 0.05);
  assert.ok(knob.position.y < upY - 1, 'pressed button depresses');

  // After alarm ends while still on cooldown: button returns up and dims.
  const cooling: CodeRedState = { ...justPressed, cooldownTicks: 1000, alarmTicks: 0 };
  view.update({ codeRed: cooling, firstZombieRisen: true }, 0.1);
  assert.equal(knob.position.y, upY, 'button springs back up');
  assert.equal(knob.material.color.getHex(), lockedHex, 'cooling post dims after alarm ends');
});

test('spare parts and dropped fuel cans appear at floor coordinates, hide when carried and sit flush on y = 0', (t) => {
  stubCanvas(t);
  const view = new EscapePropsView({});
  t.after(() => view.dispose());

  // Start hidden before supplies are provided.
  for (const kind of PART_KINDS) {
    assert.equal(view.group.getObjectByName(`part-${kind}`)?.visible, false);
  }
  assert.equal(view.group.getObjectByName('fuel-can-0')?.visible, false);

  const dealt = startSupplies(SPOTS, () => 0);
  const withCans: SupplyState = {
    ...dealt,
    parts: { ...dealt.parts, bateria: { kind: 'carried', by: 'p1' } },
    cans: [
      { id: 0, holder: { kind: 'carried', by: 'p1' } },
      { id: 1, holder: { kind: 'floor', at: { x: 240, y: 0, z: -180 } } },
      { id: 2, holder: { kind: 'floor', at: { x: -320, y: 176, z: 90 } } },
    ],
  };
  view.update({ supplies: withCans }, 0.05);

  assert.equal(view.group.getObjectByName('part-bateria')?.visible, false, 'carried part is hidden');
  const paNode = view.group.getObjectByName('part-pa');
  assert.ok(paNode && paNode.visible);
  assert.equal(paNode.position.x, 2184);
  assert.equal(paNode.position.z, 20);

  const can0 = view.group.getObjectByName('fuel-can-0');
  const can1 = view.group.getObjectByName('fuel-can-1');
  const can2 = view.group.getObjectByName('fuel-can-2');
  assert.ok(can0 && can1 && can2);
  assert.equal(can0.visible, true);
  assert.equal(can0.position.x, 240);
  assert.equal(can0.position.z, -180);
  assert.equal(can1.visible, true);
  assert.equal(can1.position.y, 176);
  assert.equal(can2.visible, false, 'unused pooled cans stay hidden');

  // Verify every spare part and jerry can sits grounded cleanly on its floor (min.y == 0).
  const allOnFloor: SupplyState = {
    ...dealt,
    cans: [{ id: 1, holder: { kind: 'floor', at: { x: 0, y: 0, z: 0 } } }],
  };
  view.update({ supplies: allOnFloor }, 0);
  view.group.updateMatrixWorld(true);
  for (const kind of PART_KINDS) {
    const node = view.group.getObjectByName(`part-${kind}`);
    assert.ok(node);
    const box = new THREE.Box3().setFromObject(node);
    const floorY = SPOTS[kind][0].y;
    assert.ok(Math.abs(box.min.y - floorY) < 0.05, `${kind} rests flush on floor y=${floorY} (min.y=${box.min.y.toFixed(3)})`);
  }
  const canBox = new THREE.Box3().setFromObject(can0);
  assert.ok(Math.abs(canBox.min.y) < 0.05, `fuel can rests flush on y=0 (min.y=${canBox.min.y.toFixed(3)})`);
});

test('EscapePropsView meets mesh, sharing, light, coplanar and disposal budgets across every prop', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const view = new EscapePropsView(PLACES);
  parent.add(view.group);

  // Place every single prop visibly on distinct spots so coplanarFaces checks all of them at once.
  const supplies: SupplyState = {
    ...startSupplies({
      pa: [{ x: 300, y: 0, z: 400 }],
      bateria: [{ x: 500, y: 0, z: 400 }],
      mangueira: [{ x: 700, y: 0, z: 400 }],
      vela: [{ x: 900, y: 0, z: 400 }],
    }, () => 0),
    cans: [{ id: 0, holder: { kind: 'floor', at: { x: 1100, y: 0, z: 400 } } }],
  };
  view.update({
    satellite: initialSatelliteState(() => 0.5),
    codeRed: initialCodeRedState(),
    firstZombieRisen: true,
    supplies,
  }, 0.1);

  let lights = 0;
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'escape props add no lights');

  const meshes = meshesOf(view.group);
  const uniqueGeos = new Set(meshes.map((m) => m.geometry));
  assert.ok(meshes.length <= 36, `all escape props stay compact (got ${meshes.length} meshes)`);
  assert.ok(uniqueGeos.size < meshes.length, `repeated props share geometry (${uniqueGeos.size} unique for ${meshes.length} meshes)`);

  // Each spare part collapses into a single merged mesh.
  for (const kind of PART_KINDS) {
    const node = view.group.getObjectByName(`part-${kind}`);
    assert.ok(node);
    assert.equal(meshesOf(node).length, 1, `part ${kind} is merged into 1 mesh`);
  }

  const hits = coplanarFaces(view.group)
    .filter((hit) => !hit.pulled)
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(hits, [], 'no coplanar visible faces across dish, Code Red posts, tanks, can and spare parts');

  // Verify dispose frees every geometry, material and texture once and is idempotent.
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

test('EscapePropsView works without a DOM document and disposes cleanly', () => {
  assert.equal(typeof document, 'undefined');
  const view = new EscapePropsView(PLACES);
  view.update({
    satellite: initialSatelliteState(() => 0.5),
    codeRed: initialCodeRedState(),
    firstZombieRisen: true,
    supplies: startSupplies(SPOTS, () => 0),
  }, 0.1);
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
