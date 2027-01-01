import * as THREE from 'three';

/** Vertical field of view of the viewmodel camera, in degrees (`ViewModel.camera`). */
const VIEW_FOV_DEG = 58;
/** Half the view's height per unit of depth: the lower edge of the view is at y = -EDGE_PER_DEPTH * depth. */
const EDGE_PER_DEPTH = Math.tan(THREE.MathUtils.degToRad(VIEW_FOV_DEG / 2));
/**
 * How far in front of the eye an elbow sits, in view units (tuning value): behind the hands, so a forearm never passes in front of the
 * magazine the other hand is carrying. A wrist farther out than that takes its elbow with it, ELBOW_BEYOND_UNITS past itself.
 */
const ELBOW_DEPTH_UNITS = 30;
const ELBOW_BEYOND_UNITS = 2;
/** How far below the lower edge of the view an elbow sits, at its own depth, in view units (tuning value). */
const ELBOW_BELOW_UNITS = 6;
/** How far to its side an elbow sits, as a fraction of its depth, and how much of the wrist's own sideways place it follows (tuning values). */
const ELBOW_SIDE = 0.45;
const ELBOW_FOLLOW = 0.4;
/**
 * The length of every forearm, in view units (tuning value). One length for good: a forearm is never stretched or shortened to
 * reach, it only swings, and it is long enough that its elbow end is always out of the view.
 */
export const FOREARM_UNITS = 48;
/** A reload turn of this much (about 2 degrees, tuning value) anchors the forearm fully, so a rolled gun never drags it into the view. */
const ANCHOR_TURN_RAD = 0.04;

/** Y of the lower edge of the view at `depth` units in front of the eye. */
export function lowerEdgeY(depth: number): number {
  return -EDGE_PER_DEPTH * depth;
}

/**
 * The height of a hand on the screen, as a share of the half view (0 the crosshair, 1 the top edge): from the knee up its climb
 * is pressed down, and it never passes the ceiling (tuning values). A hand held higher shows so much forearm that the arm reads as
 * longer than the body it belongs to.
 */
export const HAND_KNEE = -0.45;
export const HAND_CEILING = -0.14;

/** How far to lower a hand at height `y` and `depth` in front of the eye so it stays under the ceiling, in view units. 0 below the knee. */
export function handDrop(y: number, depth: number): number {
  const edge = EDGE_PER_DEPTH * depth;
  const over = y / edge - HAND_KNEE;
  if (over <= 0) return 0;
  const room = HAND_CEILING - HAND_KNEE;
  // Eased, so the hand still rises and falls where the reload moves it instead of sliding along a flat limit.
  return (over - room * (1 - Math.exp(-over / room))) * edge;
}

/**
 * The view-space point a forearm aims at, in camera units (x right, y up, the eye looks down -z). `side` is +1 for the arm on the
 * right of the view and -1 for the left (in between while two hands trade places); the caller passes the handedness with it. The point is out to that side, part of the way
 * after the wrist, under it and below the lower edge, and no nearer the eye than the wrist, so the forearm always leaves the frame
 * and never swells over the gun.
 */
export function elbowInView(side: number, out: THREE.Vector3, wrist: Readonly<THREE.Vector3> = AHEAD): THREE.Vector3 {
  const depth = Math.max(ELBOW_DEPTH_UNITS, ELBOW_BEYOND_UNITS - wrist.z);
  // Also under the wrist itself: a hand that has dropped out of the view must not turn its arm back up into it.
  const y = Math.min(lowerEdgeY(depth), wrist.y) - ELBOW_BELOW_UNITS;
  return out.set(wrist.x * ELBOW_FOLLOW + side * ELBOW_SIDE * depth, y, -depth);
}

/** Which way a forearm leaves its wrist seen from outside: out to its own side, down and back to the player, per unit (tuning values). */
const BODY_SIDE = 0.25;
const BODY_BELOW = 0.8;
const BODY_BACK = 1;

/**
 * The elbow of a forearm seen from outside the player: on the body side of its wrist (+z is toward the player), below it and out to
 * its own side. Both arms leave their wrists the same way, so from the side they run alongside each other. Same frame as `elbowInView`.
 */
export function elbowAtBody(side: number, out: THREE.Vector3, wrist: Readonly<THREE.Vector3>): THREE.Vector3 {
  return out.set(side * BODY_SIDE, -BODY_BELOW, BODY_BACK).multiplyScalar(FOREARM_UNITS).add(wrist);
}

/** Who is looking at the arms: where each elbow goes, and whether the gun is moved to stay in that view (`keepInFrame`). */
export interface ArmStance {
  readonly elbow: (side: number, out: THREE.Vector3, wrist: Readonly<THREE.Vector3>) => THREE.Vector3;
  readonly framesView: boolean;
}

export const FIRST_PERSON_ARMS: ArmStance = { elbow: elbowInView, framesView: true };
export const OUTSIDE_ARMS: ArmStance = { elbow: elbowAtBody, framesView: false };

/** A wrist straight ahead, for a caller that has none. */
const AHEAD = new THREE.Vector3(0, 0, -30);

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
const NEAR = new THREE.Vector3();
const DIRECTION = new THREE.Vector3();
const ANCHORED = new THREE.Quaternion();

/**
 * Writes a sleeve's pose for a reload that has turned the gun by `share` (0..1). At 0 it is the rest pose, copied exactly. At 1 the box
 * starts at the wrist and points at the elbow. Between, the wrist end and the direction blend. The box's size never changes.
 * `wrist` and `elbow` are in the sleeve's own parent frame. Pure, and it allocates nothing.
 */
export function sleevePose(wrist: THREE.Vector3, elbow: THREE.Vector3, share: number, rest: SleeveRest, out: SleeveTarget): void {
  const s = THREE.MathUtils.clamp(share, 0, 1);
  const { width = 1, height = 1, depth } = rest;
  out.scale.set(width, height, depth);
  DIRECTION.subVectors(elbow, wrist);
  if (s === 0 || DIRECTION.lengthSq() === 0) {
    out.position.copy(rest.position);
    out.quaternion.copy(rest.quaternion);
    return;
  }
  ANCHORED.setFromUnitVectors(UP_Z, DIRECTION.normalize());
  out.quaternion.copy(rest.quaternion).slerp(ANCHORED, s);
  NEAR.set(0, 0, -depth / 2).applyQuaternion(rest.quaternion).add(rest.position).lerp(wrist, s);
  out.position.set(0, 0, depth / 2).applyQuaternion(out.quaternion).add(NEAR);
}
