/**
 * Pure shape and motion of the holder's flame aura, the Super Saiyan look: a ring of pointed tongues that rise from
 * the feet around the body, over a tapering golden core. No three import.
 *
 * The geometry is built once and shared by every holder and both colour layers. Its vertex colours are white at the
 * feet and black at the tips, so with additive blending the tongues fade into the air, and the material colour (gold
 * or red) sets the hue. Motion is a few numbers per layer (scale and spin), never a per-vertex update.
 */

/** Tongues around the body (tuning value). */
export const FLAME_TONGUE_COUNT = 10;
/** Radius of the ring the tongue bases sit on, a little outside the torso (tuning value, units). */
export const FLAME_RING_RADIUS_UNITS = 16;
/** Width of a tongue base and how far its back edge sits inside the ring (tuning values, units). */
export const FLAME_TONGUE_WIDTH_UNITS = 9;
export const FLAME_TONGUE_DEPTH_UNITS = 4;
/** Height of the tallest tongue from the feet (tuning value, units): a little over the head. */
export const FLAME_TONGUE_HEIGHT_UNITS = 70;
/** Sideways curl and outward lean of a tongue tip, as a share of its height (tuning values). */
export const FLAME_SWIRL = 0.22;
export const FLAME_LEAN = 0.08;
/** The golden core: a cone wide at the feet and narrow at the head (tuning values, units). */
export const FLAME_CORE_BASE_RADIUS_UNITS = 18;
export const FLAME_CORE_TOP_RADIUS_UNITS = 9;
export const FLAME_CORE_HEIGHT_UNITS = 68;
export const FLAME_CORE_SEGMENTS = 12;
/** Brightness of the core at the feet, 0 to 1 (tuning value). */
export const FLAME_CORE_BRIGHTNESS = 0.7;

/** Flicker: how far the layer's height, width and spin swing, and how fast (tuning values). */
export const FLAME_RISE_SWING = 0.1;
export const FLAME_SWAY_SWING = 0.04;
export const FLAME_SPIN_SWING = 0.12;
export const FLAME_RISE_RATE = 7;
export const FLAME_SWAY_RATE = 11;
export const FLAME_SPIN_RATE = 1.7;

/**
 * The two colour layers. The gold flame stands at the rest size. The red one is a little larger, so its tongues clear
 * the gold ones during Batata Quente, and it flickers half a turn out of phase (tuning values).
 */
export interface FlameLayerShape {
  /** Offset of the flicker, radians. */
  readonly phase: number;
  /** Rest height and width, as a factor of the shared shape. */
  readonly rise: number;
  readonly sway: number;
}
export const FLAME_GOLD_LAYER: FlameLayerShape = { phase: 0, rise: 1, sway: 1 };
export const FLAME_RED_LAYER: FlameLayerShape = { phase: Math.PI, rise: 1.22, sway: 1.14 };

/** Each tongue's height as a share of the tallest, cycled by index, so the ring is not a uniform crown (tuning values). */
const HEIGHT_SHARES = [1, 0.62, 0.84, 0.7, 0.95, 0.58, 0.8, 0.66] as const;

export interface Tongue {
  /** Angle around the body, radians. */
  readonly angle: number;
  /** Tip height from the feet, units. */
  readonly height: number;
  /** Sideways shift of the tip per unit of height. The sign alternates, so the ring swirls. */
  readonly swirl: number;
}

export function flameTongues(count: number = FLAME_TONGUE_COUNT): readonly Tongue[] {
  return Array.from({ length: count }, (_, i) => ({
    angle: (i / count) * Math.PI * 2,
    height: FLAME_TONGUE_HEIGHT_UNITS * HEIGHT_SHARES[i % HEIGHT_SHARES.length],
    swirl: (i % 2 === 0 ? -1 : 1) * FLAME_SWIRL,
  }));
}

/** Triangle soup: three positions per triangle and one grey level per position (0 black to 1 white). */
export interface FlameMesh {
  readonly positions: readonly number[];
  readonly shades: readonly number[];
}

/**
 * The flame's triangles. Each tongue is a three-sided spike: a base on the ring, two front corners and a back corner,
 * all white at the feet, meeting in a black tip. The core is an open cone from the feet, bright at the bottom; `core` false leaves it out.
 */
