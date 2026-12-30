import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import {
  BARRIER_RULES,
  TICK_RATE,
  barrierOpening,
  getMaps,
  restingBarrier,
  sealBarrier,
  useBarrier,
  type BarrierDef,
  type BarrierState,
  type CardId,
} from '@calindra-strike/shared';
import * as THREE from 'three';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { BarrierView } from '../src/game/render/barriers.ts';
import { markTexture } from '../src/game/render/uniforms.ts';

function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = new Proxy({}, {
    get: (_, key) => key === 'measureText' ? () => ({ width: 20 }) : noop,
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

function lampOf(barrier: THREE.Object3D): THREE.MeshBasicMaterial {
  const found = barrier.getObjectByName('lamp');
  assert.ok(found instanceof THREE.Mesh, 'each barrier has one lamp mesh');
  assert.ok(found.material instanceof THREE.MeshBasicMaterial, 'lamp uses an unlit basic material');
  return found.material;
}

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) found.push(object);
  });
  return found;
}

const SAMPLE_DEFS: readonly BarrierDef[] = [
  { kind: 'panel', name: 'do bunker', x: -168, y: 0, z: -352.8, along: 'x', width: 134.4, height: 112 },
  { kind: 'auto', name: 'do reator', x: 1668.8, y: 0, z: 0, along: 'z', width: 134.4, height: 112 },
  { kind: 'card', name: 'da enfermaria', x: 408.8, y: 0, z: -1646.4, along: 'z', width: 112, height: 112, card: 'red' },
  { kind: 'fire', name: 'do reator', x: 1153.6, y: 0, z: 0, along: 'z', width: 134.4, height: 96 },
  { kind: 'grille', name: 'do subsolo', x: 730.8, y: 0, z: 975.8, along: 'x', width: 60.2, height: 58 },
  { kind: 'gate', name: 'leste', x: 2441.6, y: 0, z: 1120, along: 'z', width: 364, height: 244 },
];

test('sliding door leaves meet when shut, ease mid-travel and part into the wall when open', (t) => {
  stubCanvas(t);
  const door: BarrierDef = { kind: 'panel', name: 'do bunker', x: 100, y: 0, z: -200, along: 'x', width: 134.4, height: 112 };
  const view = new BarrierView([door]);
  t.after(() => view.dispose());

  const root = view.group.children[0];
  const left = root.getObjectByName('leaf-left');
  const right = root.getObjectByName('leaf-right');
  assert.ok(left && right, 'sliding door exposes left and right leaves');

  const shut = restingBarrier(door);
  view.update([shut], 0, true);
  view.group.updateMatrixWorld(true);
  const leftShut = new THREE.Box3().setFromObject(left);
  const rightShut = new THREE.Box3().setFromObject(right);
  assert.ok(Math.abs(leftShut.max.x - door.x) < 1e-4, 'left leaf meets the threshold centre when shut');
  assert.ok(Math.abs(rightShut.min.x - door.x) < 1e-4, 'right leaf meets the threshold centre when shut');

  const opening: BarrierState = { ...shut, open: true, since: 0, from: 0 };
  // Early in travel (25% linear opening), smoothstep eases behind the linear ramp.
  const quarterTick = Math.round((0.25 / BARRIER_RULES.panel.speed) * TICK_RATE);
  const linearFrac = barrierOpening(door, opening, quarterTick);
  view.update([opening], quarterTick, true);
  const expectedTravel = door.width / 2 - 1;
  const actualFrac = right.position.x / expectedTravel;
  assert.ok(actualFrac > 0 && actualFrac < linearFrac, 'leaf travel eases below the linear opening early on');
  assert.equal(left.position.x, -right.position.x, 'leaves part symmetrically');

  const openTick = 2 * TICK_RATE;
  view.update([opening], openTick, true);
  view.group.updateMatrixWorld(true);
  const leftOpen = new THREE.Box3().setFromObject(left);
  const rightOpen = new THREE.Box3().setFromObject(right);
  assert.ok(Math.abs(left.position.x + expectedTravel) < 1e-4, 'left leaf slides into the left wall');
  assert.ok(Math.abs(right.position.x - expectedTravel) < 1e-4, 'right leaf slides into the right wall');
  assert.ok(rightOpen.min.x - leftOpen.max.x >= door.width - 2.1, 'open doorway leaves full clear width');

  // Closing returns the leaves to meeting at the threshold.
  const closing: BarrierState = { ...opening, open: false, since: openTick, from: 1 };
  view.update([closing], openTick + 2 * TICK_RATE, true);
  assert.equal(left.position.x, 0);
  assert.equal(right.position.x, 0);
});

