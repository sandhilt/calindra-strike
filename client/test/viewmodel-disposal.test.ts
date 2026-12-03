import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STANCE, WEAPON, weaponDef } from '@calindra-strike/shared';
import * as THREE from 'three';
import { ViewModel, type ViewPose } from '../src/game/render/viewmodel.ts';
import { buildWeapon } from '../src/game/render/weapons3d.ts';

type Resource = THREE.BufferGeometry | THREE.Material | THREE.Texture;

function resources(root: THREE.Object3D): Set<Resource> {
  const found = new Set<Resource>();
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) found.add(object.geometry);
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      found.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) found.add(value);
      }
    }
  });
  return found;
}

function stubCanvas(t: TestContext): void {
  const noop = () => {};
  const context = {
    translate: noop, createRadialGradient: () => ({ addColorStop: noop }),
    rotate: noop, beginPath: noop, moveTo: noop, lineTo: noop, fill: noop, arc: noop,
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));
}

test('viewmodel swaps release owned resources once and preserve shared resources', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  const selections = [
    [WEAPON.RIFLE, 'standard'],
    [WEAPON.HAMMER, 'standard'],
    [WEAPON.RIFLE, 'standard'],
    [WEAPON.MGL, 'standard'],
    [WEAPON.MGL, 'carrapeta'],
    [WEAPON.LMG, 'standard'],
  ] as const;
  const shared = new Set(selections.flatMap(([id, skin]) => {
    const first = resources(buildWeapon(id, 1, skin).group);
    const second = resources(buildWeapon(id, 1, skin).group);
    return [...first].filter((resource) => second.has(resource));
  }));
  const events = new Map<Resource, number>();
  const observe = (resource: Resource) => {
    if (events.has(resource)) return;
    events.set(resource, 0);
    resource.addEventListener('dispose', () => events.set(resource, (events.get(resource) ?? 0) + 1));
  };

  let previous = new Set<Resource>();
  let expectedGeometryEvents = 0;
  for (const [id, skin] of selections) {
    view.setWeapon(id, skin);
    const current = resources(view.scene);
    for (const resource of current) observe(resource);
    for (const resource of previous) {
      if (!shared.has(resource) && !current.has(resource) && resource instanceof THREE.BufferGeometry) {
        expectedGeometryEvents++;
      }
    }
    previous = current;
  }

  const geometryEvents = [...events].filter(([resource]) => resource instanceof THREE.BufferGeometry)
    .reduce((sum, [, count]) => sum + count, 0);
  t.diagnostic(`Swap geometry disposal events: ${geometryEvents}/${expectedGeometryEvents}`);
  assert.equal(geometryEvents, expectedGeometryEvents);
  for (const [resource, count] of events) {
    assert.equal(count, shared.has(resource) || previous.has(resource) ? 0 : 1, `${resource.uuid}`);
  }

  view.setQuality('performance');
  view.setWeapon(WEAPON.LMG);
  const rebuilt = resources(view.scene);
  assert.ok([...previous].some((resource) => !rebuilt.has(resource)));
  for (const resource of rebuilt) observe(resource);
  for (const resource of previous) {
    assert.equal(events.get(resource), shared.has(resource) || rebuilt.has(resource) ? 0 : 1, resource.uuid);
  }

  view.dispose();
  assert.equal(resources(view.scene).size, 0);
  for (const [resource, count] of events) {
    assert.equal(count, shared.has(resource) ? 0 : 1, resource.uuid);
  }
});

const idle: ViewPose = {
  speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, firing: false, onGround: true,
  dt: 1 / 60, lookDX: 0, lookDY: 0, reloadElapsed: -1, reloadShells: 0, deployFrac: -1, aim: 0, hidden: false,
};

test('switching guns drops the old jam pose and starts a fresh catch on a jammed gun', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  const fresh = new ViewModel('#ffffff', 'high');
  t.after(() => { view.dispose(); fresh.dispose(); });
  const pose = (v: ViewModel, jammed: boolean) => {
    v.update({ ...idle, jammed });
    return [v['holder'].position.toArray(), v['kickGroup'].position.toArray(), v['kickGroup'].rotation.toArray()];
  };

  for (const nextJammed of [false, true]) {
    view.setWeapon(WEAPON.RIFLE);
    for (let i = 0; i < 30; i++) pose(view, true);
    view.setWeapon(WEAPON.PISTOL);
    fresh.setWeapon(WEAPON.RIFLE);
    fresh.setWeapon(WEAPON.PISTOL);
    for (let i = 0; i < 6; i++) assert.deepEqual(pose(view, nextJammed), pose(fresh, nextJammed));
  }
});

test('the AWP support hand tracks the spare magazine through seating and returns during the bolt phase', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  t.after(() => view.dispose());
  view.setWeapon(WEAPON.SNIPER);
  const timing = weaponDef(WEAPON.SNIPER).reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const hand = view['leftHand'];
  const magazine = view['spareMagazine'];
  assert.ok(hand && magazine);

  const gripAt = (reloadElapsed: number) => {
    view.update({ ...idle, reloadElapsed });
    assert.ok(magazine.visible);
    return hand.position.clone().add(view['handRest']).sub(magazine.position).applyQuaternion(magazine.quaternion.clone().invert());
  };
  const rising = gripAt(timing.outTicks);
  const seated = gripAt(timing.outTicks + 0.75 * timing.inTicks);
  assert.ok(rising.distanceTo(seated) < 1e-9, 'the glove holds the same point on the moving magazine');
  gripAt(timing.outTicks + timing.inTicks + 0.95 * timing.boltTicks);
  assert.equal(hand.position.length(), 0);
});

test('an aimed muzzle effect lands where the gun is drawn, not at the hip', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  t.after(() => view.dispose());
  const world = new THREE.PerspectiveCamera(74, 1.6, 0.5, 12000);
  world.updateMatrixWorld(true);
  const screenX = (aim: number) => {
    view.setWeapon(WEAPON.PISTOL);
    for (let i = 0; i < 90; i++) view.update({ ...idle, aim });
    const spot = view.pointInWorld(view.muzzleWorld(new THREE.Vector3()), world, 30);
    return spot.clone().project(world).x;
  };
  const hip = screenX(0);
  const aimed = screenX(1);
  t.diagnostic(`muzzle on screen, x of -1..1: hip ${hip.toFixed(3)}, aimed ${aimed.toFixed(3)}`);
  assert.ok(hip > 0.05, 'the hip muzzle sits right of the middle');
  assert.ok(Math.abs(aimed) < Math.abs(hip) / 2, 'aimed, the muzzle comes toward the middle with the gun');
});
