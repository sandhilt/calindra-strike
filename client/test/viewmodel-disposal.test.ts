import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STANCE, WEAPON, RELOAD_CUE_AT, weaponDef } from '@calindra-strike/shared';
import * as THREE from 'three';
import { ViewModel, type ViewPose } from '../src/game/render/viewmodel.ts';
import { Avatar } from '../src/game/render/avatar.ts';
import { buildWeapon, SHARED_WEAPON_RESOURCES } from '../src/game/render/weapons3d.ts';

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
    roundRect: noop, fillText: noop, fillRect: noop, measureText: () => ({ width: 20 }),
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
    [WEAPON.CORVOS, 'standard'],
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
  const magazine = view['magazine']?.spare;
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

test('Corvos alternate independent kicks, flash anchors and slides', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  t.after(() => view.dispose());
  view.setWeapon(WEAPON.CORVOS);
  const pistols = view['model']?.pistols;
  assert.ok(pistols);
  const [right, left] = pistols;
  view.fire(false);
  view.update(idle);
  assert.equal(view['flash'].parent, right.rig.muzzle);
  assert.ok(right.group.position.z > left.group.position.z);
  assert.ok(right.rig.bolt && left.rig.bolt);
  assert.ok(right.rig.bolt.position.z > left.rig.bolt.position.z);
  view.update({ ...idle, dt: 0.2 });
  view.fire(false);
  view.update(idle);
  assert.equal(view['flash'].parent, left.rig.muzzle);
  assert.ok(left.group.position.z > right.group.position.z);
  assert.ok(left.rig.bolt.position.z > right.rig.bolt.position.z);
  assert.deepEqual(view.muzzleWorld(new THREE.Vector3()), left.rig.muzzle.getWorldPosition(new THREE.Vector3()));
  assert.equal(view.ejectionSide(), -1);
  view.fire(false);
  assert.equal(view['flash'].parent, right.rig.muzzle);

  view.update({ ...idle, rounds: { mag: 0, capacity: 30 } });
  assert.deepEqual(right.rig.bolt.position, right.rig.boltPull);
  assert.deepEqual(left.rig.bolt.position, left.rig.boltPull);
});

test('Corvos magazines exchange in order and ADS raises the centre of the pair', (t) => {
  stubCanvas(t);
  const view = new ViewModel('#ffffff', 'high');
  t.after(() => view.dispose());
  view.setWeapon(WEAPON.CORVOS);
  const pistols = view['pistols'];
  const timing = weaponDef(WEAPON.CORVOS).reloadTiming;
  assert.ok(pistols && timing?.kind === 'magazine');
  const [right, left] = pistols;
  assert.ok(right.magazine && left.magazine);
  // The left gun first: each gun's exchange is its own half of the reload, at double speed.
  const half = (timing.outTicks + timing.inTicks + timing.boltTicks) / 2;
  const released = Math.floor((timing.outTicks * RELOAD_CUE_AT.out) / 2) + 2;
  view.update({ ...idle, reloadElapsed: released });
  assert.ok(left.magazine.magazine.position.y < left.magazine.rest.y || !left.magazine.magazine.visible);
  assert.deepEqual(right.magazine.magazine.position, right.magazine.rest);
  view.update({ ...idle, reloadElapsed: Math.ceil(half) + released });
  assert.ok(right.magazine.magazine.position.y < right.magazine.rest.y || !right.magazine.magazine.visible);
  view.update({ ...idle, aim: 1 });
  assert.equal(right.magazine.magazine.visible, true);
  assert.equal(left.magazine.magazine.visible, true);
  const midpoint = () => right.group.getWorldPosition(new THREE.Vector3())
    .lerp(left.group.getWorldPosition(new THREE.Vector3()), 0.5);
  assert.ok(Math.abs(midpoint().x) < 1e-9);
  const aimedY = midpoint().y;
  view.update(idle);
  assert.ok(aimedY > midpoint().y);
});

test('the avatar holds Corvos on separate arms and alternates world muzzle positions', (t) => {
  stubCanvas(t);
  const avatar = new Avatar('Corvos', '#ffffff');
  t.after(() => avatar.dispose());
  avatar.setWeapon(WEAPON.CORVOS);
  const pistols = avatar['weapon']?.pistols;
  assert.ok(pistols);
  assert.equal(pistols[1].group.parent, avatar['supportArm']);
  assert.equal(avatar.kick(WEAPON.CORVOS), 0);
  const right = avatar.muzzleWorld(new THREE.Vector3());
  assert.equal(avatar.kick(WEAPON.CORVOS), 1);
  const left = avatar.muzzleWorld(new THREE.Vector3());
  assert.ok(left.x < right.x);
  avatar.setWeapon(WEAPON.PISTOL);
  assert.equal(pistols[1].group.parent, null);
  assert.equal(avatar.kick(WEAPON.PISTOL), undefined);
});

test('avatar swaps and teardown dispose owned weapon geometry once and preserve shared geometry', (t) => {
  stubCanvas(t);
  const avatar = new Avatar('Berserker', '#ffffff');
  const events = new Map<Resource, number>();
  const equipBerserker = () => {
    avatar.setWeapon(WEAPON.BERSERKER);
    const weapon = avatar['weapon'];
    assert.ok(weapon);
    const geometry = [...resources(weapon.group)].filter((resource) => resource instanceof THREE.BufferGeometry);
    for (const resource of geometry) {
      if (events.has(resource)) continue;
      events.set(resource, 0);
      resource.addEventListener('dispose', () => events.set(resource, (events.get(resource) ?? 0) + 1));
    }
    assert.ok(geometry.some((resource) => !SHARED_WEAPON_RESOURCES.has(resource)));
    return geometry;
  };
  const assertDisposed = (geometry: Resource[]) => {
    for (const resource of geometry) {
      assert.equal(events.get(resource), SHARED_WEAPON_RESOURCES.has(resource) ? 0 : 1);
    }
  };

  const outgoing = equipBerserker();
  avatar.setWeapon(WEAPON.PISTOL);
  assertDisposed(outgoing);
  const final = equipBerserker();
  avatar.dispose();
  assertDisposed(final);
  assertDisposed(outgoing);
});

test('a corpse keeps the weapon geometry it shares with the avatar until its one release', (t) => {
  stubCanvas(t);
  const avatar = new Avatar('Berserker', '#ffffff');
  avatar.setWeapon(WEAPON.BERSERKER);
  const weapon = avatar['weapon'];
  assert.ok(weapon);
  const owned = [...resources(weapon.group)].filter(
    (resource): resource is THREE.BufferGeometry => resource instanceof THREE.BufferGeometry && !SHARED_WEAPON_RESOURCES.has(resource),
  );
  assert.ok(owned.length > 0);
  const events = new Map<THREE.BufferGeometry, number>();
  for (const geometry of owned) {
    events.set(geometry, 0);
    geometry.addEventListener('dispose', () => events.set(geometry, (events.get(geometry) ?? 0) + 1));
  }
  const corpse = avatar.corpse();
  avatar.setWeapon(WEAPON.PISTOL);
  for (const geometry of owned) assert.equal(events.get(geometry), 0);
  corpse.releaseWeapon();
  corpse.releaseWeapon();
  for (const geometry of owned) assert.equal(events.get(geometry), 1);
});
