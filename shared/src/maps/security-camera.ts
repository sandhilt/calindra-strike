/**
 * Security cameras on the Shopping Valhalla pillars: a camera sweeps back and forth and a red light on its housing
 * comes on while a person stands in its view. The rules here are pure and tuning values only, so the map's tests and
 * the client's drawing read the same numbers. A camera is a look only (not solid, not on the wire); the light is drawn
 * from what each client sees, never sent.
 */

/** How long one full sweep takes (seconds, tuning value). Cameras run on the server clock, so every screen sees the same pose. */
export const CAMERA_SWEEP_PERIOD_SECONDS = 16;
/** How far the lens points down from level (radians, tuning value): the cameras hang above head height. */
export const CAMERA_TILT_RADIANS = 0.32;
/** Half the angle of the view cone around the lens axis (radians, tuning value). */
export const CAMERA_VIEW_HALF_ANGLE_RADIANS = 0.5;
/** How far a camera sees (units, tuning value). */
export const CAMERA_REACH_UNITS = 560;
/** The light stays on this long after the last frame that saw someone, so a person crossing the view gives one steady flash (seconds, tuning value). */
export const CAMERA_LIGHT_HOLD_SECONDS = 0.6;
/** Where on a person the camera aims, over their feet (units): the chest, as a bot's sight does. */
export const CAMERA_TARGET_HEIGHT_UNITS = 44;

/**
 * The drawn housing's footprint around the camera's pivot, in its own frame, where the lens looks along -z (units). The
 * bracket reaches `CAMERA_ARM_UNITS` back to the wall, so the pivot stands that far off the face it hangs on.
 */
export const CAMERA_ARM_UNITS = 10;
export const CAMERA_FRONT_UNITS = 19;
export const CAMERA_BACK_UNITS = 4;
export const CAMERA_HALF_WIDTH_UNITS = 4;
/** The housing's vertical extent around the pivot: down, then up, including the pan head (units). */
export const CAMERA_BELOW_UNITS = 9;
export const CAMERA_ABOVE_UNITS = 6;

export interface SecurityCameraPlacement {
  x: number;
  z: number;
  /** The lens's resting heading: it looks along (-sin yaw, -cos yaw), as every prop faces local -z at yaw 0. */
  yaw: number;
  /** Half the sweep either side of the resting heading (radians). */
  sweep: number;
}

/** A start point in the sweep for each camera, from where it hangs, so two cameras never turn in step. Between 0 and 1. */
export function cameraPhase(x: number, z: number): number {
  const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/** The lens heading at `seconds` of the server clock: a smooth sweep through the resting heading. */
export function cameraHeading(camera: SecurityCameraPlacement, seconds: number): number {
  const turns = seconds / CAMERA_SWEEP_PERIOD_SECONDS + cameraPhase(camera.x, camera.z);
  return camera.yaw + camera.sweep * Math.sin(turns * 2 * Math.PI);
}

/**
 * Whether `person` (their feet, and `aim`, the height of the body above them that the camera looks at: the standing chest unless given) falls inside the cone a camera at (x, y, z) shows at `heading`. This is the view only;
 * the caller checks that no wall is in the way.
 */
export function cameraSees(x: number, y: number, z: number, heading: number, person: { x: number; y: number; z: number; aim?: number }): boolean {
  const dx = person.x - x;
  const dy = person.y + (person.aim ?? CAMERA_TARGET_HEIGHT_UNITS) - y;
  const dz = person.z - z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance > CAMERA_REACH_UNITS) return false;
  if (distance < 1) return true;
  const level = Math.cos(CAMERA_TILT_RADIANS);
  const axisX = -Math.sin(heading) * level;
  const axisY = -Math.sin(CAMERA_TILT_RADIANS);
  const axisZ = -Math.cos(heading) * level;
  const along = (dx * axisX + dy * axisY + dz * axisZ) / distance;
  return along >= Math.cos(CAMERA_VIEW_HALF_ANGLE_RADIANS);
}
