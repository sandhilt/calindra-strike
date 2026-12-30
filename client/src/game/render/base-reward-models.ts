import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WEAPON, type CacheKind, type WeaponId } from '@calindra-strike/shared';
import { ColoredBuilder, TAU } from './base-hazard-shared.ts';
import { disposeMeshes } from './dispose-meshes.ts';
import { buildWeapon, SHARED_WEAPON_RESOURCES } from './weapons3d.ts';

const STEEL = 0x839597;
const EDGE = 0xc9d8d1;
const DARK = 0x233138;
const RUBBER = 0x111c23;
const AMBER = 0xffbb39;
const ICE = 0x83efff;
const LIME = 0xc2ff5e;
const SIDES = [-1, 1];

function finish(b: ColoredBuilder): THREE.BufferGeometry {
  const geometry = b.merge();
  if (!geometry) throw new Error('Empty reward model');
  return geometry;
}

/** Bake the world weapon side-on and muzzle up. Omit the sight glass and flush first-person decals:
 * their depth offsets would be lost when all finishes become vertex colours. */
export function rackGun(weapon: WeaponId): THREE.BufferGeometry {
  const { group, rig } = buildWeapon(weapon);
  for (const round of rig.drum?.rounds ?? []) round.visible = false;
  group.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ');
  group.updateMatrixWorld(true);
  const b = new ColoredBuilder();
  group.traverseVisible((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const mat = part.material;
    if (!(mat instanceof THREE.MeshStandardMaterial) || mat.polygonOffset || mat.transparent) return;
    b.addMatrix(part.geometry.clone(), mat.color.getHex(), part.matrixWorld);
  });
  disposeMeshes([group], SHARED_WEAPON_RESOURCES);
  const gun = finish(b).center();
  const size = gun.boundingBox?.getSize(new THREE.Vector3());
  if (!size) throw new Error('Missing weapon bounds');
  const scale = Math.min(2.15, 29 / size.x, 66 / size.y, 11 / size.z);
  return gun.scale(scale, scale, scale);
}

/** Heights of the board's two rows of guns (units), and which row each of its four guns lies on. */
const BOARD_ROWS = [60, 100] as const;
export const boardRow = (gun: number): number => BOARD_ROWS[gun < 2 ? 1 : 0];

/**
 * The armoury's gun board against a wall, its front along +X and its guns `along` its length (local z). Two rails, a
 * lamp under the upper one, and two hooks for each gun.
 */
export function gunBoard(guns: readonly number[]): { body: THREE.BufferGeometry; lamp: THREE.BufferGeometry } {
  const body = new ColoredBuilder();
  const lamp = new ColoredBuilder();
  const [first, last] = [Math.min(...guns), Math.max(...guns)];
  const middle = (first + last) / 2;
  const length = last - first + 100;
  body.box(4, 92, length, 0x4a554b, { x: 0, y: 78, z: middle });
  for (const y of [30, 126]) body.box(10, 4, length + 4, STEEL, { x: 3, y, z: middle });
  lamp.box(3, 1.6, length - 8, 0xffe2b0, { x: 5, y: 123.1, z: middle });
  guns.forEach((z, gun) => {
    for (const side of SIDES) body.box(9, 3, 3, EDGE, { x: 5, y: boardRow(gun) - 5, z: z + side * 16 });
  });
  return { body: finish(body), lamp: finish(lamp) };
}

