import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BASE_FURNITURE, isCaskDrum, type FurniturePlace } from '../../../../shared/src/maps/base/furniture.ts';
import { ColoredBuilder } from './base-hazard-shared.ts';

const DARK = 0x222e36;
const STEEL = 0x98a7aa;
const PAINT = 0xdce4df;
const TEAL = 0x53ffcf;
const YELLOW = 0xf2bc34;
const SIDES = [-1, 1];
const HALF_PI = Math.PI / 2;

function consoleDesk(b: ColoredBuilder, lit: ColoredBuilder, detail: boolean): void {
  const blue = 0x465967;
  b.box(84, 4, 36, DARK, { x: 0, y: 2, z: 1.5 });
  b.box(88, 30, 39.5, blue, { x: 0, y: 19, z: 1 });
  b.box(87, 5, 25, DARK, { x: 0, y: 36, z: -8.5, rx: -0.24 });
  b.box(86, 6, 16, blue, { x: 0, y: 36, z: 12 });
  b.box(86, 17.5, 20.5, blue, { x: 0, y: 46.8, z: 10.2 });
  b.box(87, 1.8, 9, DARK, { x: 0, y: 55.1, z: -2.5 });
  for (const x of [-31, 0, 31]) {
    const width = x ? 20 : 34;
    b.box(width, 14, 2, DARK, { x, y: 47, z: -0.6 });
    lit.box(width - 2, 11, 0.6, 0x116058, { x, y: 47, z: -1.95 });
    for (let i = 0; i < (detail ? 6 : 3); i++) {
      const w = (width - 5) * (1 - (i % 3) * 0.2);
      lit.box(w, 0.7, 0.5, i === 1 ? 0x7ccaff : TEAL, { x: x + (width - 5 - w) / 2, y: 51 - i * 1.55, z: -2.6 });
    }
  }
  for (const s of SIDES) {
    b.box(10, 4.5, 1, YELLOW, { x: s * 36, y: 7.5, z: -19 });
    lit.cylinder(1.45, 1.45, 1, 10, PAINT, { x: s * 19, y: 50, z: -0.5, rx: HALF_PI });
    if (detail) {
      for (let i = 0; i < 6; i++) b.box(1, 1.4, 20, DARK, { x: s * 44, y: 13 + i * 3.2, z: 2 });
      for (let i = -1; i <= 1; i++) b.box(1.3, 5, 0.6, DARK, { x: s * 36 + i * 3, y: 7.5, z: -19.9, rz: 0.45 });
    }
    for (let i = 0; i < 4; i++) b.box(2, 25, 1, DARK, { x: s * (7 + i * 9), y: 18, z: 21 });
  }
  for (const x of [-29, -10]) for (let i = 0; i < 5; i++) for (let j = 0; j < (detail ? 4 : 2); j++) {
    lit.box(1.9, 1.2, 1.9, [TEAL, YELLOW, 0xff4742, PAINT][(i + j) % 4],
      { x: x + i * 3, y: 37.4 + j * 0.73, z: -15 + j * 3, rx: -0.24 });
  }
  b.box(11.5, 4.2, 15, YELLOW, { x: 26, y: 39.5, z: -8.5, rx: -0.24 });
  b.box(2.6, 2.2, 12.2, DARK, { x: 26, y: 41.2, z: -8.5, rx: -0.24 });
  b.cylinder(0.9, 0.9, 10, 8, STEEL, { x: 26, y: 45, z: -10.5, rx: -0.42 });
  b.cylinder(1.7, 1.7, 10, 10, 0xe03726, { x: 26, y: 49, z: -12.3, rz: HALF_PI });
}

function serverRack(b: ColoredBuilder, lit: ColoredBuilder, detail: boolean): void {
  b.box(37, 90, 38, 0x364149, { x: 0, y: 46, z: 1 });
  for (const y of [0.75, 91.25]) b.box(38, 1.5, 41, DARK, { x: 0, y, z: 0 });
  for (const x of [-18, 18]) b.box(2, 89, 3, STEEL, { x, y: 46, z: -19.5 });
  for (let i = 0; i < 22; i++) {
    const y = 4 + i * 4;
    b.box(33, 3.4, 2, 0x172025, { x: 0, y, z: -19 });
    lit.box(1, 0.8, 0.6, i % 5 === 3 ? YELLOW : 0x5fff8a, { x: 15, y, z: -20.4 });
    if (detail) {
      for (let j = 0; j < 9; j++) b.box(1.4, 1.7, 0.6, 0x414f54, { x: j * 2.8 - 14, y, z: -20.4 });
      b.box(3, 0.7, 0.7, STEEL, { x: 11.5, y, z: -20.4 });
    }
  }
}