test('a grille swings about 88 degrees on its hinge and a fire shutter rolls up and down', (t) => {
  stubCanvas(t);
  const grille: BarrierDef = { kind: 'grille', name: 'do subsolo', x: 730.8, y: 0, z: 975.8, along: 'x', width: 60.2, height: 58 };
  const fire: BarrierDef = { kind: 'fire', name: 'do reator', x: 1153.6, y: 0, z: 0, along: 'z', width: 134.4, height: 96 };
  const view = new BarrierView([grille, fire]);
  t.after(() => view.dispose());

  const hinge = view.group.children[0].getObjectByName('grille-hinge');
  const shutter = view.group.children[1].getObjectByName('shutter');
  assert.ok(hinge && shutter);

  const restGrille = restingBarrier(grille);
  const restFire = restingBarrier(fire);
  view.update([restGrille, restFire], 0, true);
  assert.equal(hinge.rotation.y, 0, 'grille rests closed');
  assert.ok(Math.abs(shutter.position.y - (fire.height - 4)) < 1e-4, 'fire shutter rests rolled up');

  const openGrille: BarrierState = { ...restGrille, open: true, since: 0, from: 0 };
  const sealedFire = sealBarrier(fire, restFire, true, 0);
  view.update([openGrille, sealedFire], 2 * TICK_RATE, true);
  const swingDeg = (Math.abs(hinge.rotation.y) * 180) / Math.PI;
  assert.ok(swingDeg >= 87 && swingDeg <= 89, `grille swings ~88 deg (got ${swingDeg.toFixed(2)})`);
  assert.equal(shutter.position.y, 0, 'sealed fire shutter rolls down to the floor');
});

test('the lamp follows open, workable, locked (card and sealed) and no power', (t) => {
  stubCanvas(t);
  const panel: BarrierDef = { kind: 'panel', name: 'do bunker', x: 0, y: 0, z: 0, along: 'x', width: 134.4, height: 112 };
  const card: BarrierDef = { kind: 'card', name: 'da enfermaria', x: 200, y: 0, z: 0, along: 'z', width: 112, height: 112, card: 'yellow' };
  const grille: BarrierDef = { kind: 'grille', name: 'do subsolo', x: 400, y: 0, z: 0, along: 'x', width: 60.2, height: 58 };
  const view = new BarrierView([panel, card, grille]);
  t.after(() => view.dispose());

  const panelLamp = lampOf(view.group.children[0]);
  const cardLamp = lampOf(view.group.children[1]);
  const grilleLamp = lampOf(view.group.children[2]);

  const isGreen = (c: THREE.Color) => c.g > 0.7 && c.r < 0.5;
  const isRed = (c: THREE.Color) => c.r > 0.7 && c.g < 0.4;
  const isDark = (c: THREE.Color) => c.r < 0.2 && c.g < 0.2 && c.b < 0.2;

  const states = [restingBarrier(panel), restingBarrier(card), restingBarrier(grille)];
  view.update(states, 0, true);
  assert.ok(isGreen(panelLamp.color), 'shut panel door is able to open -> green');
  assert.ok(isRed(cardLamp.color), 'shut card door is locked -> red');
  assert.ok(isGreen(grilleLamp.color), 'shut grille is able to open -> green');

  // Opening the card door turns its lamp green; sealing the panel door turns its lamp red.
  const openedCard = useBarrier(card, states[1], { x: card.x, y: 0, z: card.z, cards: new Set(['yellow']), inside: false }, true, 10);
  assert.equal(openedCard.kind, 'moved');
  const nextStates: BarrierState[] = [sealBarrier(panel, states[0], true, 10), openedCard.state, states[2]];
  view.update(nextStates, 10, true);
  assert.ok(isRed(panelLamp.color), 'sealed panel door -> red');
  assert.ok(isGreen(cardLamp.color), 'opened card door -> green');

  // Power loss darkens every barrier lamp regardless of open or sealed state.
  view.update(nextStates, 20, false);
  assert.ok(isDark(panelLamp.color), 'sealed door without power -> dark');
  assert.ok(isDark(cardLamp.color), 'open card door without power -> dark');
  assert.ok(isDark(grilleLamp.color), 'grille without power -> dark');

  // Restoring power brings the lamps back.
  view.update(nextStates, 25, true);
  assert.ok(isRed(panelLamp.color));
  assert.ok(isGreen(cardLamp.color));
  assert.ok(isGreen(grilleLamp.color));
});

