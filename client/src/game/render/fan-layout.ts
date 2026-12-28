/**
 * Geometry of the spinning fans (wall vents and ceiling fans) in their own frames, as pure numbers (no three.js), so the prop
 * builders and the clearance test read one layout. Wall vents: the vent faces local -z, its back plate lies on the wall at
 * z = 0, and the fan hub sits on the x and y axes.: the vent faces local -z, its back plate lies on the wall at z = 0, and the fan
 * hub sits at x = y = 0. Pure numbers (no three.js), so the prop builder and the clearance test read one layout (units).
 *
 * The fan is a five-blade rotor, pitched, so its blades reach `rotorHalfDepth` either side of the hub along the axis. The
 * grille bars stand in front of the rotor and the dark back plate behind it; the rotor keeps `CLEARANCE_UNITS` from each, so
 * it spins in plain view between them, whatever the angle.
 */

export const VENT_FAN_REFERENCE_RADIUS = 10;
/** The steel border around the opening (units). */
export const VENT_BORDER_UNITS = 2.2;
/** The dark back plate: z in [-BACK_PLATE_DEPTH_UNITS, 0]. */
export const BACK_PLATE_DEPTH_UNITS = 0.4;
/** Air between the rotor and the bars or the back plate (units): the blades never touch what they pass. */
export const CLEARANCE_UNITS = 0.3;
/** How far the opening stays clear of the blades' tips (units). */
const OPENING_TIP_CLEARANCE_UNITS = 0.2;
/** Blade pitch (rad) and the blades' box, in reference units. */
const BLADE_TILT = 0.5;
const BLADE_LENGTH = VENT_FAN_REFERENCE_RADIUS - 1.5;
const BLADE_WIDTH = 3;
const BLADE_THICKNESS = 0.5;
const BLADE_RING = VENT_FAN_REFERENCE_RADIUS / 2 + 0.7;
const BLADES = 5;
/** A grille bar in reference units: the width is the opening's, the box is 1.1 by 1.6 tilted like the blades. */
export const SLAT_HEIGHT = 1.1;
export const SLAT_DEPTH = 1.6;
export const SLAT_TILT = 0.5;
/** Grille bars are spaced this far apart (units), and the first and last sit half a pitch in from the border. */
export const SLAT_PITCH_UNITS = 4.4;
/** The steel border around the opening (units). */

export type Vec3 = readonly [number, number, number];

/** A box centred on (x, y, z), its size (w, h, d) before the Euler rotation `rot` (XYZ order, as three.js applies it). */
export interface VentBox { x: number; y: number; z: number; w: number; h: number; d: number; rot: Vec3 }

/** Applies the XYZ Euler rotation the way three.js does: Rx(Ry(Rz(v))). */
export function rotateXYZ(v: Vec3, [rx, ry, rz]: Vec3): Vec3 {
  const [x1, y1, z1] = [v[0] * Math.cos(rz) - v[1] * Math.sin(rz), v[0] * Math.sin(rz) + v[1] * Math.cos(rz), v[2]];
  const [x2, y2, z2] = [x1 * Math.cos(ry) + z1 * Math.sin(ry), y1, -x1 * Math.sin(ry) + z1 * Math.cos(ry)];
  return [x2, y2 * Math.cos(rx) - z2 * Math.sin(rx), y2 * Math.sin(rx) + z2 * Math.cos(rx)];
}

/** The eight corners of a box in the frame it is placed in. */
export function boxCorners(b: VentBox): Vec3[] {
  const out: Vec3[] = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, y, z] = rotateXYZ([(sx * b.w) / 2, (sy * b.h) / 2, (sz * b.d) / 2], b.rot);
    out.push([b.x + x, b.y + y, b.z + z]);
  }
  return out;
}

/** The blades of the rotor at unit scale, hub at the origin, one blade per `BLADES` step of a full turn. */
export function rotorBlades(): VentBox[] {
  return Array.from({ length: BLADES }, (_, k) => {
    const a = (k * Math.PI * 2) / BLADES;
    return { x: Math.cos(a) * BLADE_RING, y: Math.sin(a) * BLADE_RING, z: 0, w: BLADE_LENGTH, h: BLADE_WIDTH, d: BLADE_THICKNESS, rot: [BLADE_TILT, 0, a] as const };
  });
}

/** Half the rotor's depth along the axis at unit scale: the largest |z| of any blade corner. */
export function rotorHalfDepthUnit(): number {
  return Math.max(...rotorBlades().flatMap(boxCorners).map((c) => Math.abs(c[2])));
}

