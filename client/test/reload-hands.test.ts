import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RELOAD_CUE_AT, WEAPON, WEAPONS, reloadCursor, reloadTotalTicks } from '@calindra-strike/shared';
import { buildSingleWeapon, poseFeed } from '../src/game/render/weapons3d.ts';
import { reloadMechanism, reloadPose, shellPickupOf } from '../src/game/render/reload-anim.ts';
import { MAG_FALL_UNITS, type MagazinePair, gunHandOnSpare, poseClip, poseMagazines, poseShellPair, supportHandAt } from '../src/game/render/reload-hands.ts';
import { reachedPath } from '../src/game/render/belt-anim.ts';
import { SPARE_APPEARS_DELAY, type ActionClose, type ReloadMechanism } from '../src/game/render/reload-style.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';
import type { ReloadRig } from '../src/game/render/weapons3d.ts';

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
  const part = new THREE.Box3();
  magazine.updateWorldMatrix(true, true);
  const toMagazine = magazine.matrixWorld.clone().invert();
  // Meshes may sit in groups of their own (a clamped pair), so each is brought into the magazine's frame.
  magazine.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    if (bounds) box.union(part.copy(bounds).applyMatrix4(mesh.matrixWorld).applyMatrix4(toMagazine));
  });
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
    // A clip-fed gun keeps its magazine: the next test holds its glove to the clip instead.
    if (renderSpec(def.id).dual || mechanism.release === 'stays') continue;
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
      supportHandAt(rig, pose, pair, pickup, glove);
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

test('a clip-fed gun keeps its magazine in, with the glove at the clip while the thumb pushes the rounds', () => {
  const def = WEAPONS[WEAPON.ULLR];
  const timing = def.reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const { rig } = buildSingleWeapon(def.id);
  assert.ok(rig.clip && rig.clipRest && rig.clipRounds && rig.clipThumb);
  const glove = new THREE.Vector3();
  let pushed = 0;
  for (let frame = 0; frame <= 20; frame++) {
    const pose = reloadPose({ phase: 'in', t: 0.15 + 0.6 * frame / 20, shell: 0 }, def.id);
    assert.equal(pose.magGone, false);
    assert.equal(pose.spareVisible, false);
    poseClip(rig, pose);
    supportHandAt(rig, pose, null, new THREE.Vector3(), glove);
    assert.ok(rig.clip.visible, 'the clip stays on the action');
    assert.ok(glove.distanceTo(rig.clip.position) <= 9, 'the glove is at the end of the clip');
    pushed = pose.clipPush;
  }
  assert.equal(pushed, 1, 'the rounds are home on the in cue');
});

test('a pair of shells goes home in order, with the fingers leaving with the rear one', () => {
  const { rig } = buildSingleWeapon(WEAPON.TEMPESTADE);
  assert.ok(rig.shellPair && rig.shellFingers);
  const [front, rear] = rig.shellPair;
  const at = (shell: number, t: number) => {
    const pose = reloadPose({ phase: 'shell', t, shell }, WEAPON.TEMPESTADE, 7);
    poseShellPair(rig, pose);
    return [front.visible, rear.visible];
  };
  assert.deepEqual(at(0, 0.7), [true, true], 'two shells are held at the port');
  assert.deepEqual(at(1, 0.2), [false, true], 'the front one is home first');
  assert.deepEqual(at(1, 0.99), [false, false]);
  assert.deepEqual(at(6, 0.2), [false, true], 'an odd last shell comes alone');
});

/**
 * The machine gun is the one gun whose reload is worked in two places: the ammunition box it carries in, and the feed tray and
 * cover above it. The glove must be on whichever of the two is moving, so nothing opens, lays itself down or shuts by itself.
 */
