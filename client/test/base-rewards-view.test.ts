import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { BOON_KINDS, readRewards, type RewardRows } from '@calindra-strike/shared';
import { BASE_REWARDS as places } from '../../shared/src/maps/base/rewards.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { REWARD_CHOICES, parseReward, rewardCamera, rewardPicture } from '../src/debug/scenario-rewards.ts';
import { opensScenario, scenarioStartOf, viewerRequest } from '../src/debug/weapon-debug.ts';
import { RewardsView } from '../src/game/render/base-rewards.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { SHARED_WEAPON_RESOURCES } from '../src/game/render/weapons3d.ts';
import { installFakeDocument } from './fake-document.ts';

installFakeDocument();

const frame = 1 / 60;
const decode = (rows: RewardRows) => readRewards(rows, places);
const near = places.nooks[0];

function drawn(view: RewardsView): string[] {
  const names: string[] = [];
  view.group.traverseVisible((node) => {
    if (node instanceof THREE.Mesh || node instanceof THREE.Points) names.push(node.name);
  });
  return names;
}

function instance(view: RewardsView, name: string, index = 0): THREE.Matrix4 {
  const mesh = view.group.getObjectByName(name);
  assert.ok(mesh instanceof THREE.InstancedMesh && mesh.visible && mesh.count > index, name);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return matrix;
}

test('each locker displays its own gun when available and keeps its open doors during restock', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  for (const [i, locker] of places.lockers.entries()) {
    const gun = `reward-gun-${i}-${locker.weapon}`;
    view.update(decode({}), frame, locker.at);
    assert.equal(drawn(view).includes(gun), !!locker.barracks);
    view.update(decode({ a: 1 }), frame, locker.at);
    assert.ok(drawn(view).includes(gun));
    view.update(decode({ a: 1, l: [[i, 1]] }), frame, locker.at);
    assert.ok(!drawn(view).includes(gun));
    assert.ok(drawn(view).includes(locker.barracks ? 'reward-lockers' : 'reward-board'));
  }
});

test('a dark closed cache replaces each ready kit, ammunition box and cold case', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  for (const [i, { kind, at }] of places.caches.entries()) {
    const name = `reward-cache-${kind}-${i}`;
    for (const rows of [{}, { a: 1, c: [[i, 1]] }, { a: 1 }] as const) {
      const state = decode(rows);
      const ready = (state.active || kind === 'kit') && !state.caches[i];
      view.update(state, frame, at);
      assert.equal(drawn(view).includes(name), ready);
      assert.equal(drawn(view).includes('reward-closed-' + i), !ready);
    }
  }
});

test('only the current find shows at its nook and its glow fades around 300 units', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  for (const [i, kind] of BOON_KINDS.entries()) {
    const state = decode({ a: 1, f: [i, i, 120] });
    const at = places.nooks[i];
    const name = kind === 'dog' ? 'reward-dog-body' : 'reward-find-' + kind;
    for (const reach of [300, 400, 1401]) {
      view.update(state, frame, { ...at, x: at.x + reach });
      assert.equal(drawn(view).includes(name), reach <= 1400);
      assert.equal(drawn(view).includes('reward-find-glow'), reach === 300);
      assert.equal(drawn(view).includes('reward-find-ring'), reach === 300);
    }
    view.update(decode({ a: 1 }), frame, at);
    assert.ok(!drawn(view).includes(name));
  }
});

test('reactor items follow the floor rows, including a dropped sample, and disappear in transit', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  const floor = decode({ a: 1, h: [32, 0], i: [[0, 0, 0, 0], [1, 45, 0, 0], [2, 90, 0, 0]] });
  const eye = { x: 0, y: 62, z: 0 };
  view.update(floor, frame, eye);
  for (const [i, item] of ['boron', 'reagent', 'sample'].entries()) {
    const obj = view.group.getObjectByName('reward-' + item);
    assert.ok(obj?.visible);
    assert.deepEqual(obj.position.toArray(), [i * 45, 0, 0]);
    assert.equal(new THREE.Box3().setFromObject(obj).min.y, 0);
  }
  view.update(decode({ h: [32, 0], i: [[0, 1], [2, 2]] }), frame, eye);
  assert.deepEqual(drawn(view), []);
});

