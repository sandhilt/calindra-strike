import type { MapProp } from '@calindra-strike/shared';
import * as THREE from 'three';
import { ARM_REST, type ArmPose, SHOULDER_X_UNITS, SHOULDER_Y_UNITS } from './prop-motion.ts';
import type { Parts } from './prop-parts.ts';
import { BACK_PLATE_DEPTH_UNITS, SLAT_DEPTH, SLAT_HEIGHT, SLAT_TILT, VENT_BORDER_UNITS, ventLayout, ventSlatCentres } from './fan-layout.ts';
import { ESCALATOR_GLASS_DEPTH_UNITS, ESCALATOR_HANDRAIL_DEPTH_UNITS, ESCALATOR_SIDE_BAND_UNITS, glassOutline, handrailOutline } from './escalator-rail.ts';

type Of<K extends MapProp['kind']> = Extract<MapProp, { kind: K }>;

const SKIN = 0xe9e4da;
const DARK = 0x26272a;
const STEEL = 0x9aa0a8;
/** Height of the mannequin's round base. */
const BASE_UNITS = 2.5;
/**
 * The waist and the feet stop this far short of the torso's sides and front and of the legs' back. Their faces would otherwise
 * share a plane with the part they meet (the coplanar check in `client/src/debug/coplanar-faces.ts`), and the two would fight.
 */
const JOIN_INSET_UNITS = 0.1;

/** Where a mannequin's shoulder pivot sits on its body: out to the side and over the feet (units). */
/** The arm model hangs a little off the vertical, top out and hand in: each part leans about its own centre (rad). */
const ARM_TILT = -0.1;

export type ArmSide = 1 | -1;
type Placed = Pick<Of<'mannequin'>, 'x' | 'y' | 'z' | 'yaw' | 'scale'>;

const scratch = new THREE.Matrix4();
const scratchScale = new THREE.Vector3();
const scratchQuat = new THREE.Quaternion();
const scratchEuler = new THREE.Euler();

/**
 * Where an arm of a mannequin standing at `m` goes in the world, for the arm model built by `addMannequinSleeve` and
 * `addMannequinHand` around its shoulder (outward +x). `pose.pitch` swings it forward (forward is -z), `pose.roll`
 * lifts it out to the side. The left arm is the right one turned half a turn about its own vertical.
 */
export function armMatrix(out: THREE.Matrix4, m: Placed, side: ArmSide, pose: ArmPose): THREE.Matrix4 {
  out.makeRotationY(m.yaw).scale(scratchScale.setScalar(m.scale ?? 1)).setPosition(m.x, m.y, m.z);
  out.multiply(scratch.makeTranslation(side * SHOULDER_X_UNITS, SHOULDER_Y_UNITS, 0));
  scratchEuler.set(pose.pitch, 0, side * pose.roll, 'ZXY');
  out.multiply(scratch.makeRotationFromQuaternion(scratchQuat.setFromEuler(scratchEuler)));
  if (side < 0) out.multiply(scratch.makeRotationY(Math.PI));
  return out;
}

/** The upper arm of a mannequin in the shirt colour, around its shoulder pivot. */
export function addMannequinSleeve(parts: Parts, color: number): void {
  parts.box(6.4, 12, 7.4, color, { x: 0, y: -6, z: 0, rot: [0, 0, ARM_TILT] });
}

/** The bare forearm and hand of a mannequin, around its shoulder pivot. */
export function addMannequinHand(parts: Parts): void {
  // Reaches up into the sleeve, so the forearm and the upper arm read as one arm, with no gap at the elbow.
  parts.box(5.2, 14, 6, SKIN, { x: 1.4, y: -16, z: 0, rot: [0, 0, ARM_TILT] });
}

/** Both arms of a mannequin, fixed in a pose, into a static mesh. */
function addMannequinArms(parts: Parts, m: Placed, top: number, pose: ArmPose): void {
  const matrix = new THREE.Matrix4();
  for (const side of [-1, 1] as const) {
    parts.atMatrix(armMatrix(matrix, m, side, pose));
    addMannequinSleeve(parts, top);
    addMannequinHand(parts);
  }
}

/**
 * A shop mannequin cut like the player's `Avatar` (legs 0 to 32, torso 32 to 58, head 58 to 72) in matte white,
 * dressed in the colours of its shop, standing on a round base. One pose: arms hanging a little apart.
 */