test('a second update with the same input skips unchanged barriers without mutating transforms or lamps', (t) => {
  stubCanvas(t);
  const view = new BarrierView(SAMPLE_DEFS);
  t.after(() => view.dispose());

  const states = SAMPLE_DEFS.map(restingBarrier);
  view.update(states, 0, true);

  let lampWrites = 0;
  for (const child of view.group.children) {
    const lamp = lampOf(child);
    const originalSetHex = lamp.color.setHex.bind(lamp.color);
    lamp.color.setHex = ((hex: number) => {
      lampWrites++;
      return originalSetHex(hex);
    }) as typeof lamp.color.setHex;
  }

  const snapshot = (): number[] => {
    const values: number[] = [];
    view.group.traverse((object) => {
      values.push(object.position.x, object.position.y, object.position.z, object.rotation.y);
      if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshBasicMaterial) {
        values.push(object.material.color.getHex());
      }
    });
    return values;
  };

  const before = snapshot();
  view.update(states, 0, true);
  assert.equal(lampWrites, 0, 'lamp material is not rewritten when nothing changed');
  assert.deepEqual(snapshot(), before, 'no transform or colour changed on a duplicate update');
});

test('card readers show the exact card colour and sliding doors show the Eitri mark when canvas is available', (t) => {
  stubCanvas(t);
  const cards: readonly [CardId, number][] = [
    ['blue', 0x2f8bff],
    ['red', 0xe8352a],
    ['yellow', 0xe0a800],
    ['master', 0xa35bff],
  ];
  const defs: BarrierDef[] = cards.map(([card], i) => ({
    kind: 'card', name: `porta ${card}`, x: i * 200, y: 0, z: 0, along: 'x', width: 112, height: 112, card,
  }));
  const view = new BarrierView(defs);
  t.after(() => view.dispose());

  cards.forEach(([card, expectedHex], i) => {
    const barrier = view.group.children[i];
    const stripe = barrier.getObjectByName('card-stripe');
    assert.ok(stripe instanceof THREE.Mesh, `${card} door has a card stripe`);
    assert.ok(stripe.material instanceof THREE.MeshBasicMaterial);
    assert.equal(stripe.material.color.getHex(), expectedHex);
    const marks = meshesOf(barrier).filter((m) => m.name === 'eitri-mark');
    assert.equal(marks.length, 2, `${card} door places the Eitri mark on both leaves`);
  });
});

