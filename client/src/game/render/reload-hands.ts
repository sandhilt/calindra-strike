import * as THREE from 'three';
import { beltEndAt } from './belt-anim.ts';
import type { ReloadPose } from './reload-anim.ts';
import { PAIR_STAGED_UNITS, type ReloadRig } from './weapons3d.ts';

/** Where the magazine the hand is working with stands, in the gun's own frame. */
interface MagazineAt {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
}

/** Model units the empty magazine falls before it leaves the view, and the distance the fresh one is carried over. */
export const MAG_FALL_UNITS = 12;

/** The two magazines a gun shows while it reloads: the empty one in the well and the fresh one the hand carries in. */
export interface MagazinePair {
  magazine: THREE.Object3D;
  spare: THREE.Object3D;
  /** Where the magazine sits when it is seated, and the pitch it sits at. */
  rest: THREE.Vector3;
  pitch: number;
  /** Unit vector along which a magazine leaves the gun. */
  down: THREE.Vector3;
}

/**
 * Moves both magazines for one moment of a reload. Local -x is toward the middle of the view and -z toward the eye on every
 * gun (the left Corvo is the mirrored copy), so `spareSide` and `spareForward` bring the fresh one in from there.
 */
export function poseMagazines(pair: MagazinePair | null, pose: ReloadPose, dropRoll: number): void {
  if (!pair) return;
  const { magazine, spare, rest, pitch, down } = pair;
  magazine.visible = !pose.magGone;
  magazine.position.copy(rest).addScaledVector(down, pose.magDrop * MAG_FALL_UNITS);
  magazine.position.x -= pose.oldX;
  magazine.position.y += pose.oldY;
  magazine.position.z += pose.oldZ;
  magazine.rotation.set(pitch + pose.magPitch + pose.oldRx, pose.oldRy, pose.magDrop * dropRoll + pose.oldRz);
  spare.visible = pose.spareVisible;
  spare.rotation.set(pitch + pose.sparePitch + pose.spareRx, pose.spareRy, pose.spareRz);
  spare.position.copy(rest).addScaledVector(down, pose.spareLift * MAG_FALL_UNITS);
  spare.position.x -= pose.spareSide + pose.spareX;
  spare.position.y += pose.spareY;
  spare.position.z += pose.spareForward + pose.spareZ;
  spare.updateMatrixWorld(true);
}

const TO_BOLT = new THREE.Vector3();
const ON_EMPTY = new THREE.Vector3();
const ON_FEED = new THREE.Vector3();
const ON_COVER = new THREE.Vector3();
const FALLEN = new THREE.Vector3();
const TRACK_HAND = new THREE.Vector3();
const TRACK_CLIP = new THREE.Vector3();

/** How far the glove's thumb travels as it pushes the rounds off a clip (model units, a tuning value). */
const CLIP_PUSH_UNITS = 4.6;
/** How far a shell rises into the receiver as it goes home, and where the front one is held behind the port (model units). */
const PAIR_ENTRY_RISE_UNITS = 3.8;
/** Where the emptied clip flies to from its seat, and how far it tumbles (model units and radians, tuning values). */
const CLIP_FLIGHT = new THREE.Vector3(-2, 9, 6);
const CLIP_TUMBLE_RAD = 4;

/** Seats a stripper clip on its track offset, and shows it while the track says so. */
export function poseClip(rig: ReloadRig, pose: ReloadPose): void {
  if (!rig.clip || !rig.clipRest) return;
  rig.clip.visible = pose.clipShow > 0.5 && pose.clipFling < 0.97;
  rig.clip.position.copy(rig.clipRest).add(TRACK_CLIP.set(pose.clipX, pose.clipY, pose.clipZ)).addScaledVector(CLIP_FLIGHT, pose.clipFling);
  rig.clip.rotation.x = CLIP_TUMBLE_RAD * pose.clipFling;
  if (rig.clipRounds) rig.clipRounds.scale.y = Math.max(0.01, 1 - pose.clipPush);
  if (rig.clipRounds) rig.clipRounds.visible = pose.clipPush < 0.98;
  if (rig.clipThumb) {
    rig.clipThumb.visible = pose.clipFling === 0;
    rig.clipThumb.position.y = -pose.clipPush * CLIP_PUSH_UNITS;
  }
}

/**
 * Slides a held pair forward into the port: the front shell goes first and the rear one takes its place, then follows it. A shell
 * rises into the receiver as it arrives, so it is seen to go in and is gone once home.
 */
export function poseShellPair(rig: ReloadRig, pose: ReloadPose): void {
  if (!rig.shell || !rig.shellPair) return;
  const [front, rear] = rig.shellPair;
  for (const [shell, place, entered] of [[front, 0, pose.shellPush], [rear, 1, pose.shellPush - 1]] as const) {
    const slid = Math.min(place, pose.shellPush);
    const home = Math.min(1, Math.max(0, entered));
    shell.position.set(0, home * home * PAIR_ENTRY_RISE_UNITS, PAIR_STAGED_UNITS + (place - slid - home) * rig.shellStroke);
    shell.visible = home < 1;
  }
  if (rig.shellFingers) {
    rig.shellFingers.position.z = rear.position.z - 0.5;
    rig.shellFingers.visible = rear.visible;
  }
}