test('both vessels stand on the preview kerb and the core has a hot centre and six alternating rods', (t) => {
  const view = new RewardsView(places, QUALITY.performance);
  t.after(() => view.dispose());
  view.update(decode({}), 0, places.core);
  for (const station of ['core', 'tank'] as const) {
    const vessel = view.group.getObjectByName('reward-' + station);
    assert.ok(vessel instanceof THREE.Mesh);
    assert.deepEqual({ ...vessel.position }, places[station]);
    vessel.geometry.computeBoundingBox();
    assert.deepEqual(vessel.geometry.boundingBox.min.toArray(), [-84, 0, -96]);
    assert.deepEqual(vessel.geometry.boundingBox.max.toArray(), [84, 150, 96]);
  }
  const fuel = view.group.getObjectByName('reward-core-glow');
  assert.ok(fuel instanceof THREE.Mesh && fuel.material.vertexColors);
  const { position, color, normal } = fuel.geometry.attributes;
  const centres = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    if (normal.getY(i) !== 1) continue;
    const x = position.getX(i);
    const z = position.getZ(i);
    const radius = Math.hypot(x, z);
    if (radius > 0.001 && Math.abs(radius - 26) > 0.001) continue;
    centres.set([Math.round(x), position.getY(i), Math.round(z)].join(), new THREE.Color().fromBufferAttribute(color, i).getHex());
  }
  assert.equal(centres.size, 7);
  assert.equal(centres.get('0,121,0'), 0xd8f8ff);
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3;
    const point = [Math.round(26 * Math.cos(angle)), 120, Math.round(26 * Math.sin(angle))];
    assert.equal(centres.get(point.join()), i % 2 ? 0xd8f8ff : 0x6ae0ff);
  }
});

test('the calm core stays blue even with residual heat, rods withdraw and the specimen wakes when hot', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  const calm = decode({ r: [35, 0] });
  const hot = decode({ h: [90, 0] });
  view.update(calm, 0, places.core);
  const rods = view.group.getObjectByName('reward-rods');
  const light = view.group.getObjectByName('reward-core-glow');
  assert.ok(rods?.visible && light instanceof THREE.Mesh);
  const blue = light.material.color.clone();
  assert.ok(blue.b > blue.r);
  const low = rods.position.y;
  view.update(calm, 0.3, places.core);
  assert.ok(blue.equals(light.material.color));
  view.update(hot, 0.3, places.core);
  assert.ok(rods.position.y > low && light.material.color.r > light.material.color.b);
  const raised = rods.position.y;
  view.update(hot, 0.2, places.core);
  assert.notEqual(rods.position.y, raised);
  assert.ok(rods.position.y >= low + 0.9 * 11 && rods.position.y <= low + 0.9 * 21);
  assert.equal(light.parent, rods);
  for (const heat of [22, 53, 75, 78, 99]) {
    view.update(decode({ h: [heat, 0] }), 0, places.core);
    assert.equal(coplanarFaces(view.group).length, 0, 'rod clearance at ' + heat);
  }
  // The specimen drifts in the tank whether calm or hot: its body moves with the scene clock.
  const drift = (state: typeof calm) => {
    view.update({ ...state, seconds: 0 }, 0, places.tank);
    const specimen = view.group.getObjectByName('reward-specimen');
    const body = specimen?.getObjectByName('reward-specimen-body');
    assert.ok(specimen?.visible && body && drawn(view).includes('reward-tank'));
    const start = body.position.clone();
    view.update(state, 0.2, places.tank);
    return start.distanceTo(body.position);
  };
  assert.ok(drift(calm) > 0 && drift(hot) > 0);
});

test('the creature of the round is built only while the tank is in range, and a new round swaps it', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  const far = { ...places.tank, y: 1800 };
  assert.equal(decode({ s: 4 }).specimen, 4);
  view.update(decode({ s: 4 }), frame, far);
  assert.equal(view.group.getObjectByName('reward-creature'), undefined);
  view.update(decode({ s: 4 }), frame, places.tank);
  const first = view.group.getObjectByName('reward-creature');
  assert.ok(first instanceof THREE.SkinnedMesh);
  view.update(decode({ s: 4 }), frame, places.tank);
  assert.equal(view.group.getObjectByName('reward-creature'), first);
  view.update(decode({ s: 9 }), frame, places.tank);
  assert.notEqual(view.group.getObjectByName('reward-creature'), first);
  assert.equal(view.group.getObjectByName('reward-creature')?.parent?.name, 'reward-specimen-body');
});

