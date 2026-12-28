import { ESCALATOR_SPEED_UNITS, FRY_COOK_STANDOFF_UNITS, FRYER_PITCH_UNITS, FRYER_TOP_UNITS, type EscalatorTravel, type StaffRole } from '@calindra-strike/shared';

/**
 * Pure motion rules of the animated scenery (escalator steps, fountain drops, vent wisps, fan spin).
 * No three.js here, so the shapes of the motion are unit tested and the renderers only place what these return.
 */

/** Longest rise of one escalator step: `MapBuilder.stairs` never makes a step taller. */
export const STEP_RISE_MAX_UNITS = 16;
/** How fast the steps travel along the incline, in units per second: the same speed that carries a rider (`escalatorDrift`). */
export const ESCALATOR_SPEED_UNITS_PER_S = ESCALATOR_SPEED_UNITS;
/** Thickness of a drawn tread and of a riser, in units. */
export const TREAD_THICKNESS_UNITS = 3.5;
export const RISER_THICKNESS_UNITS = 1.5;

export interface EscalatorShape {
  /** Horizontal run from the foot to the top, in units. */
  length: number;
  height: number;
}

export interface StepGeometry {
  count: number;
  rise: number;
  depth: number;
}

function stepCount(shape: EscalatorShape): number {
  return Math.ceil(shape.height / STEP_RISE_MAX_UNITS);
}

export function stepGeometry(shape: EscalatorShape): StepGeometry {
  const count = stepCount(shape);
  return { count, rise: shape.height / count, depth: shape.length / count };
}

/** One moving step, clipped to the escalator: positions run from the foot (0) to the top (`length`). */
export interface StepSlot {
  treadOn: boolean;
  treadFrom: number;
  treadTo: number;
  treadTop: number;
  riserOn: boolean;
  riserAt: number;
  riserBottom: number;
  riserTop: number;
}

export function newStepSlot(): StepSlot {
  return { treadOn: false, treadFrom: 0, treadTo: 0, treadTop: 0, riserOn: false, riserAt: 0, riserBottom: 0, riserTop: 0 };
}

/**
 * Where the step at position `u` (in steps from the foot, fractional while it moves) is. At whole numbers the
 * steps coincide with the stair boxes. A step enters flat at the foot and flattens into the landing at the top
 * instead of poking out of either end.
 */
export function fillStepSlot(out: StepSlot, u: number, shape: EscalatorShape): void {
  const count = stepCount(shape);
  const rise = shape.height / count;
  const depth = shape.length / count;
  const from = depth * u;
  const to = depth * (u + 1);
  const top = Math.min(rise * (u + 1), shape.height);
  out.treadOn = to > 0 && from < shape.length && top > 0;
  out.treadFrom = Math.max(from, 0);
  out.treadTo = Math.min(to, shape.length);
  out.treadTop = top;
  const bottom = Math.min(Math.max(rise * (u + 1), 0), shape.height);
  const riserTop = Math.min(rise * (u + 2), shape.height);
  out.riserOn = to > 0 && to <= shape.length && riserTop > bottom;
  out.riserAt = to;
  out.riserBottom = bottom;
  out.riserTop = riserTop;
}

/** Fractional offset of the steps from their resting positions, measured uphill. */
export function escalatorPhase(seconds: number, shape: EscalatorShape, travel: EscalatorTravel): number {
  const depth = shape.length / stepCount(shape);
  const turns = (seconds * ESCALATOR_SPEED_UNITS_PER_S) / depth;
  const phase = turns - Math.floor(turns);
  return travel === 'down' ? (1 - phase) % 1 : phase;
}

/** A falling drop of the fountain: launched from `radius` at height `y0`, flying outward with `vr` and up with `vy`. */
export interface DropSpec {
  radius: number;
  y0: number;
  outward: number;
  up: number;
  gravity: number;
  lifeSeconds: number;
}

export interface DropPose {
  r: number;
  y: number;
}

export function dropPose(out: DropPose, spec: DropSpec, lifeFraction: number): void {
  const age = lifeFraction * spec.lifeSeconds;
  out.r = spec.radius + spec.outward * age;
  out.y = spec.y0 + spec.up * age - 0.5 * spec.gravity * age * age;
}

/** The tall central jet, in basin units (y above the upper basin water). */
export const JET_DROP: DropSpec = { radius: 2, y0: 88, outward: 52, up: 150, gravity: 420, lifeSeconds: 1.15 };
/** The sheet of drops falling from the upper basin rim into the lower one. */
export const CASCADE_DROP: DropSpec = { radius: 76, y0: -2, outward: 26, up: 0, gravity: 420, lifeSeconds: 0.62 };