/** The hold on a magazine standing where `at` puts it, in the gun's own frame. */
function gripOn(grip: THREE.Vector3, at: MagazineAt, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(grip).applyQuaternion(at.quaternion).add(at.position);
}

/**
 * Where the hand works the feed of a belt-fed gun: on the swinging edge of the cover as `handOnCover` says, otherwise on the
 * tray end of the belt, which travels its own path as the belt is lifted, swung clear and laid back down. Both move, so the
 * glove uses the cover's posed transform and the belt path used by `poseFeed`.
 */
function feedHandAt(rig: ReloadRig, pose: ReloadPose, out: THREE.Vector3): THREE.Vector3 {
  if (!rig.cover || !rig.coverHandle) return out.copy(rig.handTarget);
  ON_COVER.copy(rig.coverHandle).applyQuaternion(rig.cover.quaternion).add(rig.cover.position);
  if (pose.handOnCover === 1) return out.copy(ON_COVER);
  FALLEN.copy(rig.magDown).multiplyScalar((pose.magGone ? pose.spareLift : pose.magDrop) * MAG_FALL_UNITS);
  const end = beltEndAt(pose.beltLaid, pose.beltClear, FALLEN);
  return out.set(end.x, end.y, end.z).lerp(ON_COVER, pose.handOnCover);
}

/**
 * Where the supporting hand's glove goes for one moment of a reload, in the gun's own units: on the magazine or box it is
 * carrying while that moves, on what the gun is fed through as `supportFeed` takes it there (the machine gun's belt end and
 * cover), on the slide or charging handle as `supportBolt` does, and back on `supportGrip` as `hand` falls to zero. A gun
 * with no magazine of its own (the shotguns, the launcher, the revolver) reaches for `handTarget` throughout, the loading
 * port or the open cylinder.
 *
 * Call after posing the magazines, feed and bolt. The empty magazine's last pose is the release point for a stripped reload.
 *
 * Pure, so `client/test/reload-hands.test.ts` can hold every gun to it without WebGL.
 */
export function supportHandAt(
  rig: ReloadRig,
  pose: ReloadPose,
  magazines: MagazinePair | null,
  shellPickup: THREE.Vector3,
  out: THREE.Vector3,
): THREE.Vector3 {
  if (rig.clipRest && rig.clipGrip) {
    out.copy(rig.clipRest).add(rig.clipGrip).add(TRACK_CLIP.set(pose.clipX, pose.clipY, pose.clipZ));
  } else if (magazines && rig.magazineGrip) {
    gripOn(rig.magazineGrip, magazines.spare, out);
    if (pose.spareHand < 1) {
      out.lerp(gripOn(rig.magazineGrip, magazines.magazine, ON_EMPTY), 1 - pose.spareHand);
    }
    if (pose.supportFeed > 0) out.lerp(feedHandAt(rig, pose, ON_FEED), pose.supportFeed);
    if (rig.supportBoltGrip && rig.bolt) {
      out.lerp(TO_BOLT.copy(rig.supportBoltGrip).add(rig.bolt.position), pose.supportBolt);
    }
  } else {
    out.copy(rig.handTarget);
  }
  out.sub(rig.supportGrip).multiplyScalar(pose.hand);
  if (rig.shell && rig.bolt) {
    out.addScaledVector(shellPickup, pose.shellHandLift * pose.hand).addScaledVector(rig.boltPull, pose.boltPull);
    out.z -= pose.shellStroke * rig.shellStroke * pose.hand;
  }
  out.add(rig.supportGrip);
  return out.add(TRACK_HAND.set(pose.supportX, pose.supportY, pose.supportZ));
}

/**
 * Where the glove of a gun that holds its own fresh magazine closes on it, in the gun's own frame: the Corvos give each gun its own
 * hand, so its grip hand takes the magazine it is loading. Null when the rig names no hold (`magazineGrip`).
 */
export function gunHandOnSpare(rig: ReloadRig, magazines: MagazinePair, out: THREE.Vector3): THREE.Vector3 | null {
  if (!rig.magazineGrip) return null;
  return gripOn(rig.magazineGrip, magazines.spare, out);
}

/**
 * The hold the supporting hand takes on a magazine when the weapon's render spec names none: just outside its left face and a
 * little below it, so the glove reads as wrapped round the magazine it is carrying. `box` is the magazine's own, in its frame.
 * Every magazine gets one, so no gun can ship a reload with the magazine flying into the well on its own.
 */
export function defaultMagazineGrip(box: THREE.Box3): THREE.Vector3 {
  return new THREE.Vector3(
    box.min.x - MAGAZINE_GRIP_SIDE_UNITS,
    box.min.y - MAGAZINE_GRIP_DROP_UNITS,
    (box.min.z + box.max.z) / 2,
  );
}

/** How far outside the magazine's left face and below its bottom the default hold sits (model units, tuning values). */
const MAGAZINE_GRIP_SIDE_UNITS = 0.8;
const MAGAZINE_GRIP_DROP_UNITS = 1.4;