/** The local front is +Z. A pair of folded-out leaves stays inside the 49-unit barracks spacing. */
export function locker(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.box(38, 85, 2, DARK, { x: 0, y: 42.5, z: 0 });
  b.box(34, 77, 1.4, 0x93a799, { x: 0, y: 42.5, z: 1.5 });
  for (const y of [2, 83]) b.box(38.6, 3.8, 18, STEEL, { x: 0, y, z: 8.5 });
  for (const side of SIDES) {
    b.box(2, 80, 16, STEEL, { x: side * 18, y: 42.5, z: 9 });
    b.box(1.6, 79, 18, 0x52666a, { x: side * 20, y: 42.5, z: 25.5, ry: side * 0.21 });
    b.box(1.2, 76, 1.4, EDGE, { x: side * 21.9, y: 42.5, z: 34.3 });
    b.box(1.1, 71, 1.2, 0xb5e1e6, { x: side * 16.2, y: 42.5, z: 6 });
    for (const y of [13, 71]) b.cylinder(1.65, 1.65, 7, 8, DARK, { x: side * 18.3, y, z: 17 });
    for (const y of [60, 63, 66]) b.box(1.9, 1, 10, RUBBER, { x: side * 20, y, z: 25.5, ry: side * 0.21 });
  }
  for (const y of [21, 60]) b.box(27, 1.6, 2, DARK, { x: 0, y, z: 3 });
  b.cylinder(3.4, 4.4, 8, 10, DARK, { x: 0, y: 43, z: 6.2, rx: Math.PI / 2 });
  return finish(b);
}

function caseBody(b: ColoredBuilder, kind: 'ammo' | 'serum' | 'closed'): void {
  const open = kind !== 'closed';
  const paint = !open ? DARK : kind === 'serum' ? 0xc6ebef : 0x607745;
  const trim = !open ? RUBBER : kind === 'serum' ? ICE : AMBER;
  b.box(39, 13, 25, paint, { x: 0, y: 6.5, z: 0 });
  b.box(40, 2, 26, RUBBER, { x: 0, y: 2, z: 0 });
  b.box(40.6, 2.3, 26.6, trim, { x: 0, y: 12, z: 0 });
  for (const x of [-13, 13]) {
    b.box(3.4, 10, 27, DARK, { x, y: 7, z: 0 });
    b.box(2.4, 4, 1, STEEL, { x, y: 9, z: 13.8 });
  }
  if (open) {
    b.box(40, 25, 3, paint, { x: 0, y: 25, z: -13, rx: -0.12 });
    b.box(36, 21, 1, DARK, { x: 0, y: 25, z: -11.3, rx: -0.12 });
    b.box(35, 1.4, 19, RUBBER, { x: 0, y: 13.5, z: 0 });
  } else {
    b.box(40, 4, 26, 0x384344, { x: 0, y: 15.3, z: 0 });
    for (const x of [-12, 0, 12]) b.box(3, 1, 20, DARK, { x, y: 17.5, z: 0 });
  }
}

function vial(b: ColoredBuilder, x: number, y: number, z: number, color: number): void {
  b.cylinder(3.3, 3.3, 13, 10, color, { x, y: y + 6.5, z });
  b.cylinder(3.5, 3.5, 2.4, 10, EDGE, { x, y: y + 2, z });
  b.cylinder(2, 3.3, 2, 10, ICE, { x, y: y + 14, z });
  b.cylinder(2.6, 2.6, 3, 10, DARK, { x, y: y + 16, z });
  b.box(0.8, 7, 0.6, 0xffffff, { x: x - 1, y: y + 8.5, z: z + 3 });
}

function vestStand(b: ColoredBuilder): void {
  b.box(46, 4, 24, DARK, { x: 0, y: 2, z: 0 });
  for (const x of [-10, 14]) b.cylinder(1.6, 1.6, 55, 8, STEEL, { x, y: 31, z: -3 });
  b.box(42, 3, 5, AMBER, { x: 0, y: 56, z: -3 });
  for (const y of [33, 51]) b.box(8, 3, 7, DARK, { x: 16, y, z: 0.5 });
  for (const x of [-17, -4]) b.box(5, 14, 8.6, 0x4a593c, { x, y: 53, z: 0 });
  b.box(23, 24, 10, 0x63724d, { x: -10, y: 38, z: 1 });
  b.box(17, 16, 2, DARK, { x: -10, y: 41, z: 6.4 });
  for (const x of [-17, -10, -3]) {
    b.box(6, 8, 4, 0x87935a, { x, y: 32, z: 8 });
    b.box(6.3, 2.3, 4.5, 0x404c32, { x, y: 35, z: 8 });
  }
  b.box(10, 2, 1, LIME, { x: -10, y: 45, z: 7.6 });
}

