import { clamp01 } from '../eruption.ts';
import { lifeFraction, type SmokeLook } from './prop-motion.ts';

/**
 * The eruption's dense soot, as pure rules (drawn by `dense-smoke-view.ts`). A thick dark column over the crater and the
 * smokestacks grows out of the usual wisp as `eruptionSmoke` (0..1) rises: wider, taller, bigger points, darker, and each
 * puff takes the light on its sun-facing side. At share 0 nothing is drawn, and every rule is continuous in the share, so
 * the wisp turns into the column without a jump.
 */

/** Puffs per source (the crater, each smokestack): the cap on the particles, and so on the fill rate (tuning value). */
export const DENSE_PUFFS = 36;
/** The column at full density against the wisp: point size and height, as multipliers (tuning values). */
export const DENSE_SIZE_GROWTH = 2.4;
export const DENSE_RISE_GROWTH = 2.6;
/** The highest opacity of a dense puff, reached at full density (tuning value). */
export const DENSE_MAX_ALPHA = 0.9;
/** The largest point the column draws, in units: a bigger point covers the screen when the camera is near (tuning value). */
export const DENSE_SIZE_CAP_UNITS = 260;
/** The life of one dense puff, in seconds (tuning value). */
export const DENSE_LIFE_SECONDS = 9;
/** The column bulges at mid life by this share of its radius, widens as it climbs and twists a little (tuning values). */
const DENSE_BILLOW = 0.3;
const DENSE_WIDEN_RADII = 2;
const DENSE_SWIRL_RAD = 0.9;
const DENSE_FADE_IN_END = 0.06;
const DENSE_FADE_OUT_START = 0.6;
/** Soot brightness on the far side and on the sun-facing side, 0..1. Charcoal, not black: the flood's sky is nearly black, and black smoke would vanish on it (tuning values). */
export const DENSE_SHADE_DARK = 0.045;
export const DENSE_SHADE_LIT = 0.17;
/** The side the sun is on, in radians around the crater: one fixed direction, so the column reads as lit from one side. */
const DENSE_LIGHT_RAD = 0.6;
/** Within this many units of the eye a puff fades out, so the column never blinds someone under it (units, tuning value). */
export const DENSE_NEAR_FADE_UNITS = 90;
/** The soot's tint, and the crater's light on the base of its column. */
export const DENSE_SOOT_TINT = [1.15, 1, 0.92] as const;
export const DENSE_CRATER_LIT = [0.75, 0.24, 0.05] as const;
/** The crater's light reaches this share of the column's height; above it the smoke is plain soot (tuning value). */
const DENSE_LIT_HEIGHT = 0.14;
/** A puff leaves the mouth at this share of its full size and swells as it climbs (tuning value). */
const DENSE_MOUTH_SIZE = 0.4;

const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5));
const GOLDEN_RATIO_CONJUGATE = 0.6180339887498949;

/** A place the column rises from: a crater's vent or a smokestack's mouth, `radius` wide. */
export interface DenseSource {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface DenseEye {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface DensePuffPose {
  x: number;
  y: number;
  z: number;
  /** Opacity before the near fade (0..DENSE_MAX_ALPHA). */
  alpha: number;
  /** Soot brightness (DENSE_SHADE_DARK..DENSE_SHADE_LIT) before the crater's light. */
  shade: number;
  /** Share of the column's point size, DENSE_MOUTH_SIZE..1. */
  size: number;
  /** The crater's light on it, 0..1. */
  lit: number;
}

function smoothRamp(share: number): number {
  const t = clamp01(share);
  return t * t * (3 - 2 * t);
}

/** Point size in units for a source's base size at `share`, capped at DENSE_SIZE_CAP_UNITS. */
export function denseSizeUnits(baseUnits: number, share: number): number {
  return Math.min(DENSE_SIZE_CAP_UNITS, baseUnits * (1 + (DENSE_SIZE_GROWTH - 1) * clamp01(share)));
}

/** The height a dense puff rises to, for a look's rise at `share`. */
export function denseRiseUnits(look: SmokeLook, share: number): number {
  return look.rise * (1 + (DENSE_RISE_GROWTH - 1) * clamp01(share));
}

/** Pose of dense puff `index` of a source `radius` wide at `seconds`, at density `share`. Writes into `out`, allocates nothing. */
export function densePuffPose(out: DensePuffPose, index: number, seconds: number, radius: number, look: SmokeLook, share: number): void {
  const density = clamp01(share);
  const life = lifeFraction(seconds, DENSE_LIFE_SECONDS, index / DENSE_PUFFS);
  out.y = denseRiseUnits(look, density) * life * (1.25 - 0.25 * life);
  const frac = index * GOLDEN_RATIO_CONJUGATE;
  const radialShare = 0.3 + 0.7 * Math.sqrt(frac - Math.floor(frac));
  const billow = 1 + DENSE_BILLOW * Math.sin(Math.PI * life);
  const spread = radius * radialShare * (1 + DENSE_WIDEN_RADII * life) * billow;
  const angle = index * GOLDEN_ANGLE_RAD + life * DENSE_SWIRL_RAD;
  out.x = Math.cos(angle) * spread;
  out.z = Math.sin(angle) * spread;
  const fadeIn = life < DENSE_FADE_IN_END ? smoothRamp(life / DENSE_FADE_IN_END) : 1;
  const fadeOut = life > DENSE_FADE_OUT_START ? 1 - smoothRamp((life - DENSE_FADE_OUT_START) / (1 - DENSE_FADE_OUT_START)) : 1;
  out.alpha = DENSE_MAX_ALPHA * density * fadeIn * fadeOut;
  const facing = 0.5 + 0.5 * Math.cos(angle - DENSE_LIGHT_RAD);
  out.size = DENSE_MOUTH_SIZE + (1 - DENSE_MOUTH_SIZE) * Math.sqrt(life);
  out.lit = 1 - smoothRamp(life / DENSE_LIT_HEIGHT);
  out.shade = DENSE_SHADE_DARK + (DENSE_SHADE_LIT - DENSE_SHADE_DARK) * facing;
}

/** Opacity factor of a puff `distanceUnits` from the eye: 0 at the eye, 1 from DENSE_NEAR_FADE_UNITS out. */
export function denseNearFade(distanceUnits: number): number {
  return smoothRamp(distanceUnits / DENSE_NEAR_FADE_UNITS);
}