/** Share of its life (0 to 1) a particle that started `offset` into its cycle has reached after `seconds`. */
export function lifeFraction(seconds: number, lifeSeconds: number, offset: number): number {
  const x = seconds / lifeSeconds + offset;
  return x - Math.floor(x);
}

export const WISPS_PER_VENT = 5;
export const WISP_LIFE_SECONDS = 4.5;
/** Highest opacity a wisp reaches; it is meant to be barely there. */
export const WISP_MAX_ALPHA = 0.22;
export const WISP_REACH_UNITS = 46;
/** How far a wisp has sunk by the end of its life: the air from a vent is cold, so it falls instead of climbing. */
export const WISP_SINK_UNITS = 40;

export interface WispPose {
  out: number;
  /** Units below the grille, growing; the wisp only starts to fall after it has left the grille. */
  down: number;
  side: number;
  alpha: number;
}

/** Wisp `i` of a vent: it drifts out of the grille, then sinks faster as it goes, and fades in and out over its life. */
export function wispPose(out: WispPose, i: number, seconds: number, ventSeed: number): void {
  const life = lifeFraction(seconds, WISP_LIFE_SECONDS, i / WISPS_PER_VENT + ventSeed);
  out.out = life * WISP_REACH_UNITS;
  out.down = life * life * WISP_SINK_UNITS;
  out.side = Math.sin(life * Math.PI * 2 + i * 1.7 + ventSeed * 9) * 5 * life;
  out.alpha = WISP_MAX_ALPHA * Math.sin(life * Math.PI);
}

/** Number of ash-and-smoke puffs rising from each volcano crater (tuning value). */
export const VOLCANO_PUFFS = 40;
/** Full rise-and-loop cycle of one volcanic smoke puff, in seconds: slower than vent vapour (tuning value). */
export const VOLCANO_PUFF_LIFE_SECONDS = 9;
/** Peak height a volcano puff reaches above the crater vent, in units (tuning value). */
export const VOLCANO_PUFF_RISE_UNITS = 240;
/** Highest opacity a volcano puff reaches: darker and denser than vent vapour (tuning value). */
export const VOLCANO_PUFF_MAX_ALPHA = 0.8;
/** Extra horizontal expansion of the plume from crater mouth to top, in crater radii (tuning value). */
export const VOLCANO_PUFF_WIDEN_RADII = 2.4;
/** Slow twist of the rising plume over one puff's life, in radians (tuning value). */
const VOLCANO_PUFF_SWIRL_RAD = 1.1;
/** Golden angle in radians, so puffs spread evenly around the crater without forming spokes. */
const GOLDEN_ANGLE_RAD = Math.PI * (3 - Math.sqrt(5));
/** Golden ratio conjugate, used for low-discrepancy radial fill across the crater mouth. */
const GOLDEN_RATIO_CONJUGATE = 0.6180339887498949;
const VOLCANO_FADE_IN_END = 0.15;
const VOLCANO_FADE_OUT_START = 0.35;

/** How a column of puffs rises: its peak height (units) and its highest opacity. A crater's is the volcano's; a chimney's is smaller and lighter (tuning values). */
export interface SmokeLook {
  rise: number;
  maxAlpha: number;
}
export const VOLCANO_SMOKE_LOOK: SmokeLook = { rise: VOLCANO_PUFF_RISE_UNITS, maxAlpha: VOLCANO_PUFF_MAX_ALPHA };
export const CHIMNEY_SMOKE_LOOK: SmokeLook = { rise: 170, maxAlpha: 0.5 };

/** The crater's light on a plume's base (0..1, tuning value): the soot near the vent takes it from below, and the column goes dark above. */
export const PLUME_LIT_SHARE = 0.55;

/** How much of the crater's orange lights a puff at `heightShare` (0 at the vent, 1 at the top of its rise): a square fall-off. */
export function plumeLitShare(heightShare: number): number {
  const t = Math.min(1, Math.max(0, heightShare));
  return PLUME_LIT_SHARE * (1 - t) * (1 - t);
}

export interface VolcanoPuffPose {
  /** Horizontal offset from the crater centre along X, in units. */
  x: number;
  /** Height above the crater vent, in units. */
  y: number;
  /** Horizontal offset from the crater centre along Z, in units. */
  z: number;
  /** Opacity (0..VOLCANO_PUFF_MAX_ALPHA): fades in at the crater and out near the top. */
  alpha: number;
}

/**
 * Puff `index` of a volcano crater of `radius` units at `seconds`: it rises from the vent, widens as it climbs,
 * fades in and out over its life and loops seamlessly. Pure function of time and index, scaled by `radius`.
 */