export function cache(kind: CacheKind | 'closed'): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  if (kind === 'kit') {
    vestStand(b);
    const rifle = rackGun(WEAPON.RIFLE).translate(17, 38, 5);
    const stand = finish(b);
    const merged = mergeGeometries([stand, rifle]);
    stand.dispose();
    rifle.dispose();
    if (!merged) throw new Error('Failed to merge the kit rifle');
    return merged;
  }
  caseBody(b, kind);
  if (kind === 'ammo') {
    for (let x = -14; x <= 14; x += 4) for (const z of [-5, 1, 7]) {
      b.cylinder(1.5, 1.5, 9, 8, 0xffcf61, { x, y: 18.5, z });
      b.cylinder(0.35, 1.3, 4.5, 8, 0xcf6730, { x, y: 25, z });
    }
    b.box(25, 3, 1, AMBER, { x: 0, y: 32, z: -11.4, rx: -0.12 });
  }
  if (kind === 'serum') {
    for (const x of [-12, -4, 4, 12]) vial(b, x, 14, 2, 0x46ffbc);
    b.box(5, 15, 1.2, ICE, { x: 0, y: 26, z: -10.7, rx: -0.12 });
    b.box(15, 5, 1, ICE, { x: 0, y: 26, z: -10.4, rx: -0.12 });
  }
  return finish(b);
}

export function spring(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(21, 20, 4, 16, 0x3ce5da, { x: 0, y: 2, z: 0 });
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12;
    b.add(new THREE.DodecahedronGeometry(5 + i % 3), i % 2 ? 0x53766b : 0x758c82,
      { x: 19 * Math.sin(a), y: 3.6, z: 19 * Math.cos(a), sy: 0.56, ry: a });
  }
  for (const r of [6, 12]) b.add(new THREE.TorusGeometry(r, 0.5, 5, 20), 0xc3fffc, { x: 0, y: 4.1, z: 0, rx: Math.PI / 2 });
  b.add(new THREE.SphereGeometry(4, 10, 8), ICE, { x: 0, y: 6, z: 0, sy: 1.65 });
  for (const y of [16, 21]) b.add(new THREE.OctahedronGeometry(1.6), 0xb3fff5, { x: y - 18, y, z: 1, sy: 1.5 });
  return finish(b);
}

export function crystal(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.cylinder(12, 15, 4, 7, DARK, { x: 0, y: 2, z: 0 });
  for (const side of [-1, 0, 1]) {
    const x = side * 9;
    const y = side === 0 ? 21 : 11;
    b.add(new THREE.OctahedronGeometry(9), side === 0 ? 0x268bff : 0x5bd6ff,
      { x, y, z: side * 4, sy: y / 9, rz: -side * 0.46 });
  }
  return finish(b);
}

export function supply(kind: 'boron' | 'reagent' | 'sample'): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  if (kind === 'boron') {
    for (const x of [-14, 14]) b.box(5, 7, 17, DARK, { x, y: 3.5, z: 0 });
    for (const z of [-6, 0, 6]) {
      b.cylinder(2.6, 2.6, 43, 8, STEEL, { x: 0, y: 7, z, rz: Math.PI / 2 });
      for (const x of [-18, 18]) b.cylinder(2.9, 2.9, 4, 8, AMBER, { x, y: 7, z, rz: Math.PI / 2 });
    }
  } else {
    const sample = kind === 'sample';
    const color = sample ? 0xe7ff63 : 0x167dff;
    b.cylinder(7, 9, 4, 10, DARK, { x: 0, y: 2, z: 0 });
    b.cylinder(8, 8, 1, 10, color, { x: 0, y: 3.9, z: 0 });
    vial(b, 0, 4, 0, color);
    if (sample) {
      for (const x of [-5, 5]) b.cylinder(0.75, 0.75, 20, 6, STEEL, { x, y: 13, z: 0 });
      b.cylinder(6.5, 6.5, 3, 10, AMBER, { x: 0, y: 23, z: 0 });
    }
  }
  return finish(b);
}

