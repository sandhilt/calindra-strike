import type { EscapeView, Vec3 } from '@calindra-strike/shared';
import { helicopterPoseOf } from '../render/base-escape-scene.ts';
import { HELI_PARKED_YAW_RAD } from '../render/base-helicopter.ts';
import type { Pose } from '../spectate/camera.ts';

/** Chase distance and height over the pad's level of the helicopter, and the height on it the camera looks at (tuning values, units). */
const BACK_UNITS = 260;
const HEIGHT_UNITS = 185;
const LOOK_AT_UNITS = 60;

/** The chase camera of a survivor aboard: behind the departing helicopter, looking at it, at the climb the scene draws. */
export function escapeRideCameraPose(view: EscapeView, pad: Vec3, nowTicks: number): Pose | null {
  if (view.helicopter.phase !== 'departed') return null;
  const at = helicopterPoseOf(view, pad, nowTicks).position ?? pad;
  return {
    x: at.x + Math.sin(HELI_PARKED_YAW_RAD) * BACK_UNITS,
    y: at.y + HEIGHT_UNITS,
    z: at.z + Math.cos(HELI_PARKED_YAW_RAD) * BACK_UNITS,
    yaw: HELI_PARKED_YAW_RAD,
    pitch: -Math.atan2(HEIGHT_UNITS - LOOK_AT_UNITS, BACK_UNITS),
  };
}