export function volcanoPuffPose(out: VolcanoPuffPose, index: number, seconds: number, radius = 1, look: SmokeLook = VOLCANO_SMOKE_LOOK): void {
  const life = lifeFraction(seconds, VOLCANO_PUFF_LIFE_SECONDS, index / VOLCANO_PUFFS);
  // Decelerate gently as the hot ash cools and spreads near the top of the plume.
  out.y = look.rise * life * (1.25 - 0.25 * life);
  // Fill the crater mouth from inner core to rim, then widen out as the puff climbs.
  const frac = index * GOLDEN_RATIO_CONJUGATE;
  const radialShare = 0.3 + 0.7 * Math.sqrt(frac - Math.floor(frac));
  const spread = radius * radialShare * (1 + VOLCANO_PUFF_WIDEN_RADII * life);
  const angle = index * GOLDEN_ANGLE_RAD + life * VOLCANO_PUFF_SWIRL_RAD;
  out.x = Math.cos(angle) * spread;
  out.z = Math.sin(angle) * spread;
  const fadeIn = life < VOLCANO_FADE_IN_END ? smoothstep(life / VOLCANO_FADE_IN_END) : 1;
  const fadeOut = life > VOLCANO_FADE_OUT_START
    ? 1 - smoothstep((life - VOLCANO_FADE_OUT_START) / (1 - VOLCANO_FADE_OUT_START))
    : 1;
  out.alpha = look.maxAlpha * fadeIn * fadeOut;
}

export interface FlamePose {
  height: number;
  width: number;
  swayRadians: number;
}

const FLAME_SEED_PHASE_RAD = 2.399;
const FLAME_RISE_RAD_PER_S = 11.3;
const FLAME_FLICKER_RAD_PER_S = 19.7;
const FLAME_SWAY_RAD_PER_S = 7.9;
const FLAME_RISE_AMPLITUDE = 0.16;
const FLAME_FLICKER_AMPLITUDE = 0.09;
const FLAME_WIDTH_AMPLITUDE = 0.18;
const FLAME_SWAY_AMPLITUDE_RAD = 0.17;

export function flamePose(out: FlamePose, seconds: number, seed: number): void {
  const phase = seed * FLAME_SEED_PHASE_RAD;
  const flicker = Math.sin(seconds * FLAME_FLICKER_RAD_PER_S - phase);
  out.height = 1 + FLAME_RISE_AMPLITUDE * Math.sin(seconds * FLAME_RISE_RAD_PER_S + phase)
    + FLAME_FLICKER_AMPLITUDE * flicker;
  out.width = 1 + FLAME_WIDTH_AMPLITUDE * flicker;
  out.swayRadians = FLAME_SWAY_AMPLITUDE_RAD * Math.sin(seconds * FLAME_SWAY_RAD_PER_S + phase);
}

/** Shoulder pivot of a mannequin: out to each side, and this high above its feet (units). `prop-models.ts` mounts the arms there. */
export const SHOULDER_X_UNITS = 15.5;
export const SHOULDER_Y_UNITS = 58.5;
/** A fryer basket's grip: its centre sits this high above the basket's bottom and this far toward the handle's end (units). */
export const BASKET_GRIP_HEIGHT_UNITS = 10.5;
export const BASKET_GRIP_REACH_UNITS = 21;
/** The point of the hand that closes on the grip, in the arm's frame from its shoulder (units): the lower half of the hand. */
const FIST_X_UNITS = 1.4;
const FIST_Y_UNITS = -20;
const FIST_RADIUS_UNITS = Math.hypot(FIST_X_UNITS, FIST_Y_UNITS);

/**
 * The basket's bottom above the vat top: raised it drains clear of the rim, lowered it sits under the oil (units). The fry cook
 * dips it and lifts it, and the grip rides these two heights: lowered, the handle still clears the rim.
 */
export const FRYER_BASKET_RAISED_UNITS = 8;
export const FRYER_BASKET_LOWERED_UNITS = -4;

/**
 * One cycle of a fry cook's hand, in seconds (tuning values): reach to the grip, lift, shake the basket twice or three times to
 * drain, hold it up, lower it into the oil, let go, and wait while it fries. The basket moves only while a hand holds it.
 */
