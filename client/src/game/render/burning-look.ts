/**
 * The look of a burning body as pure numbers: how tall its fire stands, how it flickers, and how it leans against the
 * way the body moves. No three import; `burning-view.ts` applies these to the shared meshes.
 */
import { STANCE, type Stance } from '@calindra-strike/shared';

/** Height of the chest from the feet, in model units: the flames climb to here (tuning value). */
export const BURN_CHEST_UNITS = 50;
/** The share of a standing body's height the fire reaches, by stance (tuning values). A crouch is lower, a prone body is a thin line. */
export const BURN_STATURE = { [STANCE.STAND]: 1, [STANCE.CROUCH]: 0.72, [STANCE.PRONE]: 0.45 } as const;
/** A sliding body is low, like a crouch but not lower than one (tuning value). */
export const BURN_SLIDE_STATURE = 0.6;
/** A burning corpse is a fallen body: the fire covers its whole length, as on a standing one (tuning value). */
export const BURN_CORPSE_STATURE = 0.45;

/** A lying body's tongues stay low, between these heights (tuning values, model units). */
export const BURN_LYING_FLAME_MIN_UNITS = 14;
export const BURN_LYING_FLAME_MAX_UNITS = 20;

/** A tongue's lying height: the standing range of tongues, shortest to tallest, mapped onto the lying band. */
export function burnLyingFlameUnits(tongueUnits: number, shortest: number, tallest: number): number {
  if (tallest <= shortest) return BURN_LYING_FLAME_MAX_UNITS;
  const share = (tongueUnits - shortest) / (tallest - shortest);
  return BURN_LYING_FLAME_MIN_UNITS + (BURN_LYING_FLAME_MAX_UNITS - BURN_LYING_FLAME_MIN_UNITS) * Math.min(1, Math.max(0, share));
}

/** The flicker's swing and rate (tuning values): a fraction of the height, and radians per second. */
export const BURN_FLICKER_SWING = 0.12;
export const BURN_FLICKER_RATE = 9;

/** The flames' tilt about x and z, radians. */
export interface BurnLean {
  readonly x: number;
  readonly z: number;
}

/** How far the flames bend against the motion at full speed, in radians (tuning value). */
export const BURN_LEAN_RADIANS = 0.3;
/** The speed that bends the flames fully, in units per second (tuning value, about a sprint). */
export const BURN_LEAN_SPEED = 420;

/** Opacity of the fire at full level (tuning value, 0..1). */
export const BURN_ORANGE_OPACITY = 0.95;

/** Colours of the fire: orange tongues, a yellow heart, an orange glow, and the ember and dark smoke particles. */
export const BURN_ORANGE = '#ff5a10';
export const BURN_EMBER = '#ffb347';
export const BURN_SMOKE = '#2b2723';

/** The stature of a body in its pose: a standing body is full height, a crouch lower, prone a thin line, and a slide low. */
export function burnStature(stance: Stance, sliding: boolean): number {
  const base = BURN_STATURE[stance as keyof typeof BURN_STATURE] ?? 1;
  return sliding ? Math.min(base, BURN_SLIDE_STATURE) : base;
}

/** The flicker factor around 1, a few per cent up or down, at `elapsed` seconds plus a per-body phase. */
export function burnFlicker(elapsed: number, phase = 0): number {
  return 1 + BURN_FLICKER_SWING * Math.sin(elapsed * BURN_FLICKER_RATE + phase);
}

/**
 * The flames' tilt, as rotation about x and z (radians), so the tongues stream away from the way the body moves. A
 * world velocity is turned into the body's own frame by the body's yaw first, since the flame turns with the body.
 */
export function burnLean(vx: number, vz: number, yaw: number): BurnLean {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const lx = vx * cos - vz * sin;
  const lz = vx * sin + vz * cos;
  const speed = Math.hypot(lx, lz);
  if (speed < 1e-6) return { x: 0, z: 0 };
  const amount = BURN_LEAN_RADIANS * Math.min(1, speed / BURN_LEAN_SPEED);
  const dx = lx / speed;
  const dz = lz / speed;
  // The tip moves against the motion: rotation about x tilts the top toward +z, about z toward -x.
  return { x: -amount * dz, z: amount * dx };
}


/**
 * The angles of a body's crossed fire sheets, spread evenly over a half turn (a sheet faces both ways). One sheet is
 * the plain camera-facing quad; more are turned about the vertical axis, so a body never shows a flat bar.
 */
export function sheetAngles(count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => (i / count) * Math.PI);
}

/**
 * The level of the first-person DOM edge (`burning-edge.ts`): it stands in for the screen's 3D fire where the tier has none,
 * and where the gun's view, which holds that fire, is not drawn (behind a scope, dead). Otherwise it is 0, which clears it.
 */
export function burnEdgeLevel(screen: number, screenTongues: number, viewDrawn: boolean): number {
  return screenTongues === 0 || !viewDrawn ? screen : 0;
}
