import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RELOAD_CUE_AT, WEAPON, WEAPONS, reloadCursor } from '@calindra-strike/shared';
import { buildSingleWeapon } from '../src/game/render/weapons3d.ts';
import { reloadMechanism, reloadPose, shellPickupOf } from '../src/game/render/reload-anim.ts';
import { type MagazinePair, poseMagazines, supportHandAt } from '../src/game/render/reload-hands.ts';
import type { ActionClose, ReloadMechanism } from '../src/game/render/reload-style.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

/** The stroke that closes a mechanism's action, or null for the ones that are shut by a cover rather than worked. */
function actionOf(mechanism: ReloadMechanism): ActionClose | null {
  switch (mechanism.kind) {
    case 'magazine': return mechanism.action;
    case 'shells': return mechanism.close;
    case 'belt': return mechanism.rack;
    default: return null;
  }
}

test('every hand a reload style sends to the action has a hold on the gun that wears it', () => {
  for (const def of WEAPONS) {
    const mechanism = reloadMechanism(def.id);
    const action = actionOf(mechanism);
    if (!action) continue;
    const { rig } = buildSingleWeapon(def.id);
    assert.ok(rig.bolt, `${def.tag}: the style works a slide, handle or pump the model does not have`);
    assert.ok(!action.lift || rig.boltLift > 0,
      `${def.tag}: the style raises the handle out of its notch, but the rig gives it no lift`);
    // A gun fed one round at a time is worked at the forend, which is the supporting hand's own grip: the hand rides the
    // pump through `boltPull` and needs no hold of its own.
    if (mechanism.kind === 'shells') continue;
    const hold = action.hand === 'shooting' ? rig.boltGrip : rig.supportBoltGrip;
    assert.ok(hold, `${def.tag}: the ${action.hand} hand is sent to the handle with nowhere on it to hold`);
  }
});

/**
 * How far the supporting hand's glove may be from the magazine it is carrying, in model units (tuning value). The glove is a
 * four-unit box and a magazine is two to three wide, so anything inside this reads as a hand holding it.
 */
const HAND_REACH_UNITS = 5;

/** The magazine's own box, in the magazine's frame, so the hand is measured against the part and not against its pivot. */
function magazineBox(magazine: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  for (const child of magazine.children) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) continue;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (!bounds) continue;
    box.expandByPoint(corner.copy(bounds.min).multiply(mesh.scale).add(mesh.position));
    box.expandByPoint(corner.copy(bounds.max).multiply(mesh.scale).add(mesh.position));
  }
  return box;
}

test('every gun fed by a magazine has a hold on it, so the hand can carry it in', () => {
  for (const def of WEAPONS) {
    const { rig } = buildSingleWeapon(def.id);
    if (!rig.magazine) continue;
    assert.ok(rig.magazineGrip, `${def.tag}: a magazine with no hold would fly into the well on its own`);
  }
});

test('a gun loaded by hand but not from a magazine still reaches for what it loads', () => {
  for (const def of WEAPONS) {
    const mechanism = reloadMechanism(def.id);
    if (mechanism.kind !== 'shells' && mechanism.kind !== 'belt' && mechanism.kind !== 'drum') continue;
    const { rig } = buildSingleWeapon(def.id);
    assert.ok(rig.handTarget.lengthSq() > 0, `${def.tag}: the loading hand has nowhere to go`);
    assert.ok(rig.handTarget.distanceTo(rig.supportGrip) > 1,
      `${def.tag}: the loading hand never leaves its rest, so no one sees it load`);
  }
});