export const FRY_CYCLE_SECONDS = 12;
const FRY_REACH_SECONDS = 0.8;
const FRY_LIFT_SECONDS = 1.2;
const FRY_SHAKE_SECONDS = 1.2;
const FRY_SHAKE_COUNT = 3;
/** Roll swing of one shake, in radians: about half a unit at the grip (tuning value). */
const FRY_SHAKE_RAD = 0.035;
const FRY_HOLD_SECONDS = 0.6;
const FRY_LOWER_SECONDS = 1.2;
const FRY_RELEASE_SECONDS = 0.8;
/** The frying wait is what is left of the cycle: the basket sits in the oil and bubbles. */
const FRY_WAIT_SECONDS = FRY_CYCLE_SECONDS - FRY_REACH_SECONDS - FRY_LIFT_SECONDS - FRY_SHAKE_SECONDS - FRY_HOLD_SECONDS - FRY_LOWER_SECONDS - FRY_RELEASE_SECONDS;
const T_REACH = FRY_WAIT_SECONDS;
const T_LIFT = T_REACH + FRY_REACH_SECONDS;
const T_SHAKE = T_LIFT + FRY_LIFT_SECONDS;
const T_HOLD = T_SHAKE + FRY_SHAKE_SECONDS;
const T_LOWER = T_HOLD + FRY_HOLD_SECONDS;
const T_RELEASE = T_LOWER + FRY_LOWER_SECONDS;
/** Seconds the basket fries from the moment it drops (its `T_LOWER`) until it is raised again. */
const FRY_FRYING_SECONDS = FRY_CYCLE_SECONDS - FRY_HOLD_SECONDS;
/** The cooked portion tips out in the first part of the hold, and the raw one grows in during the rest of it (seconds, tuning). */
const FRY_TIP_SECONDS = 0.3;
const FRY_GROW_SECONDS = FRY_HOLD_SECONDS - FRY_TIP_SECONDS;
/** Hand seed of each side: the two hands of one cook work their baskets half a cycle apart. */
export function fryHandSeed(side: 1 | -1): number {
  return side > 0 ? 0 : 0.5;
}

export interface FryPoint {
  x: number;
  y: number;
  z: number;
}

/** The shoulder of a fry cook's arm `side` in its basket's frame: the vat top is the origin (units). */
function shoulderOfBasket(side: 1 | -1): FryPoint {
  return {
    x: side * (SHOULDER_X_UNITS - FRYER_PITCH_UNITS / 2),
    y: SHOULDER_Y_UNITS - FRYER_TOP_UNITS,
    z: FRY_COOK_STANDOFF_UNITS,
  };
}

/**
 * The fist's place relative to its shoulder for an arm turned `pitch` forward and `roll` out, the turns `armMatrix` applies
 * (pitch about the x axis, then roll about the arm's own axis, mirrored for the left arm). Pure math, so it is tested against
 * the three.js matrix the arm is drawn with.
 */
export function fistOffset(out: FryPoint, side: 1 | -1, pitch: number, roll: number): FryPoint {
  const x0 = side * FIST_X_UNITS;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y1 = FIST_Y_UNITS * cp;
  const z1 = FIST_Y_UNITS * sp;
  const theta = side * roll;
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  out.x = x0 * ct - y1 * st;
  out.y = x0 * st + y1 * ct;
  out.z = z1;
  return out;
}

const SOLVE_STEP_RAD = 1e-6;
const SOLVE_ITERATIONS = 60;

/** The arm angles that put the fist on `target` (relative to the shoulder), by Gauss-Newton from `guess`. */
function reachAngles(side: 1 | -1, target: FryPoint, guess: ArmPose): ArmPose {
  let pitch = guess.pitch;
  let roll = guess.roll;
  const at = { x: 0, y: 0, z: 0 };
  const dp = { x: 0, y: 0, z: 0 };
  const dr = { x: 0, y: 0, z: 0 };
  const base = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < SOLVE_ITERATIONS; i++) {
    fistOffset(base, side, pitch, roll);
    fistOffset(dp, side, pitch + SOLVE_STEP_RAD, roll);
    fistOffset(dr, side, pitch, roll + SOLVE_STEP_RAD);
    const jp = [(dp.x - base.x) / SOLVE_STEP_RAD, (dp.y - base.y) / SOLVE_STEP_RAD, (dp.z - base.z) / SOLVE_STEP_RAD];
    const jr = [(dr.x - base.x) / SOLVE_STEP_RAD, (dr.y - base.y) / SOLVE_STEP_RAD, (dr.z - base.z) / SOLVE_STEP_RAD];
    const res = [base.x - target.x, base.y - target.y, base.z - target.z];
    const a = jp[0] * jp[0] + jp[1] * jp[1] + jp[2] * jp[2];
    const b = jp[0] * jr[0] + jp[1] * jr[1] + jp[2] * jr[2];
    const c = jr[0] * jr[0] + jr[1] * jr[1] + jr[2] * jr[2];
    const g1 = jp[0] * res[0] + jp[1] * res[1] + jp[2] * res[2];
    const g2 = jr[0] * res[0] + jr[1] * res[1] + jr[2] * res[2];
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-12) break;
    const stepP = (b * g2 - c * g1) / det;
    const stepR = (b * g1 - a * g2) / det;
    pitch += stepP;
    roll += stepR;
    if (Math.abs(stepP) + Math.abs(stepR) < 1e-12) break;
  }
  return { pitch, roll };
}