test('a Corvo grip hand closes on the fresh magazine it carries, and a gun with no hold names none', () => {
  const spare = new THREE.Object3D();
  spare.position.set(0, -4, 0.5);
  const magazines = { magazine: spare, spare, rest: new THREE.Vector3(), pitch: 0, down: new THREE.Vector3(0, -1, 0) } as MagazinePair;
  const held = gunHandOnSpare({ magazineGrip: new THREE.Vector3(-0.8, -1.4, 0) } as unknown as ReloadRig, magazines, new THREE.Vector3());
  assert.deepEqual(held?.toArray(), [-0.8, -5.4, 0.5], 'the hold is the magazine\'s own point, in the gun\'s frame');
  assert.equal(gunHandOnSpare({} as unknown as ReloadRig, magazines, new THREE.Vector3()), null);
});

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
  const onCover = new THREE.Vector3();
  const { outTicks, inTicks } = timing;
  const box = rig.magazine;
  const grip = rig.magazineGrip;
  const cover = rig.cover;
  const coverHandle = rig.coverHandle;
  assert.ok(cover && coverHandle, 'the machine gun offers the hand a hold on its feed cover');

  /** Where the glove stands at one moment, and how far it is from each part that could be moving, in the gun's units. */
  const at = (phase: 'out' | 'in', t: number) => {
    const pose = reloadPose({ phase, t, shell: 0 }, def.id);
    poseMagazines(pair, pose, 0);
    poseFeed(rig, pose, 0, MAG_FALL_UNITS);
    const carried = pose.spareVisible ? spare : box;
    supportHandAt(rig, pose, pair, new THREE.Vector3(), glove);
    onBox.copy(grip).applyQuaternion(carried.quaternion).add(carried.position);
    cover.localToWorld(onCover.copy(coverHandle));
    const fall = rig.magDown.clone().multiplyScalar((pose.magGone ? pose.spareLift : pose.magDrop) * MAG_FALL_UNITS);
    const end = reachedPath(pose.beltLaid, pose.beltClear, fall).at(-1);
    assert.ok(end);
    return {
      pose,
      belt: glove.distanceTo(new THREE.Vector3(end.x, end.y, end.z)),
      cover: glove.distanceTo(onCover),
      box: glove.distanceTo(onBox),
    };
  };

  // Stay with each part throughout its stroke, including the first and last moving frames.
  for (const [phase, [start, stop], part, motion] of [
    ['out', mechanism.coverOpens, 'cover', 'opening the cover'],
    ['out', mechanism.beltLifts, 'belt', 'lifting the belt'],
    ['out', mechanism.beltSwingsOut, 'belt', 'swinging the belt clear'],
    ['in', mechanism.beltSwingsIn, 'belt', 'swinging the belt in'],
    ['in', mechanism.beltLays, 'belt', 'laying the belt'],
    ['in', [mechanism.coverShutsFrom, 1], 'cover', 'closing the cover'],
  ] as const) {
    for (let frame = 0; frame <= 20; frame++) {
      const t = start + (stop - start) * frame / 20;
      const error = at(phase, t)[part];
      assert.ok(error < 1e-6, `${motion} at ${t.toFixed(3)}: the glove is ${error.toFixed(3)} units off the ${part}`);
    }
  }

  // While the empty box falls away the hand is already at the feed, so it never rides the box down.
  const falling = at('out', RELOAD_CUE_AT.out + 0.1);
  assert.ok(falling.pose.magDrop > 0 && falling.belt < falling.box, 'the glove does not follow the empty box down');

  // It is on the fresh box from the moment it appears until the box clacks home.
  const carrying = at('in', RELOAD_CUE_AT.in * 0.5);
  assert.ok(carrying.box < carrying.belt && carrying.box < carrying.cover, 'the fresh box is carried in by hand');

  // And it leaves the shut cover for the charging handle, which never runs on its own.
  const racking = reloadPose(reloadCursor(timing, outTicks + inTicks + timing.boltTicks * 0.5, 0), def.id);
  assert.ok(racking.boltPull > 0.5 && racking.supportBolt > 0.9 && racking.hand > 0.9, 'a hand runs the charging handle');
});

/**
 * A reload is drawn one tick at a time, so the glove has to travel: what it may never do is leap. A leap is not a speed, it is
 * a discontinuity, so the rule is a ratio against the steps on either side rather than a limit in units: a gun that snatches a
 * magazine fast still reads as one motion, while a target swapped in a single frame does not.
 */