function labBench(b: ColoredBuilder, lit: ColoredBuilder, detail: boolean, seed: number): void {
  b.box(80, 2.2, 38, DARK, { x: 0, y: 36.9, z: 0 });
  b.box(79, 4.8, 1.5, DARK, { x: 0, y: 40.2, z: 18 });
  for (const x of [-27, 27]) {
    b.box(22, 33.8, 33, 0xa7b8b7, { x, y: 18.9, z: 0.5 });
    for (const z of [-14, 14]) b.box(19, 2, 3, DARK, { x, y: 1, z });
    for (const y of x < 0 ? [8, 18, 28] : [18]) {
      b.box(19.6, x < 0 ? 8.8 : 29.6, 1.2, PAINT, { x, y, z: -16.5 });
      b.box(8, 1, 1, DARK, { x, y: y + 2, z: -17.7 });
    }
  }
  b.box(34, 26, 1.2, PAINT, { x: 0, y: 21.5, z: 16 });
  const flip = seed % 2 ? -1 : 1;
  const x = flip * 22;
  b.box(9, 1, 7, DARK, { x, y: 38.5, z: 6 });
  b.box(2, 5, 2, STEEL, { x, y: 41, z: 6 });
  b.box(22, 12, 2, DARK, { x, y: 49, z: 5.5 });
  lit.box(20, 10, 0.6, flip > 0 ? 0x207fa3 : 0x288d83, { x, y: 49, z: 4.1 });
  const mx = -flip * (17 + seed * 0.65);
  b.box(10, 1, 11, STEEL, { x: mx, y: 38.5, z: 0 });
  b.box(3, 11, 2, PAINT, { x: mx, y: 44, z: 4 });
  b.box(9, 1, 8, DARK, { x: mx, y: 42, z: -0.5 });
  b.box(3, 3, 7, PAINT, { x: mx, y: 49, z: 1.5 });
  b.cylinder(1.4, 1.4, 9, 8, DARK, { x: mx, y: 50, z: -2, rx: -0.4 });
  b.box(12, 3, 4, STEEL, { x: 0, y: 39.5, z: 8 });
  for (let i = 0; i < 4; i++) {
    b.cylinder(1, 1, 5, 6, [TEAL, 0xeb6850, YELLOW][(i + seed) % 3], { x: i * 3 - 4.5, y: 43, z: 8 });
    if (detail) {
      lit.box(15 - i * 2, 0.6, 0.5, TEAL, { x, y: 52 - i * 2, z: 3.4 });
      b.box(11, 0.7, 0.6, DARK, { x: 27, y: 8 + i * 2, z: -17.5 });
    }
  }
}

function hospitalBed(b: ColoredBuilder): void {
  for (const s of SIDES) {
    for (const z of [-33, 33]) {
      b.cylinder(2.4, 2.4, 1.6, 8, DARK, { x: s * 16, y: 2.4, z, rz: HALF_PI });
      b.box(2.4, 3, 2.4, STEEL, { x: s * 16, y: 5, z });
    }
    b.box(2, 2, 72, STEEL, { x: s * 16, y: 7, z: 0 });
    b.box(34, 1.8, 2, STEEL, { x: 0, y: 7, z: s * 31 });
    b.box(1, 2, 57, 0x6e969e, { x: s * 19.5, y: 28, z: 0 });
    for (const z of [-27, 27]) b.box(1.8, 16, 1.8, STEEL, { x: s * 19.5, y: 20, z });
    b.box(38, s < 0 ? 24 : 6, 1.2, PAINT, { x: 0, y: s < 0 ? 24 : 15, z: s * 38.4 });
  }
  b.box(7, 5, 64, STEEL, { x: 0, y: 9.5, z: 0 });
  b.box(39, 1.2, 75.6, STEEL, { x: 0, y: 12.6, z: 0 });
  b.box(33, 6.4, 71, 0xabcacc, { x: 0, y: 16.4, z: 0 });
  b.box(32, 4.4, 13, 0xabcacc, { x: 0, y: 21.8, z: -31 });
  b.box(22, 4.2, 12, PAINT, { x: 0, y: 26.1, z: -31 });
}