/** The grip's place relative to a shoulder when the grip is at `gripY` (basket frame): on the reach sphere, in front of the cook. */
function gripFromShoulder(side: 1 | -1, gripY: number): FryPoint {
  const shoulder = shoulderOfBasket(side);
  const dx = -shoulder.x;
  const dy = gripY - shoulder.y;
  const dz = -Math.sqrt(FIST_RADIUS_UNITS * FIST_RADIUS_UNITS - dx * dx - dy * dy);
  return { x: dx, y: dy, z: dz };
}

interface FryKeys {
  /** The hand on the grip with the basket in the oil. */
  readonly grip: Readonly<ArmPose>;
  /** The hand on the grip with the basket raised. */
  readonly raised: Readonly<ArmPose>;
}

/** The two holds of each arm, solved once: the arms reach the grips' heights on the basket's own path. */
function solveKeys(side: 1 | -1): FryKeys {
  const grip = reachAngles(side, gripFromShoulder(side, FRYER_BASKET_LOWERED_UNITS + BASKET_GRIP_HEIGHT_UNITS), { pitch: 0.2, roll: 0 });
  const raised = reachAngles(side, gripFromShoulder(side, FRYER_BASKET_RAISED_UNITS + BASKET_GRIP_HEIGHT_UNITS), grip);
  return { grip, raised };
}

const KEYS_RIGHT = solveKeys(1);
const KEYS_LEFT = solveKeys(-1);
function keysOf(side: 1 | -1): FryKeys {
  return side > 0 ? KEYS_RIGHT : KEYS_LEFT;
}

/** Arm hanging at the side: the rest between cycles, when the hand is not on a basket. */
function smoothstepUnit(u: number): number {
  const t = Math.min(1, Math.max(0, u));
  return t * t * (3 - 2 * t);
}

function blend(out: ArmPose, from: Readonly<ArmPose>, to: Readonly<ArmPose>, u: number): ArmPose {
  out.pitch = from.pitch + (to.pitch - from.pitch) * u;
  out.roll = from.roll + (to.roll - from.roll) * u;
  return out;
}

/** The hand's and the basket's poses at one moment of a fry cook's cycle. `lift` is 0 in the oil and 1 raised. */
export interface FryCookFrame {
  readonly hand: ArmPose;
  readonly basket: ArmPose;
  lift: number;
}

export function newFryCookFrame(): FryCookFrame {
  return { hand: { pitch: 0, roll: 0 }, basket: { pitch: 0, roll: 0 }, lift: 0 };
}

/** Seconds into the cycle, from the shared clock and the hand's seed. */
export function fryCycleSeconds(seconds: number, seed: number): number {
  const phase = (((seconds / FRY_CYCLE_SECONDS + seed) % 1) + 1) % 1;
  return phase * FRY_CYCLE_SECONDS;
}

/**
 * The hand and the basket of one fry cook's arm `side` at `seconds`, with the hand's `seed`. While the basket moves the hand
 * holds its grip with the same angles, so the hand and the grip are one position by construction. While the hand reaches,
 * releases or the basket waits in the oil, the basket stays in the oil and only the hand moves.
 */
export function fryCookFrame(out: FryCookFrame, side: 1 | -1, seconds: number, seed: number): FryCookFrame {
  const keys = keysOf(side);
  const tau = fryCycleSeconds(seconds, seed);
  const hand = out.hand as ArmPose;
  const basket = out.basket as ArmPose;
  if (tau < T_LIFT) {
    if (tau < T_REACH) {
      blend(hand, ARM_REST, keys.grip, 0);
      blend(basket, keys.grip, keys.grip, 0);
      out.lift = 0;
    } else {
      blend(hand, ARM_REST, keys.grip, smoothstepUnit((tau - T_REACH) / FRY_REACH_SECONDS));
      blend(basket, keys.grip, keys.grip, 0);
      out.lift = 0;
    }
  } else if (tau < T_SHAKE) {
    const u = smoothstepUnit((tau - T_LIFT) / FRY_LIFT_SECONDS);
    blend(hand, keys.grip, keys.raised, u);
    blend(basket, hand, hand, 0);
    out.lift = u;
  } else if (tau < T_HOLD) {
    const shake = FRY_SHAKE_RAD * Math.sin((2 * Math.PI * FRY_SHAKE_COUNT * (tau - T_SHAKE)) / FRY_SHAKE_SECONDS);
    hand.pitch = keys.raised.pitch;
    hand.roll = keys.raised.roll + shake;
    blend(basket, hand, hand, 0);
    out.lift = 1;
  } else if (tau < T_LOWER) {
    blend(hand, keys.raised, keys.raised, 0);
    blend(basket, hand, hand, 0);
    out.lift = 1;
  } else if (tau < T_RELEASE) {
    const u = smoothstepUnit((tau - T_LOWER) / FRY_LOWER_SECONDS);
    blend(hand, keys.raised, keys.grip, u);
    blend(basket, hand, hand, 0);
    out.lift = 1 - u;
  } else {
    blend(hand, keys.grip, ARM_REST, smoothstepUnit((tau - T_RELEASE) / FRY_RELEASE_SECONDS));
    blend(basket, keys.grip, keys.grip, 0);
    out.lift = 0;
  }
  return out;
}