test('dispose frees every geometry and material BarrierView created, without touching the shared Eitri texture', (t) => {
  stubCanvas(t);
  const parent = new THREE.Group();
  const view = new BarrierView(SAMPLE_DEFS);
  parent.add(view.group);

  const sharedMark = markTexture();
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  for (const mesh of meshesOf(view.group)) {
    geometries.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of list) {
      materials.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  }
  assert.ok(geometries.size > 0 && materials.size > 0);

  const counts = new Map<{ dispose(): void }, number>();
  const watch = (resource: THREE.EventDispatcher<{ dispose: Record<string, never> }> & { dispose(): void }) => {
    counts.set(resource, 0);
    resource.addEventListener('dispose', () => counts.set(resource, (counts.get(resource) ?? 0) + 1));
  };
  for (const geo of geometries) watch(geo);
  for (const mat of materials) watch(mat);
  for (const tex of textures) watch(tex);

  view.dispose();
  assert.equal(view.group.parent, null, 'dispose detaches the barrier group');
  for (const geo of geometries) assert.equal(counts.get(geo), 1, 'every geometry disposed once');
  for (const mat of materials) assert.equal(counts.get(mat), 1, 'every material disposed once');
  for (const tex of textures) {
    assert.equal(counts.get(tex), tex === sharedMark ? 0 : 1, 'owned textures disposed once, shared Eitri mark preserved');
  }

  // Calling dispose a second time is a safe no-op.
  view.dispose();
  for (const geo of geometries) assert.equal(counts.get(geo), 1);
  for (const mat of materials) assert.equal(counts.get(mat), 1);
});