function curtain(b: ColoredBuilder, _: ColoredBuilder, detail: boolean): void {
  const folds = detail ? 54 : 24;
  const cloth = new THREE.PlaneGeometry(72, 93, folds, 1);
  const p = cloth.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const z = p.getX(i);
    p.setXYZ(i, 2 * Math.sin(z * Math.PI / 4) + z * 0.08, p.getY(i) + 46.5, z);
  }
  cloth.computeVertexNormals();
  const back = cloth.clone().rotateY(Math.PI);
  b.add(cloth.translate(0.3, 0, 0), 0x83b7ad);
  b.add(back.translate(-0.3, 0, 0), 0x83b7ad);
  b.box(1.2, 1.6, 72, STEEL, { x: 0, y: 95.2, z: 0 });
  for (let z = -32; z <= 32; z += 8) {
    b.box(1, 1.6, Math.abs(z * 0.08) + 1, STEEL, { x: z * 0.04, y: 93.7, z, ry: HALF_PI });
  }
}

function morgueTable(b: ColoredBuilder): void {
  b.box(38, 2, 76, STEEL, { x: 0, y: 33, z: 0 });
  b.box(30, 2, 56, STEEL, { x: 0, y: 4, z: 0 });
  b.cylinder(3.2, 3.2, 27, 12, STEEL, { x: 0, y: 18.5, z: 0 });
  for (const s of SIDES) {
    b.box(1.2, 1.6, 75.2, PAINT, { x: s * 19.4, y: 34.2, z: 0 });
    b.box(40, 1.6, 1, PAINT, { x: 0, y: 34.2, z: s * 38.5 });
    for (const z of [-23, 23]) b.cylinder(2.4, 2.4, 1.6, 8, DARK, { x: s * 13, y: 2.4, z, rz: HALF_PI });
  }
  const sheet = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, HALF_PI);
  b.add(sheet, 0xc5cbc5, { x: 0, y: 34, z: 0, sx: 16, sy: 6.79, sz: 35 });
}

function morgueDrawers(b: ColoredBuilder): void {
  b.box(66, 100, 31, DARK, { x: 0, y: 50, z: -0.5 });
  for (const x of [-22, 0, 22]) for (let i = 0; i < 6; i++) {
    const y = 9 + i * 16.4;
    b.box(21.2, 15.2, 1, STEEL, { x, y, z: 15.5 });
    b.box(9, 1, 1, DARK, { x, y: y + 4.8, z: 16.5 });
    b.box(6, 1.6, 0.5, PAINT, { x: x + 6, y: y - 5, z: 16.3 });
  }
}

function medicineCabinet(b: ColoredBuilder, _: ColoredBuilder, detail: boolean): void {
  b.box(66, 100, 1, 0x768a86, { x: 0, y: 50, z: -15.5 });
  for (const s of SIDES) {
    b.box(1.2, 100, 31, PAINT, { x: s * 32.4, y: 50, z: 0.5 });
    b.box(1.4, 96, 1, PAINT, { x: s, y: 50, z: 15.5 });
    b.box(1, 16, 1, STEEL, { x: s, y: 51, z: 16.5 });
  }
  for (const y of [1, 99]) b.box(63.6, 2, 31, PAINT, { x: 0, y, z: 0.5 });
  for (const y of [22, 42, 62, 82]) {
    b.box(63.6, 1, 29, PAINT, { x: 0, y, z: 0 });
    for (let i = 0; i < 7; i++) {
      const x = -26 + i * 8.6;
      const z = i % 2 ? -4 : 4;
      b.cylinder(1.6, 1.8, 6, 6, (i + y) % 3 ? 0xa45c28 : PAINT, { x, y: y + 3.5, z });
      if (detail) b.cylinder(1.1, 1.1, 1.4, 6, DARK, { x, y: y + 7.2, z });
    }
  }
}

