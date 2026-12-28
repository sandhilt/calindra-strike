import { ESCALATOR_SPEED_UNITS, type EscalatorTravel, type StaffRole } from '@calindra-strike/shared';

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

/** A fryer's basket drops onto the grate over the oil and comes back up over one cycle, with a small shake while it rests there (tuning values). */
export const FRYER_CYCLE_SECONDS = 6;
/** Bottom of the basket above the vat top when raised, and when lowered onto the grate (units). */
export const FRYER_BASKET_RAISED_UNITS = 8;
/** The grate of three bars over the oil stands this far above the vat top (`fryer()` in shopping-kitchens.ts); the fryer test reads it from the built map. */
export const FRYER_BASKET_LOWERED_UNITS = 2;
/** Where the cycle turns: down over the first 30%, resting on the grate to 50%, back up to 80%, then raised until the cycle ends. */
const FRYER_DIP_END = 0.3;
const FRYER_DWELL_END = 0.5;
const FRYER_RISE_END = 0.8;
export const FRYER_SHAKE_UNITS = 0.3;
/** Shake frequency in Hz. Chosen so it fits whole times into the cycle, so the motion repeats exactly. */
const FRYER_SHAKE_HZ = 9;

export interface FryerBasketPose {
  /** Height of the basket's bottom above the vat top, in units. */
  lift: number;
  shakeX: number;
  shakeZ: number;
}

function fraction(x: number): number {
  return x - Math.floor(x);
}

/** The basket of a fryer, `seed` (0 to 1 of a cycle) into its cycle at `seconds`: a pure function of time, so it loops. */
export function fryerBasketPose(out: FryerBasketPose, seconds: number, seed: number): void {
  const p = lifeFraction(seconds, FRYER_CYCLE_SECONDS, seed);
  let down = 0;
  if (p < FRYER_DIP_END) down = smoothstep(p / FRYER_DIP_END);
  else if (p < FRYER_DWELL_END) down = 1;
  else if (p < FRYER_RISE_END) down = 1 - smoothstep((p - FRYER_DWELL_END) / (FRYER_RISE_END - FRYER_DWELL_END));
  out.lift = FRYER_BASKET_RAISED_UNITS + (FRYER_BASKET_LOWERED_UNITS - FRYER_BASKET_RAISED_UNITS) * down;
  // The shake fades in and out over the dwell, so the basket never jumps where the dwell starts and ends.
  const dwell = p >= FRYER_DIP_END && p < FRYER_DWELL_END ? Math.sin((Math.PI * (p - FRYER_DIP_END)) / (FRYER_DWELL_END - FRYER_DIP_END)) : 0;
  const phase = (seconds * FRYER_SHAKE_HZ + seed) * Math.PI * 2;
  out.shakeX = FRYER_SHAKE_UNITS * dwell * Math.sin(phase);
  out.shakeZ = FRYER_SHAKE_UNITS * dwell * Math.cos(phase);
}

/**
 * The fries leave the basket in this many seconds once it is raised, and a raw portion grows into it in this many seconds
 * before it drops again, so nothing un-cooks on screen (tuning values, seconds).
 */
export const FRYER_FRIES_SHRINK_SECONDS = 0.4;
export const FRYER_FRIES_GROW_SECONDS = 0.4;
/** Seconds into a cycle when the cooked portion starts to leave, and when the raw one starts to arrive. */
const FRYER_FRIES_TIP_AT = FRYER_RISE_END * FRYER_CYCLE_SECONDS;
const FRYER_FRIES_GROW_AT = FRYER_CYCLE_SECONDS - FRYER_FRIES_GROW_SECONDS;

function friesSeconds(seconds: number, seed: number): number {
  return lifeFraction(seconds, FRYER_CYCLE_SECONDS, seed) * FRYER_CYCLE_SECONDS;
}

/**
 * How big the fries in the basket are, 0 to 1: a full portion while the basket dips, rests and rises, a shrink to nothing
 * as it is tipped out at the top, an empty basket, and a raw portion that grows in just before the basket drops.
 */
export function fryerFriesScale(seconds: number, seed: number): number {
  const t = friesSeconds(seconds, seed);
  if (t < FRYER_FRIES_TIP_AT) return 1;
  if (t < FRYER_FRIES_TIP_AT + FRYER_FRIES_SHRINK_SECONDS) return 1 - smoothstep((t - FRYER_FRIES_TIP_AT) / FRYER_FRIES_SHRINK_SECONDS);
  if (t < FRYER_FRIES_GROW_AT) return 0;
  return smoothstep((t - FRYER_FRIES_GROW_AT) / FRYER_FRIES_GROW_SECONDS);
}

/**
 * How far the fries have browned, from 0 raw to 1 dark: raw as they go in, golden in the oil, dark as they come out and stay
 * dark until they are tipped out. The raw portion is only in the basket once it has grown in, so a portion's browning never falls.
 */
export function fryerFriesBrowning(seconds: number, seed: number): number {
  const p = lifeFraction(seconds, FRYER_CYCLE_SECONDS, seed);
  if (p < FRYER_DIP_END) return 0;
  if (p < FRYER_DWELL_END) return 0.5 * smoothstep((p - FRYER_DIP_END) / (FRYER_DWELL_END - FRYER_DIP_END));
  if (p < FRYER_RISE_END) return 0.5 + 0.5 * smoothstep((p - FRYER_DWELL_END) / (FRYER_RISE_END - FRYER_DWELL_END));
  return friesSeconds(seconds, seed) < FRYER_FRIES_GROW_AT ? 1 : 0;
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
  cook: 1.2, cashier: 1.6, server: 3.2, seller: 3.2, pharmacist: 3.2, stocker: 1.6, cleaner: 1.2,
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