/** The arm of a fry cook holding its grip over the oil: what the hand shows when the basket does not move (low and performance tiers). */
export function fryGripPose(out: ArmPose, side: 1 | -1): ArmPose {
  const grip = keysOf(side).grip;
  out.pitch = grip.pitch;
  out.roll = grip.roll;
  return out;
}

/** Where a basket is in its fryer's frame, before the fryer's own turn: `x` and `z` from the vat's centre, `lift` above the vat top. */
export interface FryBasketPose {
  x: number;
  lift: number;
  z: number;
}

/** The basket hung from a fry cook's hand at `angles`: its grip is the fist, so the basket follows the hand exactly. */
export function fryBasketAt(out: FryBasketPose, side: 1 | -1, angles: Readonly<ArmPose>): FryBasketPose {
  const shoulder = shoulderOfBasket(side);
  const fist = fistOffset({ x: 0, y: 0, z: 0 }, side, angles.pitch, angles.roll);
  out.x = shoulder.x + fist.x;
  out.lift = shoulder.y + fist.y - BASKET_GRIP_HEIGHT_UNITS;
  out.z = shoulder.z + fist.z - BASKET_GRIP_REACH_UNITS;
  return out;
}

/** The fries' portion in a basket, 0 (none) to 1 (all): the cooked one tips out at the top, and the raw one grows in before it drops. */
export function fryerFriesScale(seconds: number, seed: number): number {
  const age = (fryCycleSeconds(seconds, seed) - T_LOWER + FRY_CYCLE_SECONDS) % FRY_CYCLE_SECONDS;
  if (age < FRY_FRYING_SECONDS) return 1;
  if (age < FRY_FRYING_SECONDS + FRY_TIP_SECONDS) return 1 - smoothstepUnit((age - FRY_FRYING_SECONDS) / FRY_TIP_SECONDS);
  return smoothstepUnit((age - FRY_FRYING_SECONDS - FRY_TIP_SECONDS) / FRY_GROW_SECONDS);
}

/** How far the fries have browned, 0 raw to 1 dark: they darken while they fry, and the raw portion is always raw. */
export function fryerFriesBrowning(seconds: number, seed: number): number {
  const age = (fryCycleSeconds(seconds, seed) - T_LOWER + FRY_CYCLE_SECONDS) % FRY_CYCLE_SECONDS;
  if (age < FRY_FRYING_SECONDS) return Math.min(1, age / FRY_FRYING_SECONDS);
  if (age < FRY_FRYING_SECONDS + FRY_TIP_SECONDS) return 1;
  return 0;
}

/** The part of `u` after its whole turns: 0 to 1. */
function fraction(u: number): number {
  return u - Math.floor(u);
}

/** Bubbles per fryer, and how far from the basket's centre they may form: inside the rim with room for a bubble (units, tuning values). */
export const FRYER_BUBBLES = 10;
export const FRYER_OIL_HALF_X_UNITS = 5.5;
export const FRYER_OIL_HALF_Z_UNITS = 6.5;
/** Second irrational step that spreads the bubbles along Z, beside the golden ratio step used along X. */
const FRYER_SPOT_STEP_Z = 0.7548776662;
export const FRYER_BUBBLE_LIFE_SECONDS = 1.1;
/** How far a bubble rises above the oil before it breaks, in units. */
export const FRYER_BUBBLE_RISE_UNITS = 1.4;
export const FRYER_BUBBLE_MAX_ALPHA = 0.9;

export interface FryerBubblePose {
  dx: number;
  dz: number;
  /** Height above the oil surface, in units. */
  rise: number;
  alpha: number;
}

/**
 * Bubble `index` of a fryer at `seconds`: it forms on the oil, rises and breaks, fading in and out over its life. The spots
 * come from two irrational steps, so the bubbles scatter over the oil without a row pattern.
 */
export function fryerBubblePose(out: FryerBubblePose, index: number, seconds: number, seed: number): void {
  const life = lifeFraction(seconds, FRYER_BUBBLE_LIFE_SECONDS, index / FRYER_BUBBLES + seed);
  out.dx = (2 * fraction(index * GOLDEN_RATIO_CONJUGATE + seed) - 1) * FRYER_OIL_HALF_X_UNITS;
  out.dz = (2 * fraction(index * FRYER_SPOT_STEP_Z + seed) - 1) * FRYER_OIL_HALF_Z_UNITS;
  out.rise = FRYER_BUBBLE_RISE_UNITS * life;
  out.alpha = FRYER_BUBBLE_MAX_ALPHA * Math.sin(Math.PI * life);
}