test('the patient mask chooses exact beds on each side, only the infirmary sheet rises', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  const state = decode({ p: (1 << 2) | (1 << 4) });
  for (const i of [2, 4]) {
    const { at, ward } = places.beds[i];
    view.update(state, 0, at);
    const start = instance(view, 'reward-patients');
    assert.equal(start.elements[12], at.x);
    assert.equal(start.elements[13], ward === 'infirmary' ? 26 : 34);
    view.update(state, 0.5, at);
    assert.equal(start.equals(instance(view, 'reward-patients')), ward === 'morgue');
    view.update(decode({}), frame, at);
    assert.ok(!drawn(view).includes('reward-patients'));
  }
});

test('dogs blend by owner across reordered snapshots, snap between floors and leave cleanly', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  const eye = { x: 0, y: 60, z: 0 };
  const name = 'reward-dog-body';
  view.update(decode({ d: [[4, 10, 0, 0, 120], [5, 200, 0, 0, 75]] }), frame, eye);
  assert.equal(instance(view, name).elements[12], 10);
  const next = decode({ d: [[5, 200, 0, 0, 69], [4, 40, 0, 0, 114]] });
  view.update(next, frame, eye);
  const x = instance(view, name, 1).elements[12];
  assert.ok(x > 10 && x < 40);
  assert.equal(instance(view, name).elements[12], 200);
  view.update(next, 0, eye);
  assert.equal(instance(view, name, 1).elements[12], x);
  view.update(decode({ d: [[4, 40, -200, 0, 108]] }), frame, eye);
  assert.equal(instance(view, name).elements[13], -200);
  view.update(decode({}), frame, eye);
  assert.ok(!drawn(view).includes(name));
});

test('every reward URL opens its preview on the base, including a paused first frame', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  assert.equal(parseReward(null), null);
  assert.equal(parseReward('dragon'), null);
  for (const { v } of REWARD_CHOICES) {
    const request = viewerRequest('?viewer&reward=' + v);
    assert.ok(opensScenario(request));
    assert.deepEqual(scenarioStartOf(request), { map: 'base', reward: v, specimen: 0 });
    if (v === 'none') continue;
    const eye = rewardCamera(v, places);
    assert.ok(eye);
    view.update(rewardPicture(v, places, 0), 0, eye);
    assert.ok(drawn(view).length, v);
    // A creature's own pieces are the approved model's business, and move on their bones; the room round it is checked.
    const hits = coplanarFaces(view.group).filter((h) => h.a.name !== 'sandbox-creature').map((h) => [h.a.name, h.b.name, h.at]);
    assert.deepEqual(hits, [], v);
  }
});