/** A folded sheet draped over a succession of cross sections, with the pillow at -Z. */
export function patient(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.add(new THREE.SphereGeometry(1, 12, 8), 0x879c9e, { x: 0, y: 2, z: -27, sx: 14, sy: 2.8, sz: 10 });
  const sections = [
    [-35, 5, 5], [-30, 8, 12], [-24, 8, 13], [-19, 9, 10], [-16, 14, 14],
    [-8, 15, 16], [2, 14, 13], [8, 14, 12], [20, 12, 8], [29, 11, 9], [33, 10, 11], [36, 9, 3],
  ];
  const vertices: number[] = [];
  const triangles: number[] = [];
  const folds = [-1, -0.83, -0.64, -0.47, -0.23, 0, 0.23, 0.47, 0.64, 0.83, 1];
  for (const [i, [z, width, height]] of sections.entries()) {
    for (const [j, u] of folds.entries()) {
      const ripple = j % 2 ? -0.65 : 0;
      vertices.push(u * width, 0.15 + height * (1 - u ** 4) + ripple, z + Math.cos(u * 4 + i) * 0.7);
      if (!i || !j) continue;
      const d = i * folds.length + j;
      const a = d - folds.length;
      triangles.push(a - 1, d - 1, a, a, d - 1, d);
    }
  }
  for (const start of [0, (sections.length - 1) * folds.length]) {
    const middle = vertices.length / 3;
    vertices.push(0, 0, vertices[start * 3 + 2]);
    for (let j = start; j < start + folds.length - 1; j++) {
      if (start === 0) triangles.push(middle, j, j + 1);
      else triangles.push(middle, j + 1, j);
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  cloth.setIndex(triangles);
  cloth.computeVertexNormals();
  b.add(cloth, 0xd4e4da);
  return finish(b);
}

export const GLASS_RADIUS = 54;
/** The glass runs between the two flanges: its middle and its height, over the floor. */
export const GLASS_MIDDLE = 78;
export const GLASS_HEIGHT = 98;
const VALVE_RED = 0xb8392e;
const KERB_YELLOW = 0xc49518;
/** The preview's industrial steel, darker here because the reward paint glows by itself. */
const VESSEL_STEEL = 0x4a555a;
const WATER = 0x135351;

/** The far inside wall of the water, whichever side it is seen from, so the tube reads as full without a translucent pass. */
function waterWall(): THREE.BufferGeometry {
  const wall = new THREE.CylinderGeometry(GLASS_RADIUS - 0.6, GLASS_RADIUS - 0.6, GLASS_HEIGHT, 28, 1, true);
  const index = wall.getIndex();
  if (index) for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 2));
    index.setX(i + 2, first);
  }
  const normal = wall.getAttribute('normal');
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return wall;
}

