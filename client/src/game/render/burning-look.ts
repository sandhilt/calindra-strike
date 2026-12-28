/**
 * The look of a burning body as pure numbers: how tall its fire stands, how it flickers, and how it leans against the
 * way the body moves. No three import; `burning-view.ts` applies these to the shared meshes.
 */
import { STANCE, type Stance } from '@calindra-strike/shared';
import { FLAME_RING_RADIUS_UNITS, FLAME_TONGUE_HEIGHT_UNITS, FLAME_TONGUE_WIDTH_UNITS } from './flame-look.ts';

/** Height of the chest from the feet, in model units: the flames climb to here (tuning value). */
export const BURN_CHEST_UNITS = 50;
/** The share of a standing body's height the fire reaches, by stance (tuning values). A crouch is lower, a prone body is a thin line. */
export const BURN_STATURE = { [STANCE.STAND]: 1, [STANCE.CROUCH]: 0.72, [STANCE.PRONE]: 0.45 } as const;
/** A sliding body is low, like a crouch but not lower than one (tuning value). */
export const BURN_SLIDE_STATURE = 0.6;
/** A burning corpse is a fallen body: the fire covers its whole length, as on a standing one (tuning value). */
export const BURN_CORPSE_STATURE = 0.45;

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

/** Opacity of the flame layers and the glow on the lower body, at full level (tuning values, 0..1). */
export const BURN_ORANGE_OPACITY = 0.95;
export const BURN_YELLOW_OPACITY = 0.5;
export const BURN_GLOW_OPACITY = 0.22;

/** Colours of the fire: orange tongues, a yellow heart, an orange glow, and the ember and dark smoke particles. */
export const BURN_ORANGE = '#ff5a10';
export const BURN_YELLOW = '#ffc53d';
export const BURN_EMBER = '#ffb347';
export const BURN_SMOKE = '#2b2723';
export const BURN_DARK_RED = '#8a1a05';

/** Height scale of the flame mesh (its tallest tongue is FLAME_TONGUE_HEIGHT_UNITS) at a level and stature. */
export function burnHeightScale(level: number, stature: number): number {
  return (level * stature * BURN_CHEST_UNITS) / FLAME_TONGUE_HEIGHT_UNITS;
}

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

/** Each tongue of the screen-edge flames, as a height share of the tallest (tuning values, cycled by index). */
const EDGE_SHARES = [1, 0.55, 0.8, 0.65, 0.95, 0.5, 0.75] as const;
export function edgeTongueShares(count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => EDGE_SHARES[i % EDGE_SHARES.length]);
}

/** The tongues of the body's fire: a strip per tongue, its rows along the height, the side across the width. */
export interface TongueStrips {
  readonly positions: number[];
  /** 0 at the feet, 1 at the tip. */
  readonly along: number[];
  /** -1 and 1 across the strip. */
  readonly side: number[];
  readonly phase: number[];
  /** The tongue's sideways direction on the ring, which its bend follows. */
  readonly tangent: number[];
}

/** Rows of each tongue's strip (tuning value): enough to bend it smoothly. */
export const TONGUE_ROWS = 6;

/**
 * The tongues around a body, as strips standing on the ring the way `flame-look.ts` places them, but tapered and of
 * different heights (the kitchen flame's shares). Each strip is bent by the shader, so the tongues curl and lick up.
 */
export function tongueStrips(count: number, rows: number = TONGUE_ROWS): TongueStrips {
  const positions: number[] = [];
  const along: number[] = [];
  const side: number[] = [];
  const phase: number[] = [];
  const tangent: number[] = [];
  const half = FLAME_TONGUE_WIDTH_UNITS / 2;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const cx = cos * FLAME_RING_RADIUS_UNITS;
    const cz = sin * FLAME_RING_RADIUS_UNITS;
    const tx = -sin;
    const tz = cos;
    const height = FLAME_TONGUE_HEIGHT_UNITS * EDGE_SHARES[i % EDGE_SHARES.length];
    const tonguephase = i * 1.7;
    const vertex = (r: number, s: number): void => {
      const t = r / rows;
      const w = half * (1 - t) ** 0.7 * s;
      positions.push(cx + tx * w, t * height, cz + tz * w);
      along.push(t);
      side.push(s);
      phase.push(tonguephase);
      tangent.push(tx, tz);
    };
    for (let r = 0; r < rows; r++) {
      // Two triangles per row: the strip's left and right edges meet the next row.
      vertex(r, -1);
      vertex(r, 1);
      vertex(r + 1, -1);
      vertex(r, 1);
      vertex(r + 1, 1);
      vertex(r + 1, -1);
    }
  }
  return { positions, along, side, phase, tangent };
}