function shelf(b: ColoredBuilder, _: ColoredBuilder, detail: boolean, seed: number): void {
  const iron = 0x788175;
  const goods = [0x826641, 0x65784c, 0x99874e, 0x56666a];
  for (const x of [-75, 0, 75]) for (const z of [-15, 15]) b.box(4, 104, 4, iron, { x, y: 52, z });
  for (const y of [4, 38, 72, 102]) b.box(152, 3, 32, iron, { x: 0, y: y + 1.5, z: 0 });
  for (let i = 0; i < 9; i++) {
    const x = (i % 3 - 1) * 50;
    const h = 18 + i % 2 * 6;
    const y = 7 + Math.floor(i / 3) * 34 + h / 2;
    b.box(32 + i % 2 * 8, h, 24, goods[(i + seed) & 3], { x, y, z: 0 });
    if (detail) {
      for (const s of SIDES) {
        b.box(2, h - 1, 25, DARK, { x: x + s * 11, y, z: 0 });
        b.box(10, 5, 0.6, 0xe3d7ac, { x, y, z: s * 12.4 });
      }
    }
  }
}

function pump(b: ColoredBuilder, _: ColoredBuilder, detail: boolean): void {
  const blue = 0x235986;
  const segments = detail ? 28 : 12;
  b.box(56, 4, 56, blue, { x: 0, y: 2, z: 0 });
  b.box(16, 12, 40, blue, { x: 0, y: 10, z: 0 });
  b.box(10, 8, 20, blue, { x: 0, y: 19, z: 6 });
  b.cylinder(22, 22, 14, segments, blue, { x: 0, y: 36, z: -19, rx: HALF_PI });
  b.cylinder(12.5, 12.5, 2, segments, DARK, { x: 0, y: 36, z: -27, rx: HALF_PI });
  b.cylinder(14, 14, 36, segments, blue, { x: 0, y: 36, z: 6, rx: HALF_PI });
  b.cylinder(15, 15, 2, segments, STEEL, { x: 0, y: 36, z: -10, rx: HALF_PI });
  b.cylinder(12.5, 12.5, 4, segments, blue, { x: 0, y: 36, z: 26, rx: HALF_PI });
  b.cylinder(6.5, 6.5, 21, segments, blue, { x: 0, y: 67.5, z: -19 });
  b.cylinder(9, 9, 2, segments, STEEL, { x: 0, y: 79, z: -19 });
  b.box(6, 2, 1.4, STEEL, { x: 8, y: 70, z: -19 });
  b.cylinder(4.5, 4.5, 2.4, 12, DARK, { x: 11.5, y: 70, z: -19, rx: HALF_PI });
  b.cylinder(3.9, 3.9, 0.5, 12, PAINT, { x: 11.5, y: 70, z: -20.5, rx: HALF_PI });
  if (!detail) return;
  b.box(0.5, 3, 0.5, DARK, { x: 12, y: 71, z: -21.1, rz: -0.5 });
  for (let i = 0; i < 8; i++) {
    const x = Math.cos(i * Math.PI / 4);
    const y = Math.sin(i * Math.PI / 4);
    b.box(1.6, 1.6, 30, blue, { x: x * 14.4, y: 36 + y * 14.4, z: 6 });
    b.cylinder(0.8, 0.8, 1, 6, STEEL, { x: x * 10, y: 36 + y * 10, z: -28.5, rx: HALF_PI });
  }
}

