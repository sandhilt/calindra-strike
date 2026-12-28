import * as THREE from 'three';

/** Vertical field of view of the viewmodel camera, in degrees (`ViewModel.camera`). */
const VIEW_FOV_DEG = 58;
/** Half the view's height per unit of depth: the lower edge of the view is at y = -EDGE_PER_DEPTH * depth. */
const EDGE_PER_DEPTH = Math.tan(THREE.MathUtils.degToRad(VIEW_FOV_DEG / 2));
/** How far in front of the eye the elbow anchors sit, in view units (tuning value). */
export const ELBOW_DEPTH_UNITS = 30;
/** How far below the lower edge an elbow sits, as a multiple of the edge height at its depth (tuning value). */
const ELBOW_BELOW_EDGE = 1.25;
/** How far to the side an elbow sits, as a fraction of its depth (tuning value). */
const ELBOW_SIDE = 0.5;
/** Width of a forearm once the reload has anchored it, as a share of its built width (tuning value): about the glove's own width, so it does not poke out of it. */
export const ANCHORED_SLEEVE_WIDTH = 0.92;
/** A reload turn of this much (about 2 degrees, tuning value) anchors the forearm fully, so a rolled gun never drags it into the view. */
const ANCHOR_TURN_RAD = 0.04;

/** Y of the lower edge of the view at `depth` units in front of the eye. */
export function lowerEdgeY(depth: number): number {
  return -EDGE_PER_DEPTH * depth;
}

/**
 * The view-space elbow of a forearm, in camera units (x right, y up, the eye looks down -z). `side` is +1 for the arm on the right of
 * the view and -1 for the left; the caller passes the handedness with it. The elbow sits below the lower edge, so the forearm always
 * runs out of the frame.
 */
export function elbowInView(side: 1 | -1, out: THREE.Vector3): THREE.Vector3 {
  return out.set(side * ELBOW_SIDE * ELBOW_DEPTH_UNITS, lowerEdgeY(ELBOW_DEPTH_UNITS * ELBOW_BELOW_EDGE), -ELBOW_DEPTH_UNITS);
}

/**
 * How far a reload has turned its gun from rest, in radians: the tilt's roll (`rollPerTilt`, what a full tilt rolls by) plus the
 * whole-gun track turns. Counted in magnitude, so a turn back to rest also brings the forearm back to the view.
 */
export function reloadTurn(pose: { readonly tilt: number; readonly gunPitch: number; readonly gunYaw: number; readonly gunRoll: number }, rollPerTilt: number): number {
  return Math.abs(pose.tilt) * rollPerTilt + Math.abs(pose.gunPitch) + Math.abs(pose.gunYaw) + Math.abs(pose.gunRoll);
}

/** How far a forearm follows the view for a reload turn of `turnRad`: 0 at rest (so nothing moves outside a reload), 1 once the gun has turned enough. */
export function armShare(turnRad: number): number {
  return THREE.MathUtils.clamp(turnRad / ANCHOR_TURN_RAD, 0, 1);
}

/** A sleeve as the viewmodel builds it: its rigid pose inside the group that holds its glove. */
export interface SleeveRest {
  readonly position: THREE.Vector3;
  readonly quaternion: THREE.Quaternion;
  readonly depth: number;
  /** The box's built cross-section (its x and y scale). Without it the box is one unit thick. */
  readonly width?: number;
  readonly height?: number;
}

/** The channels of a sleeve box the pose writes: where it sits, which way it points and its scale (length and cross-section). */
export interface SleeveTarget {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  scale: THREE.Vector3;
}

const UP_Z = new THREE.Vector3(0, 0, 1);
const MIDDLE = new THREE.Vector3();
const DIRECTION = new THREE.Vector3();
const ANCHORED = new THREE.Quaternion();

/**
 * Writes a sleeve's pose for a reload that has turned the gun by `share` (0..1). At 0 it is the rest pose, copied exactly. At 1 the box
 * runs from the wrist to the elbow, its centre between them and its length the distance between them. Between, each channel blends.
 * `wrist` and `elbow` are in the sleeve's own parent frame. The box keeps the cross-section it was built with (`rest.width`, `rest.height`). Pure, and it allocates nothing.
 */
export function sleevePose(wrist: THREE.Vector3, elbow: THREE.Vector3, share: number, rest: SleeveRest, out: SleeveTarget): void {
  const s = THREE.MathUtils.clamp(share, 0, 1);
  const { width = 1, height = 1 } = rest;
  if (s === 0) {
    out.position.copy(rest.position);
    out.quaternion.copy(rest.quaternion);
    out.scale.set(width, height, rest.depth);
    return;
  }
  DIRECTION.subVectors(elbow, wrist);
  const length = DIRECTION.length();
  if (length === 0) {
    out.position.copy(rest.position);
    out.quaternion.copy(rest.quaternion);
    out.scale.set(width, height, rest.depth);
    return;
  }
  DIRECTION.divideScalar(length);
  ANCHORED.setFromUnitVectors(UP_Z, DIRECTION);
  MIDDLE.addVectors(wrist, elbow).multiplyScalar(0.5);
  out.position.lerpVectors(rest.position, MIDDLE, s);
  out.quaternion.copy(rest.quaternion).slerp(ANCHORED, s);
  const thickness = THREE.MathUtils.lerp(1, ANCHORED_SLEEVE_WIDTH, s);
  out.scale.set(width * thickness, height * thickness, THREE.MathUtils.lerp(rest.depth, length, s));
}