test('the glove never leaps from one frame to the next on any gun fed by a magazine', () => {
  /** A step longer than this many times its neighbours is a teleport, not a hand moving (tuning value). */
  const JUMP_FACTOR = 2.5;
  /** Below this, in model units, the glove is as good as still and a ratio between two steps says nothing (tuning value). */
  const STILL_UNITS = 0.2;
  const glove = new THREE.Vector3();
  const pickup = new THREE.Vector3();
  for (const def of WEAPONS) {
    const timing = def.reloadTiming;
    const mechanism = reloadMechanism(def.id);
    const { kind } = mechanism;
    // The Corvos have a gun in each hand: no glove crosses between them. The launcher is timed like a magazine gun but is
    // loaded round by round into a drum, with nothing for the glove to carry.
    if (!timing || timing.kind !== 'magazine' || renderSpec(def.id).dual) continue;
    if (kind !== 'magazine' && kind !== 'belt') continue;
    const model = buildSingleWeapon(def.id, 10);
    const { rig } = model;
    assert.ok(rig.magazine, `${def.tag}: a gun fed by a magazine has one to show`);
    const spare = rig.magazine.clone();
    model.group.add(spare);
    const pair: MagazinePair = {
      magazine: rig.magazine, spare,
      rest: rig.magazine.position.clone(), pitch: rig.magazine.rotation.x, down: rig.magDown,
    };
    pickup.set(...(shellPickupOf(def.id) ?? [0, 0, 0]));
    const dropRoll = renderSpec(def.id).magazineDropRoll ?? 0.7;
    const at = (tick: number): THREE.Vector3 => {
      const pose = reloadPose(reloadCursor(timing, tick, 0), def.id);
      poseMagazines(pair, pose, dropRoll);
      poseFeed(rig, pose, 0, MAG_FALL_UNITS);
      if (rig.bolt) {
        rig.bolt.position.copy(rig.boltPull).multiplyScalar(pose.boltPull);
        rig.bolt.position.y += rig.boltLift * pose.boltLift;
      }
      return supportHandAt(rig, pose, pair, pickup, glove).clone();
    };
    if (mechanism.kind === 'magazine' && mechanism.release === 'stripped') {
      const cleared = mechanism.clearAt * timing.outTicks;
      const appeared = (mechanism.clearAt + (mechanism.spareDelay ?? SPARE_APPEARS_DELAY)) * timing.outTicks;
      const held = at(cleared - 1e-5);
      for (const tick of [cleared, (cleared + appeared) / 2, appeared - 1e-5, appeared + 1e-5]) {
        const moved = at(tick).distanceTo(held);
        assert.ok(moved < 1e-5, `${def.tag}: glove moved ${moved.toFixed(3)} units at the stripped-magazine handoff`);
      }
    }

    const total = reloadTotalTicks(timing, def.mag);
    const steps: number[] = [];
    let previous = at(0);
    for (let tick = 1; tick <= total; tick++) {
      const now = at(tick);
      steps.push(now.distanceTo(previous));
      previous = now;
    }
    for (let i = 1; i < steps.length - 1; i++) {
      const beside = Math.max(steps[i - 1], steps[i + 1], STILL_UNITS);
      assert.ok(steps[i] <= JUMP_FACTOR * beside,
        `${def.tag}: the glove jumps ${steps[i].toFixed(1)} units at tick ${i + 1} of ${total}, ` +
        `with only ${beside.toFixed(1)} either side`);
    }
  }
});

test('the Trovão glove is on the forend for the entire pump stroke', () => {
  const { rig } = buildSingleWeapon(WEAPON.SHOTGUN);
  assert.ok(rig.bolt);
  const glove = new THREE.Vector3();
  const pickup = new THREE.Vector3();
  const forend = new THREE.Vector3();
  let fullDraw = 0;
  for (let frame = 0; frame <= 100; frame++) {
    const t = frame / 100;
    const pose = reloadPose({ phase: 'pump', t, shell: 0 }, WEAPON.SHOTGUN, 1);
    if (pose.boltPull === 0) continue;
    rig.bolt.position.copy(rig.boltPull).multiplyScalar(pose.boltPull);
    forend.copy(rig.supportGrip).add(rig.bolt.position);
    const error = supportHandAt(rig, pose, null, pickup, glove).distanceTo(forend);
    assert.ok(error < 1e-6, `pump at ${t}: the glove is ${error.toFixed(3)} units off the forend`);
    fullDraw = Math.max(fullDraw, pose.boltPull);
  }
  assert.ok(fullDraw > 0.99, 'the moving forend completes its stroke');
});
