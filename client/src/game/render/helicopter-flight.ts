import { HELICOPTER_LANDING_TICKS, TICK_RATE, type Vec3 } from '@calindra-strike/shared';
import { HELI_PARKED_YAW_RAD } from './base-helicopter.ts';

/**
 * The rescue helicopter's flight beside the Base Militar pad, a pure function of the seconds since the flight began, so the
 * scene, the rider camera and the scenario explorer draw the same path. The numbers follow the approved preview (`P:8611`
 * for the landing, `P:8233` for the take-off) and are tuning values in units and seconds.
 */

/** How far out the helicopter first shows, on the heading it arrives from. */
const APPROACH_FAR_UNITS = 2600;
/** Extra height it arrives at, on top of the hover height and the cruise height. */
const APPROACH_HIGH_UNITS = 420;
/** The height it cruises at on the way in, and the hover above the pad before it settles. */
const CRUISE_UNITS = 330;
const HOVER_UNITS = 60;
/** The horizontal approach ends after this long; the descent starts at the second given here. */
const APPROACH_SECONDS = 8;
const DESCENT_START_SECONDS = 6;
/** The last seconds of the landing drop the hover onto the pad. */
const FINAL_DROP_SECONDS = 2.5;

/** The rotors spin up for this long on the pad before it lifts off. */
const SPOOL_SECONDS = 5;
/** The climb to the cruise height after the spool, and the pause before it leaves sideways. */
const CLIMB_SECONDS = 5;
const LEAVE_DELAY_SECONDS = 4;
/** Sideways distance grows as `LEAVE_ACCEL_UNITS * t * t`, and the climb keeps on at `LEAVE_RISE_UNITS` a second. */
const LEAVE_ACCEL_UNITS = 34;
const LEAVE_RISE_UNITS = 22;

/** Nose down in the approach and in the leaving; the banks are small, as the preview draws them. */
const APPROACH_NOSE_DOWN_RAD = 0.16;
const LEAVE_NOSE_DOWN_MAX_RAD = 0.24;
const LEAVE_NOSE_DOWN_PER_UNIT_RAD = 0.09;
const BANK_RAD = 0.02;
const LEAVE_BANK_RAD = 0.03;
const BANK_WOBBLE_PER_S = 1.7;

/** The landing lasts as long as the rules hold the helicopter in the landing phase. */
export const HELI_LANDING_SECONDS = HELICOPTER_LANDING_TICKS / TICK_RATE;

export interface FlightPose {
  readonly position: Vec3;
  readonly pitch: number;
  readonly roll: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const smoothstep = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** Where the helicopter is `seconds` into its landing: it comes in from far out, descends, and is on the pad at the end. */
export function landingFlightPose(seconds: number, pad: Vec3): FlightPose {
  const n = Math.min(HELI_LANDING_SECONDS, Math.max(0, seconds));
  const far = 1 - smoothstep(n / APPROACH_SECONDS);
  const cruise = 1 - smoothstep((n - DESCENT_START_SECONDS) / (HELI_LANDING_SECONDS - DESCENT_START_SECONDS));
  const hover = 1 - smoothstep((n - (HELI_LANDING_SECONDS - FINAL_DROP_SECONDS)) / FINAL_DROP_SECONDS);
  const sin = Math.sin(HELI_PARKED_YAW_RAD);
  const cos = Math.cos(HELI_PARKED_YAW_RAD);
  return {
    position: {
      x: pad.x + sin * APPROACH_FAR_UNITS * far,
      y: pad.y + APPROACH_HIGH_UNITS * far + CRUISE_UNITS * cruise + HOVER_UNITS * hover,
      z: pad.z + cos * APPROACH_FAR_UNITS * far,
    },
    pitch: -APPROACH_NOSE_DOWN_RAD * Math.min(1, far * 3),
    roll: BANK_RAD * Math.sin(n * BANK_WOBBLE_PER_S) * Math.min(1, cruise * 3),
  };
}

/** Where the helicopter is `seconds` after it lifted off: it spools, climbs, and leaves away from where it came in. */
export function takeOffFlightPose(seconds: number, pad: Vec3): FlightPose {
  const t = Math.max(0, seconds);
  const air = t - SPOOL_SECONDS;
  const climb = smoothstep(air / CLIMB_SECONDS) * CRUISE_UNITS;
  const leave = Math.max(0, air - LEAVE_DELAY_SECONDS);
  const away = LEAVE_ACCEL_UNITS * leave * leave;
  const sin = Math.sin(HELI_PARKED_YAW_RAD);
  const cos = Math.cos(HELI_PARKED_YAW_RAD);
  return {
    position: {
      x: pad.x - sin * away,
      y: pad.y + climb + LEAVE_RISE_UNITS * leave,
      z: pad.z - cos * away,
    },
    pitch: -Math.min(LEAVE_NOSE_DOWN_MAX_RAD, LEAVE_NOSE_DOWN_PER_UNIT_RAD * leave),
    roll: LEAVE_BANK_RAD * Math.sin(t * BANK_WOBBLE_PER_S) * clamp01(air),
  };
}