/** Half the grille bar's depth along the axis, tilted like the other slats. */
export function slatHalfDepth(): number {
  return Math.max(...boxCorners({ x: 0, y: 0, z: 0, w: 1, h: SLAT_HEIGHT, d: SLAT_DEPTH, rot: [SLAT_TILT, 0, 0] }).map((c) => Math.abs(c[2])));
}

export interface VentLayout {
  /** The rotor's scale: the blade tips reach the opening's inside less a margin. */
  scale: number;
  /** Hub position along z (negative: in front of the wall). */
  hubZ: number;
  /** Half the rotor's depth along the axis, scaled. */
  rotorHalfDepth: number;
  /** Centre of the grille bars along z, and their half depth. */
  slatZ: number;
  slatHalf: number;
  /** Housing depth: the steel frame runs from z = 0 to z = -housingDepth. */
  housingDepth: number;
  /** Radius of the swept disc, scaled (units). */
  tipRadius: number;
  /** Radius of the opening's inside edge: the swept disc must stay inside it. */
  openingRadius: number;
}

/** The layout of a vent `width` by `height` (units): the rotor, grille and housing positions along the axis. */
export function ventLayout(width: number, height: number): VentLayout {
  const scale = (Math.min(width, height) / 2 - 3) / VENT_FAN_REFERENCE_RADIUS;
  const rotorHalfDepth = rotorHalfDepthUnit() * scale;
  const hubZ = -(BACK_PLATE_DEPTH_UNITS + CLEARANCE_UNITS + rotorHalfDepth);
  const slatHalf = slatHalfDepth();
  const slatZ = hubZ - rotorHalfDepth - CLEARANCE_UNITS - slatHalf;
  const tipRadius = scale * Math.max(...rotorBlades().flatMap(boxCorners).map((c) => Math.hypot(c[0], c[1])));
  return {
    scale, hubZ, rotorHalfDepth, slatZ, slatHalf,
    housingDepth: -slatZ + slatHalf,
    tipRadius,
    openingRadius: Math.min(width, height) / 2 - VENT_BORDER_UNITS - OPENING_TIP_CLEARANCE_UNITS,
  };
}

/** Centres (y, units) of the grille bars across a vent `height` tall. */
export function ventSlatCentres(height: number): number[] {
  const inner = height - 2 * VENT_BORDER_UNITS;
  const count = Math.floor(inner / SLAT_PITCH_UNITS);
  return Array.from({ length: count }, (_, i) => ((i + 0.5) / count - 0.5) * inner);
}

/** Ceiling fan: the blades are this long (reference units, scaled by the fan's radius over this). */
export const CEILING_BLADE_RADIUS = 40;
/** The hub drum's radius at unit scale: the blades start outside it. */
export const CEILING_HUB_RADIUS = 5.2;
const CEILING_BLADES = 4;

/** The four blades of a ceiling fan at unit scale: flat boards pitched 0.12 rad, starting at the hub's edge. */
export function ceilingBlades(): VentBox[] {
  return Array.from({ length: CEILING_BLADES }, (_, k) => {
    const a = (k * Math.PI) / 2;
    return { x: Math.cos(a) * (CEILING_BLADE_RADIUS / 2 + 3), y: 0, z: -Math.sin(a) * (CEILING_BLADE_RADIUS / 2 + 3), w: CEILING_BLADE_RADIUS - 7, h: 0.9, d: 8.5, rot: [0.12, a, 0] as const };
  });
}

/**
 * Closest approach of a box to the vertical axis, sampled over its volume (the nearest point is often inside an edge or a
 * face, not at a corner), in the same units as the box.
 */
function closestToAxis(b: VentBox): number {
  const steps = [0, 0.25, 0.5, 0.75, 1];
  let least = Infinity;
  for (const u of steps) for (const v of steps) for (const w of steps) {
    const [x, , z] = rotateXYZ([(u - 0.5) * b.w, (v - 0.5) * b.h, (w - 0.5) * b.d], b.rot);
    least = Math.min(least, Math.hypot(b.x + x, b.z + z));
  }
  return least;
}

/** Closest approach of a ceiling fan's blades to its hub, at `scale` (units): must stay outside the hub drum. */
export function ceilingBladeInnerRadius(scale: number): number {
  return scale * Math.min(...ceilingBlades().map(closestToAxis));
}