export function addMannequin(parts: Parts, m: Pick<Of<'mannequin'>, 'x' | 'y' | 'z' | 'yaw' | 'outfit' | 'scale'>): void {
  addMannequinBody(parts, m);
  addMannequinArms(parts, m, m.outfit.top, ARM_REST);
}

/** The mannequin without its arms, for figures whose arms are drawn apart so they can move (staff). */
export function addMannequinBody(parts: Parts, m: Pick<Of<'mannequin'>, 'x' | 'y' | 'z' | 'yaw' | 'outfit' | 'scale'>): void {
  const { top, legs, trim, dress } = m.outfit;
  const y = BASE_UNITS;
  parts.at(m.x, m.y, m.z, m.yaw, m.scale);
  parts.cylinder(15, 16, BASE_UNITS, 14, DARK, { x: 0, y: BASE_UNITS / 2, z: 0 });
  if (dress) {
    for (const side of [-5.5, 5.5]) parts.box(7, 14, 8, SKIN, { x: side, y: y + 7, z: 0 });
    parts.cylinder(11, 17, 24, 12, legs, { x: 0, y: y + 22, z: 0 });
  } else {
    for (const side of [-5.5, 5.5]) {
      parts.box(9, 28, 10, legs, { x: side, y: y + 14, z: 0 });
      parts.box(9.6, 5, 12 - JOIN_INSET_UNITS, SKIN, { x: side, y: y + 2.5, z: -1 - JOIN_INSET_UNITS / 2 });
    }
  }
  parts.box(24 - 2 * JOIN_INSET_UNITS, 6, 14 - 2 * JOIN_INSET_UNITS, dress ? top : legs, { x: 0, y: y + 33, z: 0 });
  parts.box(24, 21, 14, top, { x: 0, y: y + 46, z: 0 });
  parts.box(24.6, 2.4, 14.6, trim, { x: 0, y: y + 35.5, z: 0 });
  parts.box(10, 2.4, 9, trim, { x: 0, y: y + 57, z: 0 });
  parts.cylinder(3, 3.4, 4, 8, SKIN, { x: 0, y: y + 60, z: 0 });
  parts.box(14, 12, 14, SKIN, { x: 0, y: y + 68, z: 0 });
  parts.box(12, 4.4, 2, DARK, { x: 0, y: y + 68, z: -7.3 });
}

const RACK_HEIGHT = 62;
const RACK_FOOT_UNITS = 30;
const GARMENT_PITCH_UNITS = 5.5;

/** A clothes rack (arara): two feet, two uprights, a rail, and garments on hangers packed along it. */
export function addClothesRack(parts: Parts, r: Of<'clothesRack'>): void {
  const half = r.length / 2;
  parts.at(r.x, r.y, r.z, r.yaw);
  for (const end of [-half, half]) {
    parts.box(2.4, 2.4, RACK_FOOT_UNITS, STEEL, { x: end, y: 1.2, z: 0 });
    parts.box(2.4, RACK_HEIGHT, 2.4, STEEL, { x: end, y: RACK_HEIGHT / 2, z: 0 });
  }
  parts.box(r.length + 2.4, 2.4, 2.4, STEEL, { x: 0, y: RACK_HEIGHT, z: 0 });
  if (r.palette.length === 0) return;
  const count = Math.floor((r.length - 8) / GARMENT_PITCH_UNITS);
  for (let i = 0; i < count; i++) {
    const x = -half + 5 + i * GARMENT_PITCH_UNITS;
    const color = r.palette[(i * 5 + Math.round(Math.abs(r.x + r.z))) % r.palette.length];
    const length = 22 + ((i * 7) % 4) * 4;
    parts.box(0.8, 3.2, 0.8, STEEL, { x, y: RACK_HEIGHT + 2.6, z: 0 });
    parts.box(2.6, 5, 22, color, { x, y: RACK_HEIGHT - 3.5, z: 0 });
    parts.box(2.6, length - 5, 16, color, { x, y: RACK_HEIGHT - 6 - (length - 5) / 2, z: 0 });
  }
}