test('the supporting hand is on the fresh magazine all the way into the well', () => {
  const glove = new THREE.Vector3();
  const pickup = new THREE.Vector3();
  const nearest = new THREE.Vector3();
  for (const def of WEAPONS) {
    const timing = def.reloadTiming;
    const mechanism = reloadMechanism(def.id);
    if (!timing || timing.kind !== 'magazine' || mechanism.kind !== 'magazine') continue;
    // The Corvos have a gun in each hand: their magazines arrive with no third hand to carry them.
    if (renderSpec(def.id).dual) continue;
    const model = buildSingleWeapon(def.id);
    const { rig } = model;
    assert.ok(rig.magazine);
    const spare = rig.magazine.clone();
    model.group.add(spare);
    const pair: MagazinePair = {
      magazine: rig.magazine,
      spare,
      rest: rig.magazine.position.clone(),
      pitch: rig.magazine.rotation.x,
      down: rig.magDown,
    };
    const box = magazineBox(spare);
    pickup.set(...(shellPickupOf(def.id) ?? [0, 0, 0]));

    // The hand closes on the fresh magazine while the gun is still open, and holds it all the way to the seating cue.
    const seated = timing.outTicks + timing.inTicks * RELOAD_CUE_AT.in;
    let closed = -1;
    for (let tick = 0; tick <= seated; tick++) {
      const pose = reloadPose(reloadCursor(timing, tick, 0), def.id);
      if (!pose.spareVisible || pose.hand < 0.9) continue;
      if (closed < 0) closed = tick;
      poseMagazines(pair, pose, 0);
      supportHandAt(rig, pose, spare, pickup, glove);
      // The glove in the magazine's own frame, then the closest point of the magazine to it.
      const local = spare.worldToLocal(glove.clone());
      box.clampPoint(local, nearest);
      assert.ok(local.distanceTo(nearest) <= HAND_REACH_UNITS,
        `${def.tag}: the hand is ${local.distanceTo(nearest).toFixed(1)} units off the magazine at tick ${tick}`);
    }
    assert.ok(closed >= 0, `${def.tag}: the hand never takes hold of the fresh magazine`);
    assert.ok(closed <= timing.outTicks,
      `${def.tag}: the hand only takes the magazine ${closed - timing.outTicks} ticks after it starts into the well`);
  }
});

/**
 * The machine gun is the one gun whose reload is worked in two places: the ammunition box it carries in, and the feed tray and
 * cover above it. The glove must be on whichever of the two is moving, so nothing opens, lays itself down or shuts by itself.
 */
test('the machine gun works its cover and belt with the glove on them, not on the ammunition box', () => {
  const def = WEAPONS[WEAPON.LMG];
  const timing = def.reloadTiming;
  const mechanism = reloadMechanism(def.id);
  assert.ok(timing?.kind === 'magazine' && mechanism.kind === 'belt');
  const model = buildSingleWeapon(def.id, 12);
  const { rig } = model;
  assert.ok(rig.magazine && rig.magazineGrip);
  const spare = rig.magazine.clone();
  model.group.add(spare);
  const pair: MagazinePair = {
    magazine: rig.magazine,
    spare,
    rest: rig.magazine.position.clone(),
    pitch: rig.magazine.rotation.x,
    down: rig.magDown,
  };
  const glove = new THREE.Vector3();
  const onBox = new THREE.Vector3();
  const { outTicks, inTicks } = timing;
  const box = rig.magazine;
  const grip = rig.magazineGrip;

  /** Where the glove and the box's own hold stand at one moment, both in the gun's units. */
  const at = (phase: 'out' | 'in', t: number) => {
    const pose = reloadPose({ phase, t, shell: 0 }, def.id);
    poseMagazines(pair, pose, 0);
    const carried = pose.spareVisible ? spare : box;
    supportHandAt(rig, pose, carried, new THREE.Vector3(), glove);
    onBox.copy(grip).applyQuaternion(carried.quaternion).add(carried.position);
    return { pose, feed: glove.distanceTo(rig.handTarget), box: glove.distanceTo(onBox) };
  };

  for (const [phase, t, what] of [
    ['out', mechanism.coverOpens[1], 'the cover is swung open'],
    ['out', mechanism.beltLifts[1], 'the belt comes off the tray'],
    ['out', mechanism.beltSwingsOut[1], 'the belt is swung clear'],
    ['in', mechanism.beltLays[1], 'the belt is laid back on the tray'],
    ['in', 1, 'the cover is slapped shut'],
  ] as const) {
    const { feed, box } = at(phase, t);
    assert.ok(feed < box, `${what}: the glove is ${feed.toFixed(1)} from the feed but ${box.toFixed(1)} from the box`);
  }

  // While the empty box falls away the hand is already at the feed, so it never rides the box down.
  const falling = at('out', RELOAD_CUE_AT.out + 0.1);
  assert.ok(falling.pose.magDrop > 0 && falling.feed < falling.box, 'the glove does not follow the empty box down');

  // It is on the fresh box from the moment it appears until the box clacks home.
  const carrying = at('in', RELOAD_CUE_AT.in * 0.5);
  assert.ok(carrying.box < carrying.feed, 'the fresh box is carried in by hand');

  // And it leaves the shut cover for the charging handle, which never runs on its own.
  const racking = reloadPose(reloadCursor(timing, outTicks + inTicks + timing.boltTicks * 0.5, 0), def.id);
  assert.ok(racking.boltPull > 0.5 && racking.supportBolt > 0.9 && racking.hand > 0.9, 'a hand runs the charging handle');
});