function drum(b: ColoredBuilder, _: ColoredBuilder, detail: boolean, _seed: number, kind: FurniturePlace['kind']): void {
  const toxic = kind === 'toxic';
  const paint = toxic ? 0x315630 : 0xeaa92a;
  const segments = detail ? 24 : 10;
  const profile = [
    [0, 0], [14.7, 0], [14.4, 2], [14.4, 13.4], [15, 14.3], [15, 15.2],
    [14.4, 16], [14.4, 28], [15, 28.8], [15, 29.7], [14.4, 30.6], [14.4, 42],
    [14.9, 43.6], [13.7, 43.2], [0, 43.2],
  ];
  b.add(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), paint);
  b.add(new THREE.CylinderGeometry(14.9, 14.9, 12, segments, 1, true), 0x1b2122, { x: 0, y: 22, z: 0 });
  b.cylinder(1.7, 1.85, 1, 6, STEEL, { x: -5.3, y: 43.5, z: -4.3 });
  b.box(12, 11, 0.6, toxic ? 0xc7f140 : YELLOW, { x: 0, y: 22, z: 15.3 });
  if (toxic) {
    for (const s of SIDES) b.box(1.5, 10, 0.5, DARK, { x: 0, y: 22, z: 16 + s * 0.25, rz: s * 0.8 });
  } else {
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3;
      b.box(3.2, 2.8, 0.5, DARK, { x: 3.3 * Math.sin(a), y: 22 - 3.3 * Math.cos(a), z: 16, rz: a });
    }
    b.cylinder(1, 1, 0.5, 6, DARK, { x: 0, y: 22, z: 16, rx: HALF_PI });
  }
  if (detail) {
    b.cylinder(1, 1, 1, 8, STEEL, { x: 6, y: 43.5, z: 4.8 });
    b.add(new THREE.TorusGeometry(14.6, 0.4, 5, 24), STEEL, { x: 0, y: 43.6, z: 0, rx: HALF_PI });
  }
}

// ShockHazards owns the swinging doors and their warning colours.
function fuseBox(b: ColoredBuilder, _: ColoredBuilder, detail: boolean): void {
  b.box(40, 60, 1, DARK, { x: 0, y: 0, z: 1 });
  for (const side of SIDES) {
    b.box(1, 60, 10.5, 0x65726e, { x: side * 19.5, y: 0, z: 6.75 });
    b.box(38, 1, 10.5, 0x65726e, { x: 0, y: side * 29.5, z: 6.75 });
  }
  for (const y of [19, 1, -17]) {
    b.box(34, 7, 3, STEEL, { x: 0, y, z: 3 });
    if (!detail) continue;
    for (let i = 0; i < 9; i++) {
      const x = i * 3.5 - 14;
      b.box(3, 6, 1, i === 3 ? DARK : PAINT, { x, y, z: 5 });
      b.box(1, 2.4, 1, DARK, { x, y: y + 1, z: 6 });
    }
  }
}

const models = {
  fuseBox,
  consoleDesk, serverRack, labBench, hospitalBed, curtain,
  medicineCabinet, morgueTable, morgueDrawers, shelf, pump, rad: drum, toxic: drum,
};

export function furnitureModel(place: FurniturePlace, detail: boolean): THREE.BufferGeometry[] {
  const body = new ColoredBuilder();
  const screens = new ColoredBuilder();
  models[place.kind](body, screens, detail, place.seed, place.kind);
  const parts = [body.merge(), screens.merge()].filter((g) => g !== null);
  for (const g of parts) g.rotateY(place.yaw).translate(place.x, place.y, place.z);
  return parts;
}

/** Every place but the cask drums, which the hazard view draws so they can tip. */
export const STANDING_FURNITURE: readonly FurniturePlace[] = BASE_FURNITURE.filter((place) => !isCaskDrum(place));

export class BaseFurnitureView {
  readonly group = new THREE.Group();
  private readonly body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.67 });
  private readonly screens = new THREE.MeshBasicMaterial({ vertexColors: true });
  private readonly meshes: THREE.Mesh[] = [];
  private detail?: boolean;

  constructor(detail: boolean) {
    this.group.name = 'base-furniture';
    this.setQuality(detail);
  }

  setQuality(detail: boolean): void {
    if (detail === this.detail) return;
    this.clear();
    this.detail = detail;
    const parts = STANDING_FURNITURE.map((place) => furnitureModel(place, detail));
    for (const [i, material] of [this.body, this.screens].entries()) {
      const pieces = parts.map((pair) => pair[i]).filter(Boolean);
      const merged = mergeGeometries(pieces, false);
      for (const piece of pieces) piece.dispose();
      if (!merged) throw new Error('Cannot merge base furniture');
      const mesh = new THREE.Mesh(merged, material);
      this.meshes.push(mesh);
      this.group.add(mesh);
    }
  }

  update(powered: boolean, lightShare: number): void {
    this.screens.color.setScalar(powered ? lightShare : 0.02);
  }

  private clear(): void {
    for (const mesh of this.meshes) mesh.geometry.dispose();
    this.meshes.length = 0;
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    this.body.dispose();
    this.screens.dispose();
    this.group.removeFromParent();
  }
}