/** The ceiling end of a fan: the down rod, the motor and a lamp under the blades. Blades are drawn apart so they can spin. */
export function addFanMount(parts: Parts, f: Of<'ceilingFan'>): void {
  parts.at(f.x, f.y, f.z);
  parts.cylinder(1, 1, 36, 6, DARK, { x: 0, y: 24.5, z: 0 });
  parts.cylinder(5.5, 6.5, 6, 12, 0x6a5a48, { x: 0, y: 3.5, z: 0 });
  parts.cylinder(4, 3, 3, 10, 0xfff0c8, { x: 0, y: -2.5, z: 0 });
}

/** The wall plate of a vent: a steel frame, a dark back plate and slanted grille bars in front of the fan (fan-layout.ts). */
export function addVentFrame(parts: Parts, v: Of<'vent'>): void {
  const border = VENT_BORDER_UNITS;
  const layout = ventLayout(v.width, v.height);
  const depth = layout.housingDepth;
  parts.at(v.x, v.y, v.z, v.yaw);
  parts.box(v.width, border, depth, STEEL, { x: 0, y: (v.height - border) / 2, z: -depth / 2 });
  parts.box(v.width, border, depth, STEEL, { x: 0, y: -(v.height - border) / 2, z: -depth / 2 });
  for (const side of [-1, 1]) parts.box(border, v.height - 2 * border, depth, STEEL, { x: (side * (v.width - border)) / 2, y: 0, z: -depth / 2 });
  parts.box(v.width - 2 * border, v.height - 2 * border, BACK_PLATE_DEPTH_UNITS, 0x0f1012, { x: 0, y: 0, z: -BACK_PLATE_DEPTH_UNITS / 2 });
  for (const y of ventSlatCentres(v.height)) {
    parts.box(v.width - 2 * border, SLAT_HEIGHT, SLAT_DEPTH, 0xd2d6db, { x: 0, y, z: layout.slatZ, rot: [SLAT_TILT, 0, 0] });
  }
}

/**
 * The balustrade of an escalator reads as the floor railing it runs into: the same pale glass tint and a slim
 * brushed-steel handrail, instead of a near-black bar over a pane nobody could see.
 */
const ESCALATOR_GLASS_TINT = 0xcdeeff;
const ESCALATOR_HANDRAIL_COLOR = 0x9aa0a8;
/** The skirt beside the steps and the truss under them, light enough that the staircase does not read as a black wedge. */
const ESCALATOR_APRON_COLOR = 0x8a9099;
const ESCALATOR_TRUSS_COLOR = 0x474c54;

/** The see-through sides of each escalator, one straight pane per side instead of the stepped collision boxes. */
export function addEscalatorGlass(parts: Parts, e: Of<'escalator'>, rise: number): void {
  parts.at(e.x, e.y, e.z, Math.atan2(-e.dirZ, e.dirX));
  for (const side of [-1, 1]) parts.prism(glassOutline(e, rise), ESCALATOR_GLASS_DEPTH_UNITS, ESCALATOR_GLASS_TINT, { x: 0, y: 0, z: (side * (e.width + ESCALATOR_SIDE_BAND_UNITS)) / 2 });
}

/**
 * The body under a moving staircase, which stands still while the steps travel over it: a dark wedge between
 * the glass sides and, on each side, a steel apron that follows the nose line of the steps.
 */
export function addEscalatorBody(parts: Parts, e: Of<'escalator'>, rise: number): void {
  const yaw = Math.atan2(-e.dirZ, e.dirX);
  parts.at(e.x, e.y, e.z, yaw);
  parts.prism([[0, 0], [e.length, 0], [e.length, e.height - 2]], e.width, ESCALATOR_TRUSS_COLOR, { x: 0, y: 0, z: 0 });
  const slope = e.height / e.length;
  const flatFrom = (e.height - rise) / slope;
  const apron = [[0, 0], [e.length, 0], [e.length, e.height], [flatFrom, e.height], [0, rise]] as const;
  for (const side of [-1, 1]) {
    const z = (side * (e.width + ESCALATOR_SIDE_BAND_UNITS)) / 2;
    parts.prism(apron, ESCALATOR_SIDE_BAND_UNITS, ESCALATOR_APRON_COLOR, { x: 0, y: 0, z });
    parts.prism(handrailOutline(e, rise), ESCALATOR_HANDRAIL_DEPTH_UNITS, ESCALATOR_HANDRAIL_COLOR, { x: 0, y: 0, z });
  }
}
