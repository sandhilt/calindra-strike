import * as THREE from 'three';
import type { ReloadPose } from './reload-anim.ts';
import type { ReloadRig } from './weapons3d.ts';

/** Where the magazine the hand is working with stands, in the gun's own frame. */
export interface MagazineAt {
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
  magazine.rotation.x = pitch + pose.magPitch;
  magazine.rotation.z = pose.magDrop * dropRoll;
  spare.visible = pose.spareVisible;
  spare.rotation.x = pitch + pose.sparePitch;
  spare.position.copy(rest).addScaledVector(down, pose.spareLift * MAG_FALL_UNITS);
  spare.position.x -= pose.spareSide;
  spare.position.z += pose.spareForward;
  spare.updateMatrixWorld(true);
}

const TO_BOLT = new THREE.Vector3();

/**
 * Where the supporting hand's glove goes for one moment of a reload, in the gun's own units: on the magazine or box it is
 * carrying while that moves, on what the gun is fed through as `supportFeed` takes it there (the machine gun's tray and
 * cover), on the slide or charging handle as `supportBolt` does, and back on `supportGrip` as `hand` falls to zero. A gun
 * with no magazine of its own (the shotguns, the launcher, the revolver) reaches for `handTarget` throughout, the loading
 * port or the open cylinder.
 *
 * Pure, so `client/test/reload-hands.test.ts` can hold every gun to it without WebGL.
 */
export function supportHandAt(
  rig: ReloadRig,
  pose: ReloadPose,
  magazine: MagazineAt | null,
  shellPickup: THREE.Vector3,
  out: THREE.Vector3,
): THREE.Vector3 {
  if (magazine && rig.magazineGrip) {
    out.copy(rig.magazineGrip).applyQuaternion(magazine.quaternion).add(magazine.position);
    out.lerp(rig.handTarget, pose.supportFeed);
    if (rig.supportBoltGrip && rig.bolt) {
      out.lerp(TO_BOLT.copy(rig.supportBoltGrip).add(rig.bolt.position), pose.supportBolt);
    }
  } else {
    out.copy(rig.handTarget);
  }
  out.sub(rig.supportGrip).multiplyScalar(pose.hand);
  if (rig.shell && rig.bolt) {
    out.addScaledVector(shellPickup, pose.shellHandLift * pose.hand).addScaledVector(rig.boltPull, pose.boltPull);
  }
  return out.add(rig.supportGrip);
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