/** The preview's containment vessel: one glass tube in the middle of the yellow kerb, held by columns, pipes and valves. */
function vessel(water: number): ColoredBuilder {
  const b = new ColoredBuilder();
  // The preview's yellow kerb and black top hide the concrete foot of the vessel, so only they are built.
  b.box(168, 14, 192, KERB_YELLOW, { x: 0, y: 7, z: 0 });
  b.box(152, 6, 176, 0x0b0d0e, { x: 0, y: 17, z: 0 });
  b.cylinder(64, 67, 10, 28, DARK, { x: 0, y: 22, z: 0 });
  b.cylinder(66, 66, 4, 28, VESSEL_STEEL, { x: 0, y: 27.5, z: 0 });
  b.cylinder(66, 64, 10, 28, DARK, { x: 0, y: 134, z: 0 });
  b.cylinder(67, 67, 4, 28, VESSEL_STEEL, { x: 0, y: 129, z: 0 });
  b.cylinder(48, 60, 8, 24, DARK, { x: 0, y: 143, z: 0 });
  b.cylinder(36, 44, 3.5, 20, VESSEL_STEEL, { x: 0, y: 148.25, z: 0 });
  b.add(waterWall(), water, { x: 0, y: GLASS_MIDDLE, z: 0 });
  for (const [y, radius, count, width, height] of [
    [30.2, 61.5, 20, 1.6, 2.6], [126.4, 61.5, 20, 1.6, 2.6], [140.2, 52, 12, 1.3, 2.2],
  ]) {
    for (let i = 0; i < count; i++) {
      const a = i / count * TAU;
      b.cylinder(width, width, height, 6, VESSEL_STEEL, { x: Math.cos(a) * radius, y, z: Math.sin(a) * radius });
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * TAU;
    b.cylinder(1.1, 1.1, 102, 6, VESSEL_STEEL, { x: Math.cos(a) * 58.5, y: GLASS_MIDDLE, z: Math.sin(a) * 58.5 });
  }
  for (const end of SIDES) {
    for (const side of SIDES) {
      b.cylinder(4.2, 5.2, 118, 10, DARK, { x: side * 56, y: GLASS_MIDDLE, z: end * 58 });
      for (const y of [20, 136]) b.cylinder(6.2, y === 20 ? 6.8 : 6.2, 4, 10, VESSEL_STEEL, { x: side * 56, y, z: end * 58 });
      for (const y of [22, 135]) b.box(14, 5, 5, VESSEL_STEEL, { x: side * 50, y, z: end * 52, ry: -side * end * 0.78 });
      const x = side * 24;
      const bend = [[x, 16, 74], [x, 34, 74], [x, 126, 74], [x, 140, 66], [x * 0.7, 144, 44]]
        .map(([px, y, z]) => new THREE.Vector3(px, y, end * z));
      b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bend), 16, 4.2, 8), VESSEL_STEEL);
      for (const y of [42, 110]) b.cylinder(6, 6, 2.4, 10, DARK, { x, y, z: end * 74 });
      b.cylinder(1.4, 1.4, 8, 6, DARK, { x, y: 56, z: end * 79, rx: Math.PI / 2 });
      b.add(new THREE.TorusGeometry(6.8, 1.1, 6, 16), VALVE_RED, { x, y: 56, z: end * 82 });
      for (const rz of [0, Math.PI / 2]) b.box(13, 1.4, 1.4, VALVE_RED, { x, y: 56, z: end * 82, rz });
    }
    b.cylinder(3.6, 3.6, 56, 8, VESSEL_STEEL, { x: 0, y: 30, z: end * 74, rz: Math.PI / 2 });
    b.cylinder(4.4, 4.4, 2.6, 14, DARK, { x: 0, y: 38, z: end * 74, rx: Math.PI / 2 });
    b.cylinder(0.9, 0.9, 6, 6, VESSEL_STEEL, { x: 0, y: 33, z: end * 74 });
    b.add(new THREE.CircleGeometry(3.8, 14), 0xe6e8df, { x: 0, y: 38, z: end * 75.4, ry: end < 0 ? Math.PI : 0 });
    b.box(0.45, 3, 0.2, VALVE_RED, { x: end * 0.7, y: 39, z: end * 75.6, rz: -end * 0.6 });
  }
  return b;
}

export function tank(): THREE.BufferGeometry {
  const b = vessel(WATER);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const reach = 20 + i % 4 * 7;
    b.add(new THREE.SphereGeometry(0.8 + i % 3 * 0.5, 6, 5), 0x70bab0,
      { x: Math.cos(a) * reach, y: 36 + i * 6.2, z: Math.sin(a) * reach });
  }
  return finish(b);
}

