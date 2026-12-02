/**
 * The dropped Carrapeta Dourada as a spinning top: its lathe profile and its motion.
 * Pure (no three.js import), so the shape and the motion run under node:test.
 */

/** Lathe profile as [radius, height] in world units, ordered bottom to top: the tip at height 0, the handle at the top. */
export const CARRAPETA_TOP_PROFILE: readonly (readonly [number, number])[] = [
  [0, 0], // tip, on the axis
  [1.1, 0.5],
  [3.2, 3.4], // cone, the same taper as the banner icon's point
  [5.5, 6.2],
  [7.7, 9.1],
  [10, 12], // underside of the rim
  [11.9, 12.7], // the rim rounds out
  [12.7, 14.4], // widest point of the body, the wide rounded belly
  [11.7, 17.6],
  [9.1, 19.8],
  [5.1, 21.2], // the dome narrows into the handle
  [1.6, 21.5], // handle stem, radius about one eighth of the top's width
  [1.6, 25],
  [1.1, 26], // rounded handle cap
  [0, 26.4], // handle top, on the axis
];

/** Spin speed in turns per second (tuning value): steady, so the top reads as turning and not wobbling. */
export const CARRAPETA_TOP_SPIN_TURNS_PER_SECOND = 2;
/** Hover clearance above the floor in world units (tuning value): the tip never touches the ground. */
export const CARRAPETA_TOP_HOVER_MIN_UNITS = 6;
export const CARRAPETA_TOP_HOVER_MAX_UNITS = 12;
/** Seconds per up-and-down bob of the hover (tuning value). */
export const CARRAPETA_TOP_BOB_SECONDS = 2.4;
/** Constant tilt of the spin axis away from vertical, in radians (tuning value, about 7 degrees). */
export const CARRAPETA_TOP_TILT_RADIANS = 0.12;
/** Number of darker meridians painted on the body; they turn with the spin so it reads as turning (tuning value). */
export const CARRAPETA_TOP_STRIPES = 3;
/** Half width of each painted meridian in radians (tuning value). */
export const CARRAPETA_TOP_STRIPE_HALF_WIDTH_RADIANS = 0.14;
/** Brightness of a painted meridian relative to the gold around it (tuning value). */
export const CARRAPETA_TOP_STRIPE_SHADE = 0.4;

export interface CarrapetaTopPose {
  /** Rotation about the top's own axis, in radians. Unwrapped: it keeps growing with time. */
  readonly spin: number;
  /** Height of the tip above the floor, in world units. */
  readonly lift: number;
  /** Angle of the spin axis away from vertical, in radians. */
  readonly tilt: number;
}

const TAU = Math.PI * 2;

export function carrapetaTopPose(elapsed: number): CarrapetaTopPose {
  const middle = (CARRAPETA_TOP_HOVER_MIN_UNITS + CARRAPETA_TOP_HOVER_MAX_UNITS) / 2;
  const amplitude = (CARRAPETA_TOP_HOVER_MAX_UNITS - CARRAPETA_TOP_HOVER_MIN_UNITS) / 2;
  return {
    spin: elapsed * TAU * CARRAPETA_TOP_SPIN_TURNS_PER_SECOND,
    lift: middle + amplitude * Math.sin((elapsed * TAU) / CARRAPETA_TOP_BOB_SECONDS),
    tilt: CARRAPETA_TOP_TILT_RADIANS,
  };
}

/**
 * Brightness factor for a body vertex at `angle` around the axis (radians, as atan2(x, z) gives it):
 * 1 on the gold, CARRAPETA_TOP_STRIPE_SHADE on the painted meridians.
 */
export function carrapetaTopShade(angle: number): number {
  const period = TAU / CARRAPETA_TOP_STRIPES;
  const offset = ((angle % period) + period) % period;
  const distance = Math.min(offset, period - offset);
  return distance < CARRAPETA_TOP_STRIPE_HALF_WIDTH_RADIANS ? CARRAPETA_TOP_STRIPE_SHADE : 1;
}