test('Base Militar barriers stay within mesh, sharing, shadow, light and z-fighting budgets', (t) => {
  stubCanvas(t);
  const base = getMaps().find((m) => m.id === 'base');
  assert.ok(base, 'Base Militar map exists');
  const defs = base.barriers ?? [];
  assert.ok(defs.length > 0, 'Base Militar defines barriers');
  const view = new BarrierView(defs);
  t.after(() => view.dispose());

  let lights = 0;
  view.group.traverse((object) => {
    if (object instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'barriers add no lights');

  const uniqueGeos = new Set<THREE.BufferGeometry>();
  const leafNames = new Set(['leaf-metal', 'gate-leaf', 'shutter-slats', 'grille-frame', 'grille-louvres']);
  let totalMeshes = 0;
  defs.forEach((def, i) => {
    const meshes = meshesOf(view.group.children[i]);
    totalMeshes += meshes.length;
    const limit = def.kind === 'grille' ? 6 : 12;
    assert.ok(meshes.length <= limit, `${def.kind} has ${meshes.length} meshes (limit ${limit})`);
    for (const mesh of meshes) {
      uniqueGeos.add(mesh.geometry);
      if (mesh.castShadow) assert.ok(leafNames.has(mesh.name), `only leaves cast shadows (found ${mesh.name})`);
    }
  });
  assert.ok(uniqueGeos.size < totalMeshes / 3, `geometries are shared (${uniqueGeos.size} unique for ${totalMeshes} meshes)`);

  // Names, not hits: printing the meshes of a failure takes gigabytes of memory.
  // Check coplanar z-fighting on every kind both shut and open.
  const five = new BarrierView(SAMPLE_DEFS);
  t.after(() => five.dispose());
  const shutStates = SAMPLE_DEFS.map((def): BarrierState => ({ ...restingBarrier(def), open: false, from: 0, since: 0 }));
  five.update(shutStates, 0, true);
  assert.deepEqual(
    coplanarFaces(five.group).filter((hit) => !hit.pulled).map(({ a, b, at }) => [a.name, b.name, at]),
    [],
    'no coplanar visible faces when shut',
  );
  const openStates = SAMPLE_DEFS.map((def): BarrierState => ({ ...restingBarrier(def), open: true, from: 1, since: 0 }));
  five.update(openStates, 0, true);
  assert.deepEqual(
    coplanarFaces(five.group).filter((hit) => !hit.pulled).map(({ a, b, at }) => [a.name, b.name, at]),
    [],
    'no coplanar visible faces when open',
  );
});

test('BarrierView works without a DOM document and still frees every geometry and material it made', () => {
  assert.equal(typeof document, 'undefined');
  const view = new BarrierView(SAMPLE_DEFS);
  const meshes = meshesOf(view.group);
  assert.ok(meshes.length > 0);
  const geos = new Set(meshes.map((m) => m.geometry));
  const mats = new Set(meshes.flatMap((m) => (Array.isArray(m.material) ? m.material : [m.material])));
  let disposed = 0;
  for (const r of [...geos, ...mats]) r.addEventListener('dispose', () => { disposed++; });
  view.dispose();
  assert.equal(disposed, geos.size + mats.size);
});

test('all Base Militar grille leaves clear the visible boxes throughout their swing', (t) => {
  stubCanvas(t);
  const base = getMaps().find((map) => map.id === 'base')!;
  const grilles = base.barriers!.filter((def) => def.kind === 'grille');
  assert.equal(grilles.length, 18);
  const view = new BarrierView(grilles);
  t.after(() => view.dispose());
  const hingeAt = new THREE.Vector3();
  const sweep = new THREE.Box3();
  const rigs = view.group.children.map((root, index) => {
    const def = grilles[index];
    const hinge = root.getObjectByName('grille-hinge');
    assert.ok(hinge);
    const boxes = base.boxes.filter(({ visible, min, max }) => visible
      && min.y < def.y + def.height && max.y > def.y
      && min.x < def.x + 100 && max.x > def.x - 100
      && min.z < def.z + 100 && max.z > def.z - 100);
    return {
      hinge, boxes, angle: 0,
      pieces: meshesOf(root).map((mesh) => ({ mesh, previous: new THREE.Box3(), current: new THREE.Box3() })),
    };
  });

  for (let step = 0; step <= 153; step++) {
    view.update(grilles.map((def) => ({ ...restingBarrier(def), open: true, from: step / 153 })), 0, true);
    view.group.updateMatrixWorld(true);
    for (const [index, rig] of rigs.entries()) {
      const rotation = rig.hinge.rotation.y;
      rig.hinge.getWorldPosition(hingeAt);
      for (const { mesh, previous, current } of rig.pieces) {
        current.setFromObject(mesh, true);
        const radius = Math.hypot(
          Math.max(Math.abs(current.min.x - hingeAt.x), Math.abs(current.max.x - hingeAt.x)),
          Math.max(Math.abs(current.min.z - hingeAt.z), Math.abs(current.max.z - hingeAt.z)),
        );
        // Each vertex arc stays within a sagitta of its chord. Pad the endpoint bounds by that distance.
        const sagitta = radius * (1 - Math.cos((rotation - rig.angle) / 2));
        sweep.copy(previous).union(current).expandByVector(new THREE.Vector3(sagitta, 0, sagitta));
        const hit = rig.boxes.find(({ min, max }) => sweep.max.x > min.x + 0.001 && sweep.min.x < max.x - 0.001
          && sweep.max.y > min.y + 0.001 && sweep.min.y < max.y - 0.001
          && sweep.max.z > min.z + 0.001 && sweep.min.z < max.z - 0.001);
        assert.ok(!hit, `grille ${index} ${mesh.name} at opening ${step}/153 meets ${JSON.stringify(hit)}`);
        previous.copy(current);
      }
      rig.angle = rotation;
    }
  }
  assert.ok(rigs.every(({ angle }) => Math.abs(angle + 1.53) < 1e-9), 'all leaves reach full opening');
  for (let i = 0; i < grilles.length / 2; i++) {
    const a = view.group.children[i].rotation.y;
    const b = view.group.children[i + grilles.length / 2].rotation.y;
    assert.ok(Math.abs(b - a - Math.PI) < 1e-9, 'the hinge and swing mirror together');
  }
});