/** The creature was sculpted for a narrower tube. */
const BEING_SCALE = 1.25;

/** A translucent-looking deep-water creature with a hood, luminous sensory spots and curling feelers. */
export function being(): THREE.BufferGeometry {
  const b = new ColoredBuilder();
  b.add(new THREE.SphereGeometry(17, 16, 12), 0x102932, { x: 0, y: 10, z: 0, sy: 1.1, sz: 0.8 });
  b.add(new THREE.SphereGeometry(14, 14, 8), 0x296e66, { x: 0, y: 17, z: 0, sy: 0.91, sz: 0.84 });
  for (const side of SIDES) {
    b.add(new THREE.SphereGeometry(2.7, 10, 8), 0xbaffae, { x: side * 6, y: 10, z: 12, sy: 0.5, rz: side * 0.25 });
    for (let i = 0; i < 3; i++) {
      b.add(new THREE.SphereGeometry(1.2, 6, 4), 0x5ce0c4, { x: side * (9 + 2 * i), y: 17 - i, z: 9 - i });
    }
  }
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7;
    const path = new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, j) => new THREE.Vector3(
      Math.sin(a + j * 0.37) * (10 + 4 * Math.sin(j * 2 + a)), 3 - j * (6 + Math.sin(a)),
      Math.cos(a + j * 0.37) * (10 + 4 * Math.cos(j + a)))));
    b.add(new THREE.TubeGeometry(path, 14, 1.4, 6), i % 2 ? 0x163038 : 0x327d77);
  }
  return finish(b).scale(BEING_SCALE, BEING_SCALE, BEING_SCALE);
}

export function coreFrame(): THREE.BufferGeometry {
  return finish(vessel(0x145878));
}

const ROD_COUNT = 6;
const ROD_ORBIT_UNITS = 26;
export const COOLANT_RADIUS = 39;
export const COOLANT_HEIGHT = 86;

/** The spacers, drives and fuel move together. Vertex colours keep both fuel grades in one draw. */
export function coreRods() {
  const steel = new ColoredBuilder();
  const fuel = new ColoredBuilder();
  const primary = 0x6ae0ff;
  const hot = 0xd8f8ff;
  for (const y of [34, 122]) steel.cylinder(44, 44, 3.5, 22, VESSEL_STEEL, { x: 0, y, z: 0 });
  steel.cylinder(41, 41, 2, 22, VESSEL_STEEL, { x: 0, y: GLASS_MIDDLE, z: 0 });
  fuel.cylinder(5.5, 5.5, 86, 12, hot, { x: 0, y: GLASS_MIDDLE, z: 0 });
  for (const y of [38, 118]) steel.cylinder(7.2, 7.2, 4.5, 12, VESSEL_STEEL, { x: 0, y, z: 0 });
  steel.cylinder(3.4, 3.4, 14, 10, VESSEL_STEEL, { x: 0, y: 142, z: 0 });
  for (let i = 0; i < ROD_COUNT; i++) {
    const a = i * TAU / ROD_COUNT;
    const x = Math.cos(a) * ROD_ORBIT_UNITS;
    const z = Math.sin(a) * ROD_ORBIT_UNITS;
    fuel.cylinder(4.4, 4.4, 84, 10, i % 2 ? hot : primary, { x, y: GLASS_MIDDLE, z });
    for (const y of [52, 104]) steel.cylinder(5.6, 5.6, 3.2, 10, VESSEL_STEEL, { x, y, z });
    steel.cylinder(5.4, 5.4, 5, 10, VESSEL_STEEL, { x, y: 124, z });
    steel.cylinder(2.6, 2.6, 10, 8, VESSEL_STEEL, { x, y: 145, z });
  }
  return { steel: finish(steel), fuel: finish(fuel) };
}