/** Spin of a fan in radians after `seconds`; each fan starts at its own angle so they never move in step. */
export function fanAngle(seconds: number, radiansPerSecond: number, seed: number): number {
  return (seconds * radiansPerSecond + seed * 2.399) % (Math.PI * 2);
}

/** A vent hum is heard from this far and no farther (units). */
export const AIR_AUDIBLE_UNITS = 420;

export const CEILING_FAN_RAD_PER_S = 5.5;
export const VENT_FAN_RAD_PER_S = 13;

/** A cab's doors are fully open this close to a stop and fully shut this far from it. */
export const LIFT_DOOR_OPEN_UNITS = 6;
export const LIFT_DOOR_SHUT_UNITS = 30;

export interface LiftShape {
  x: number;
  z: number;
  yaw: number;
  width: number;
  depth: number;
  stops: readonly { y: number; side: 'front' | 'back' }[];
}

/** The stop a cab at height `y` is nearest to, with how far it is from it. */
export function nearestStop(stops: LiftShape['stops'], y: number): { index: number; distance: number } {
  let best = { index: 0, distance: Infinity };
  stops.forEach((stop, index) => {
    const distance = Math.abs(y - stop.y);
    if (distance < best.distance) best = { index, distance };
  });
  return best;
}

/** How open the doors are at that distance from a stop: 1 open, 0 shut, easing in between. */
export function doorOpening(distance: number): number {
  const t = (LIFT_DOOR_SHUT_UNITS - distance) / (LIFT_DOOR_SHUT_UNITS - LIFT_DOOR_OPEN_UNITS);
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

/** How long an ad screen holds one ad, and how long it takes to slide to the next (seconds, tuning values). */
export const AD_HOLD_SECONDS = 4;
export const AD_SLIDE_SECONDS = 0.6;

/**
 * How far an ad screen has scrolled through its loop, in ads: a whole number while an ad holds, easing to the next
 * whole number while it slides. It only grows, so the loop wraps by taking it modulo the number of ads.
 */
export function adScroll(seconds: number): number {
  const cycle = AD_HOLD_SECONDS + AD_SLIDE_SECONDS;
  const shown = Math.floor(seconds / cycle);
  const sliding = (seconds - shown * cycle - AD_HOLD_SECONDS) / AD_SLIDE_SECONDS;
  if (sliding <= 0) return shown;
  return shown + sliding * sliding * (3 - 2 * sliding);
}

/** How a mannequin arm is turned at the shoulder: `pitch` swings it forward, `roll` lifts it out to the side (radians). */
export interface ArmPose {
  pitch: number;
  roll: number;
}

/** Arms hanging at the sides: the store mannequin's one pose, and the pose staff hold where scenery does not move. */
export const ARM_REST: Readonly<ArmPose> = { pitch: 0, roll: 0 };

/** One work cycle of each staff role, in seconds (tuning values). */
export const STAFF_CYCLE_SECONDS: Readonly<Record<StaffRole, number>> = {
  cook: 1.2, fryCook: FRY_CYCLE_SECONDS, cashier: 1.6, server: 3.2, seller: 3.2, pharmacist: 3.2, stocker: 1.6, cleaner: 1.2,
};

const TAU = Math.PI * 2;

function smoothstep(u: number): number {
  return u * u * (3 - 2 * u);
}

/** 0 to 1 and back over a serving cycle: reach out, hold the order over the counter, draw back, wait. */
function reachOf(phase: number): number {
  if (phase < 0.3) return smoothstep(phase / 0.3);
  if (phase < 0.5) return 1;
  if (phase < 0.8) return smoothstep((0.8 - phase) / 0.3);
  return 0;
}

/**
 * Pitch bands for the arms at a counter (radians, tuning values). An arm is a rigid stick about 23 units long from a
 * shoulder about 58 units up, and a till top is 50 to 51 units up, a server's sill 42. Past a counter's back edge the
 * hand must already be above its top, which a rigid arm only manages nearly flat, so an arm cannot sweep over the
 * counter without sinking into it. Each arm therefore works in one band: the cubby behind the counter edge, or flat
 * over the cap. `client/test/staff-clearance.test.ts` samples every pose against every box to keep these in bounds.
 */
const CUBBY_PITCH_BASE = 0.135;
const CUBBY_PITCH_SWING = 0.11;
const HOVER_PITCH = 1.6;
/** A hovering hand lifts from its hover pitch to HOVER_PITCH + HOVER_LIFT (about 2.0, still in front) and rolls out and in. */
const HOVER_LIFT = 0.4;
const HOVER_ROLL = 0.2;
const SERVER_REACH_BASE = 0.05;
const SERVER_REACH_SWING = 0.5;
/** The cook's steadying hand drifts over a short band, so it is never frozen (radians, tuning values). */
const COOK_STEADY_PITCH_BASE = 0.75;
const COOK_STEADY_PITCH_SWING = 0.24;
const COOK_STEADY_ROLL_BASE = -0.2;
const COOK_STEADY_ROLL_SWING = 0.1;

/** A hand working in the cubby behind a till: under the counter top, with a little roll so it is not a flat swing. */
function cubbyPass(out: ArmPose, a: number): ArmPose {
  out.pitch = CUBBY_PITCH_BASE + CUBBY_PITCH_SWING * Math.sin(a);
  out.roll = 0.06 * Math.sin(a);
  return out;
}

/**
 * A hand hovering over the cap that lifts and rolls, asymmetric: the lift peaks sharply and eases back. `phase` sets
 * it against the working hand (radians).
 */
function hoverGesture(out: ArmPose, a: number, phase: number): ArmPose {
  const lift = 0.5 - 0.5 * Math.cos(a + phase);
  out.pitch = HOVER_PITCH + HOVER_LIFT * lift * lift;
  out.roll = HOVER_ROLL * Math.sin(a + phase);
  return out;
}

const fryScratch = newFryCookFrame();

/** A fry cook's working arm: the hand of its basket's cycle (the seed says which hand). */
function fryCookArm(out: ArmPose, side: 1 | -1, seconds: number, seed: number): ArmPose {
  const hand = fryCookFrame(fryScratch, side, seconds, seed).hand;
  out.pitch = hand.pitch;
  out.roll = hand.roll;
  return out;
}

/**
 * The pose of one arm (`side` 1 right, -1 left) of a working staff member at `seconds`, offset by its own `seed` (0
 * to 1) so neighbours do not move in step. Every arm moves over the cycle: the working hand of a till works the cubby,
 * the other hand hovers over the cap, out of phase; a pharmacist and a cleaner work the cubby with both hands, one half a
 * cycle behind the other (a pharmacy shelf stands on its counter, so no hand goes over it); a server reaches to the window
 * edge and draws back; a cook stirs with the right hand and steadies with the left.
 */
export function staffArmPose(out: ArmPose, role: StaffRole, side: 1 | -1, seconds: number, seed: number): ArmPose {
  const phase = (((seconds / STAFF_CYCLE_SECONDS[role] + seed) % 1) + 1) % 1;
  const a = phase * TAU;
  switch (role) {
    case 'fryCook':
      return fryCookArm(out, side, seconds, seed);
    case 'cook':
      if (side > 0) {
        out.pitch = 1 + 0.18 * Math.sin(a);
        out.roll = -0.12 + 0.16 * Math.cos(a);
        return out;
      }
      out.pitch = COOK_STEADY_PITCH_BASE + COOK_STEADY_PITCH_SWING * (0.5 - 0.5 * Math.cos(a + Math.PI));
      out.roll = COOK_STEADY_ROLL_BASE + COOK_STEADY_ROLL_SWING * Math.cos(a);
      return out;
    case 'cleaner':
    case 'pharmacist':
      return cubbyPass(out, side > 0 ? a : a + Math.PI);
    case 'cashier':
    case 'stocker':
      return side > 0 ? cubbyPass(out, a) : hoverGesture(out, a, Math.PI);
    case 'seller':
      return side > 0 ? cubbyPass(out, a) : hoverGesture(out, a, Math.PI / 2);
    case 'server':
      out.pitch = SERVER_REACH_BASE + SERVER_REACH_SWING * reachOf(phase);
      out.roll = -0.15;
      return out;
  }
}

const TWINKLE_PATTERN_COUNT = 4;
const CHASE_SECONDS = 1.6;
const BLINK_SECONDS = 1.2;
const FADE_SECONDS = 3.2;
const SPARKLE_SECONDS = 2.4;

export function twinkleLevel(bulbIndex: number, seconds: number): number {
  const offset = Math.floor(bulbIndex / TWINKLE_PATTERN_COUNT);
  switch (bulbIndex % TWINKLE_PATTERN_COUNT) {
    case 0: {
      const phase = (seconds / CHASE_SECONDS - offset * 0.21) % 1;
      return Math.max(0, 1 - 3 * Math.abs((phase + 1) % 1 - 0.5));
    }
    case 1:
      return (Math.floor(seconds / (BLINK_SECONDS / 2)) + offset) % 2 === 0 ? 1 : 0;
    case 2:
      return (1 + Math.cos(2 * Math.PI * (seconds / FADE_SECONDS + offset * 0.13))) / 2;
    default:
      return Math.pow(Math.max(0, Math.cos(2 * Math.PI * (seconds / SPARKLE_SECONDS + offset * 0.37))), 18);
  }
}