export function flameMesh(tongues: readonly Tongue[] = flameTongues(), core = true): FlameMesh {
  const positions: number[] = [];
  const shades: number[] = [];
  const vertex = (x: number, y: number, z: number, shade: number): void => {
    positions.push(x, y, z);
    shades.push(shade);
  };
  const half = FLAME_TONGUE_WIDTH_UNITS / 2;

  for (const tongue of tongues) {
    const cos = Math.cos(tongue.angle);
    const sin = Math.sin(tongue.angle);
    const h = tongue.height;
    // Base centre on the ring, the outward direction and the tangent around it.
    const cx = cos * FLAME_RING_RADIUS_UNITS;
    const cz = sin * FLAME_RING_RADIUS_UNITS;
    const tx = -sin;
    const tz = cos;
    const left = [cx - tx * half, cz - tz * half];
    const right = [cx + tx * half, cz + tz * half];
    const back = [cx - cos * FLAME_TONGUE_DEPTH_UNITS, cz - sin * FLAME_TONGUE_DEPTH_UNITS];
    const tipX = cx + cos * FLAME_LEAN * h + tx * tongue.swirl * h;
    const tipZ = cz + sin * FLAME_LEAN * h + tz * tongue.swirl * h;
    const tip: [number, number, number] = [tipX, h, tipZ];
    const sides: [number[], number[]][] = [
      [left, right],
      [right, back],
      [back, left],
    ];
    for (const [a, b] of sides) {
      vertex(a[0], 0, a[1], 1);
      vertex(b[0], 0, b[1], 1);
      vertex(tip[0], tip[1], tip[2], 0);
    }
  }

  if (!core) return { positions, shades };
  for (let i = 0; i < FLAME_CORE_SEGMENTS; i++) {
    const a0 = (i / FLAME_CORE_SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / FLAME_CORE_SEGMENTS) * Math.PI * 2;
    const b0 = [Math.cos(a0) * FLAME_CORE_BASE_RADIUS_UNITS, Math.sin(a0) * FLAME_CORE_BASE_RADIUS_UNITS];
    const b1 = [Math.cos(a1) * FLAME_CORE_BASE_RADIUS_UNITS, Math.sin(a1) * FLAME_CORE_BASE_RADIUS_UNITS];
    const t0 = [Math.cos(a0) * FLAME_CORE_TOP_RADIUS_UNITS, Math.sin(a0) * FLAME_CORE_TOP_RADIUS_UNITS];
    const t1 = [Math.cos(a1) * FLAME_CORE_TOP_RADIUS_UNITS, Math.sin(a1) * FLAME_CORE_TOP_RADIUS_UNITS];
    const bright = FLAME_CORE_BRIGHTNESS;
    vertex(b0[0], 0, b0[1], bright);
    vertex(b1[0], 0, b1[1], bright);
    vertex(t1[0], FLAME_CORE_HEIGHT_UNITS, t1[1], 0);
    vertex(b0[0], 0, b0[1], bright);
    vertex(t1[0], FLAME_CORE_HEIGHT_UNITS, t1[1], 0);
    vertex(t0[0], FLAME_CORE_HEIGHT_UNITS, t0[1], 0);
  }

  return { positions, shades };
}

/** How one layer is scaled and turned this frame. Applied to the shared geometry, so it costs a few writes. */
export interface FlameMotion {
  /** Scale of the height. */
  readonly rise: number;
  /** Scale of the width (x and z). */
  readonly sway: number;
  /** Turn around the body, radians. */
  readonly spin: number;
}

/**
 * The layer at `elapsed` seconds. A steady tier passes `elapsed` 0, which gives the same values every frame.
 */
export function flameMotion(elapsed: number, layer: FlameLayerShape = FLAME_GOLD_LAYER): FlameMotion {
  const { phase } = layer;
  return {
    rise: layer.rise * (1 + FLAME_RISE_SWING * Math.sin(elapsed * FLAME_RISE_RATE + phase)),
    sway: layer.sway * (1 + FLAME_SWAY_SWING * Math.sin(elapsed * FLAME_SWAY_RATE + phase)),
    spin: FLAME_SPIN_SWING * Math.sin(elapsed * FLAME_SPIN_RATE + phase),
  };
}