test('whole rooms stay within 26 visible draws, with no distant draws or lights and no performance layers', (t) => {
  const state = decode({
    a: 1, p: 255, f: [3, 0, 45], h: [78, 0], d: [[1, -1200, 0, -450, 120], [2, -1100, 0, -420, 100]],
    i: [[0, -1200, 0, -400], [1, -1200, 0, -400], [2, -1200, 0, -400]],
  });
  for (const tier of QUALITY_TIERS) {
    const view = new RewardsView(places, QUALITY[tier]);
    t.after(() => view.dispose());
    for (const [name, radius, height, parent] of [
      ['reward-core-glass', 54, 98, 'reward-core'], ['reward-coolant', 39, 86, 'reward-rods'],
    ] as const) {
      const layer = view.group.getObjectByName(name);
      if (tier === 'performance') assert.equal(layer, undefined);
      else {
        assert.ok(layer instanceof THREE.Mesh && layer.material.transparent && !layer.material.depthWrite);
        assert.equal(layer.geometry.parameters.radiusTop, radius);
        assert.equal(layer.geometry.parameters.height, height);
        assert.equal(layer.position.y, 78);
        assert.equal(layer.parent?.name, parent);
      }
    }
    view.group.traverse((node) => {
      assert.ok(!(node instanceof THREE.Light));
      if (!(node instanceof THREE.Mesh || node instanceof THREE.Points)) return;
      assert.ok(!Array.isArray(node.material));
      if (tier === 'performance') assert.equal(node.material.transparent, false, node.name);
      assert.ok(Array.from(node.geometry.attributes.position.array).every(Number.isFinite));
    });
    for (const at of [places.core, places.tank, near, { x: -1140, y: 0, z: -480 }, ...places.lockers.map((l) => l.at)]) {
      view.update(state, frame, at);
      const count = drawn(view).length;
      // The 26th is the glow of the agitated creature, on high and low only.
      assert.ok(count > 0 && count <= (QUALITY[tier].tankHaloShells ? 26 : 25), tier + ' ' + count);
      assert.equal(drawn(view).includes('reward-glass'), tier !== 'performance' && drawn(view).includes('reward-tank'));
    }
    view.update(state, frame, { ...near, y: 1800 });
    assert.deepEqual(drawn(view), []);
  }
});

test('quality changes drop all transparent layers, disposal frees owned resources once and preserves shared guns', () => {
  const scene = new THREE.Scene();
  const view = new RewardsView(places);
  scene.add(view.group);
  type Resource = THREE.Material | THREE.BufferGeometry | THREE.Texture | THREE.InstancedMesh;
  const calls = new Map<Resource, number>();
  function watch(resource: Resource) {
    if (calls.has(resource)) return;
    calls.set(resource, 0);
    const onDispose = () => calls.set(resource, (calls.get(resource) ?? 0) + 1);
    if (resource instanceof THREE.InstancedMesh) resource.addEventListener('dispose', onDispose);
    else resource.addEventListener('dispose', onDispose);
  }
  function collect() {
    view.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh || node instanceof THREE.Points)) return;
      if (node instanceof THREE.InstancedMesh) watch(node);
      watch(node.geometry);
      watch(node.material);
      for (const value of Object.values(node.material)) if (value instanceof THREE.Texture) watch(value);
    });
  }
  collect();
  const glass = view.group.getObjectByName('reward-glass');
  const halo = view.group.getObjectByName('reward-find-glow');
  assert.ok(glass instanceof THREE.Mesh && halo instanceof THREE.Points);
  view.setQuality(QUALITY.performance);
  assert.equal(view.group.getObjectByName('reward-core-glass'), undefined);
  assert.equal(view.group.getObjectByName('reward-coolant'), undefined);
  assert.equal(calls.get(glass.geometry), 1);
  assert.equal(calls.get(halo.material.map), 1);
  assert.equal(view.group.getObjectByName('reward-find-glow'), undefined);
  view.setQuality(QUALITY.low);
  collect();
  view.dispose();
  view.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(view.group.children.length, 0);
  for (const [resource, count] of calls) {
    assert.ok(resource instanceof THREE.InstancedMesh || !SHARED_WEAPON_RESOURCES.has(resource));
    assert.equal(count, 1, String(resource.type));
  }
});

test('the armoury board stays while any of its guns shows', (t) => {
  const view = new RewardsView(places);
  t.after(() => view.dispose());
  const armoury = places.lockers.filter((locker) => !locker.barracks);
  const { x, y } = armoury[0].at;
  const ends = [Math.min(...armoury.map(({ at }) => at.z)), Math.max(...armoury.map(({ at }) => at.z))];
  let some = 0;
  for (let z = ends[0] - 1300; z <= ends[1] + 1300; z += 20) {
    view.update(decode({ a: 1 }), frame, { x, y, z });
    const names = drawn(view);
    const guns = places.lockers.filter((locker, i) => !locker.barracks && names.includes(`reward-gun-${i}-${locker.weapon}`)).length;
    assert.equal(names.includes('reward-board'), guns > 0, `z ${z}, ${guns} guns`);
    if (guns > 0 && guns < armoury.length) some++;
  }
  assert.ok(some > 0, 'some eyes see only part of the guns');
});
