import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BARRACKS_OPEN_FURNITURE } from '../../../../shared/src/maps/base/rooms.ts';

const PI = Math.PI;
const TAU = PI * 2;

/** Colours matching `retomada/preview/dorm/codex.txt` and `RM.bunkBed`. */
const COLOR_WOOD = 0x674931;
const COLOR_EDGE = 0x382e26;
const COLOR_IRON = 0x414849;
const COLOR_STEEL = 0x99a7a5;
const COLOR_BUNK_STEEL = 0x48504d;
const COLOR_BLACK = 0x212527;
const COLOR_OLIVE = 0x535d40;
const COLOR_WEBBING = 0x868064;
const COLOR_CLOTH = 0x596974;
const COLOR_BRASS = 0xb29a58;
const COLOR_CREAM = 0xddd4ad;
const COLOR_RUST = 0x933a30;
const COLOR_THREAD = 0xc33128;
const COLOR_GREEN = 0x28583e;
const COLOR_GUITAR = 0xb97e43;
const COLOR_PILLOW = 0xdbe0e2;
const COLOR_LAMP_BULB = 0xffe5ae;
const COLOR_LAMP_EMISSIVE = 0xffc875;

const LAMP_EMISSIVE_POWERED = 0.95;
const LAMP_EMISSIVE_BLACKOUT = 0.05;

const ATLAS_W = 2048;
const ATLAS_H = 1024;

type PrintId = 'base-plan' | 'notice-board' | 'cracked-glass' | 'dial';

interface AtlasRegion {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const ATLAS_REGIONS: Readonly<Record<PrintId, AtlasRegion>> = {
  'base-plan': { x: 0, y: 0, w: 1024, h: 512 },
  'notice-board': { x: 1024, y: 0, w: 1024, h: 640 },
  'cracked-glass': { x: 0, y: 512, w: 512, h: 384 },
  dial: { x: 512, y: 512, w: 128, h: 128 },
};

/**
 * Preview barracks furniture (`v22-dorm.js`) that stands in walkable open floor with no solid in
 * `shared/src/maps/base/rooms.ts`. Omitted from `BaseDormView` until solids are added to the map.
 */
export interface DormFurnitureFootprint {
  readonly kind: 'cardTable' | 'footlocker' | 'bunkSouth';
  readonly side: 'west' | 'east';
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
}

function makeFurnitureFootprints(): readonly DormFurnitureFootprint[] {
  const list: DormFurnitureFootprint[] = [];
  for (const k of [1, -1] as const) {
    const side = k > 0 ? 'west' : 'east';
    for (const item of BARRACKS_OPEN_FURNITURE) {
      const x = item.x * k;
      const z = item.z * k;
      list.push({
        kind: item.kind,
        side,
        minX: x - item.halfX,
        minY: item.minY,
        minZ: z - item.halfZ,
        maxX: x + item.halfX,
        maxY: item.maxY,
        maxZ: z + item.halfZ,
      });
    }
  }
  return list;
}

/** World-space footprints of open-floor furniture that has map collision but no detailed dorm-view model yet. */
export const DORM_FURNITURE_FOOTPRINTS: readonly DormFurnitureFootprint[] = makeFurnitureFootprints();

/** Existing north bunk bed centres from `shared/src/maps/base/rooms.ts` (`x = (-1240 + 32) * 1.4`, `(-1150 + 32) * 1.4`). */
const EXISTING_BUNK_CENTRES: readonly (readonly [number, number])[] = [
  [-1691.2, -1309],
  [-1565.2, -1309],
];

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function normalizeGeo(source: THREE.BufferGeometry, keepUv: boolean): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (geo !== source) source.dispose();
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!keepUv) geo.deleteAttribute('uv');
  return geo;
}

function beveledBox(w: number, h: number, d: number, bevel: number): THREE.BufferGeometry {
  const b = Math.min(bevel, w * 0.25, h * 0.25, d * 0.25);
  const hw = w / 2 - b;
  const hh = h / 2 - b;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();
  const depth = Math.max(0.1, d - b * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 1,
    curveSegments: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

function createGuitarBodyGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(-6, 0, -8, 4, -6, 8);
  s.bezierCurveTo(-3.5, 11, -3.7, 11.5, -4.8, 14);
  s.bezierCurveTo(-6.1, 19, 6.1, 19, 4.8, 14);
  s.bezierCurveTo(3.7, 11.5, 3.5, 11, 6, 8);
  s.bezierCurveTo(8, 4, 6, 0, 0, 0);
  return new THREE.ExtrudeGeometry(s, {
    depth: 2.7,
    bevelEnabled: true,
    bevelSize: 0.28,
    bevelThickness: 0.25,
    bevelSegments: 2,
    curveSegments: 10,
  });
}

class ColoredMeshBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];

  addMatrix(source: THREE.BufferGeometry, color: number, matrix: THREE.Matrix4): void {
    const geo = normalizeGeo(source, false);
    geo.applyMatrix4(matrix);
    const rgb = new THREE.Color(color);
    const count = geo.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) rgb.toArray(colors, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.pieces.push(geo);
  }

  merge(): THREE.BufferGeometry | null {
    if (this.pieces.length === 0) return null;
    const merged = mergeGeometries(this.pieces, false);
    for (const p of this.pieces) p.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge barracks furniture geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

class PrintAtlasBuilder {
  private readonly pieces: THREE.BufferGeometry[] = [];

  addPlane(id: PrintId, w: number, h: number, matrix: THREE.Matrix4): void {
    const reg = ATLAS_REGIONS[id];
    const u0 = reg.x / ATLAS_W;
    const u1 = (reg.x + reg.w) / ATLAS_W;
    const vTop = 1 - reg.y / ATLAS_H;
    const vBot = 1 - (reg.y + reg.h) / ATLAS_H;

    const geo = normalizeGeo(new THREE.PlaneGeometry(w, h), true);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) > 0.5 ? u1 : u0, uv.getY(i) > 0.5 ? vTop : vBot);
    }
    geo.applyMatrix4(matrix);
    this.pieces.push(geo);
  }

  merge(): THREE.BufferGeometry | null {
    if (this.pieces.length === 0) return null;
    const merged = mergeGeometries(this.pieces, false);
    for (const p of this.pieces) p.dispose();
    this.pieces.length = 0;
    if (!merged) throw new Error('Failed to merge barracks print geometry');
    merged.computeBoundingSphere();
    return merged;
  }
}

interface DormCollectors {
  readonly matte: ColoredMeshBuilder;
  readonly metal: ColoredMeshBuilder;
  readonly bulb: ColoredMeshBuilder;
  readonly prints: PrintAtlasBuilder;
}

type Finish = 'matte' | 'metal' | 'bulb';

const UP = new THREE.Vector3(0, 1, 0);

function composeLocal(
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  rx = 0,
  ry = 0,
  rz = 0,
  order: THREE.EulerOrder = 'XYZ',
): THREE.Matrix4 {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order)),
    new THREE.Vector3(sx, sy, sz),
  );
  return m.premultiply(parent);
}

function addBox(
  col: DormCollectors,
  finish: Finish,
  color: number,
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): void {
  col[finish].addMatrix(new THREE.BoxGeometry(w, h, d), color, composeLocal(parent, x, y, z));
}

function addOval(
  col: DormCollectors,
  finish: Finish,
  color: number,
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): void {
  col[finish].addMatrix(new THREE.SphereGeometry(0.5, 14, 10), color, composeLocal(parent, x, y, z, w, h, d));
}

function addCyl(
  col: DormCollectors,
  finish: Finish,
  color: number,
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  topRatio = 1,
): void {
  col[finish].addMatrix(
    new THREE.CylinderGeometry(radius * topRatio, radius, height, 14),
    color,
    composeLocal(parent, x, y, z),
  );
}

function addRod(
  col: DormCollectors,
  finish: Finish,
  color: number,
  parent: THREE.Matrix4,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  radius: number,
): void {
  const axis = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = axis.length();
  if (length < 1e-4) return;
  const quat = new THREE.Quaternion().setFromUnitVectors(UP, axis.normalize());
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5),
    quat,
    new THREE.Vector3(1, 1, 1),
  );
  m.premultiply(parent);
  col[finish].addMatrix(new THREE.CylinderGeometry(radius, radius, length, 10), color, m);
}

function addPrint(
  col: DormCollectors,
  id: PrintId,
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  flat = false,
  angle = 0,
): void {
  const m = composeLocal(parent, x, y, z, 1, 1, 1, flat ? -PI / 2 : 0, 0, angle);
  col.prints.addPlane(id, w, h, m);
}

function addCup(
  col: DormCollectors,
  finish: Finish,
  color: number,
  parent: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  radius: number,
  handle: boolean,
): void {
  addCyl(col, finish, color, parent, x, y + radius, z, radius, radius * 2);
  // Dark coffee disc sits 0.08 u proud of the mug rim so the caps never share a plane.
  addCyl(col, 'matte', COLOR_EDGE, parent, x, y + radius * 2 + 0.1, z, radius * 0.78, 0.1);
  if (handle) {
    col[finish].addMatrix(
      new THREE.TorusGeometry(1, 0.22, 6, 14),
      color,
      composeLocal(parent, x + radius, y + radius, z, radius * 0.67, radius * 0.73, radius * 0.67),
    );
  }
}

/** Detailed preview card table, built from separated pieces so its thin tabletop layers do not overlap. */
function addCardTable(col: DormCollectors, root: THREE.Matrix4): void {
  addBox(col, 'metal', COLOR_IRON, root, 0, 26.9, 0, 40, 1.8, 40);
  addBox(col, 'matte', COLOR_OLIVE, root, 0, 27.9, 0, 39, 0.25, 39);
  for (const x of [-15, 15]) {
    addRod(col, 'metal', COLOR_IRON, root, [x, 1.2, -15], [x, 26.2, 13], 0.7);
    addRod(col, 'metal', COLOR_IRON, root, [x, 1.2, 15], [x, 26.2, -13], 0.7);
  }
  addCup(col, 'metal', COLOR_STEEL, root, -14, 28.02, -1, 1.7, false);
  addCup(col, 'metal', COLOR_STEEL, root, 13, 28.02, 10, 1.85, false);
  addCyl(col, 'metal', COLOR_STEEL, root, 11, 28.55, -5, 3, 1);
  addCyl(col, 'matte', COLOR_BLACK, root, 11, 29.07, -5, 2.35, 0.08);
  addCardChair(col, composeLocal(root, -1, 0, 31, 1, 1, 1, 0, PI - 0.13, 0));
  addCardChair(col, composeLocal(root, 34, 6.95, -2, 1, 1, 1, 0, 0, -PI / 2));
  for (const [index, [x, z, angle, color]] of ([
    [-5, 2, -0.25, 0xa43832], [0, 1, 0.15, 0x273338], [3, -5, -0.5, 0xa43832],
    [-8, 12, -0.18, 0x273338], [-5, 12.5, 0.14, 0xa43832], [8, -12, 2.85, 0x273338],
  ] as const).entries()) {
    addBox(col, 'matte', color, composeLocal(root, x, 28.25 + index * 0.025, z, 1, 1, 1, -PI / 2, 0, angle), 0, 0, 0, 3.4, 5, 0.16);
  }
}

/** A standing or toppled olive card chair, with the same joint layout as the preview. */
function addCardChair(col: DormCollectors, root: THREE.Matrix4): void {
  addBox(col, 'matte', COLOR_OLIVE, root, 0, 12, 0, 13, 1.3, 12);
  addBox(col, 'matte', COLOR_OLIVE, root, 0, 21, -5.5, 13, 5, 1);
  for (const x of [-5.8, 5.8]) {
    addRod(col, 'metal', COLOR_IRON, root, [x, 0.7, 6], [x, 23, -5.8], 0.55);
    addRod(col, 'metal', COLOR_IRON, root, [x, 0.7, -6], [x, 12, 5.5], 0.55);
  }
}

/** Open military footlocker with a raised lid and canvas gear, matching the preview model's silhouette. */
function addFootlocker(col: DormCollectors, root: THREE.Matrix4): void {
  addBox(col, 'matte', COLOR_OLIVE, root, 0, 0.8, 0, 34, 1.6, 18);
  for (const x of [-16.35, 16.35]) addBox(col, 'matte', COLOR_OLIVE, root, x, 7, 0, 1.3, 14, 18);
  for (const z of [-8.35, 8.35]) addBox(col, 'matte', COLOR_OLIVE, root, 0, 7, z, 32, 14, 1.3);
  for (const x of [-12, 12]) addBox(col, 'metal', COLOR_BRASS, root, x, 11.5, 9.45, 2.1, 3.2, 0.6);
  const lid = composeLocal(root, 0, 14, -9, 1, 1, 1, -0.76);
  addBox(col, 'matte', COLOR_OLIVE, lid, 0, 1, 9, 34, 2, 18);
  addBox(col, 'matte', COLOR_EDGE, lid, 0, -0.12, 9, 30, 0.25, 14);
  addBox(col, 'matte', COLOR_CLOTH, root, -5, 8.3, 0, 17, 4.7, 12);
  addBox(col, 'matte', COLOR_WEBBING, root, -4, 11.7, 0.8, 16, 2.4, 11);
  addBox(col, 'matte', COLOR_CLOTH, root, -5, 13.7, 1.4, 14.5, 1.7, 10);
}

/** Notice board mounted flush on the west/east outer barracks wall (`preview/dorm/codex.txt`). */
function addNoticeBoard(col: DormCollectors, root: THREE.Matrix4): void {
  addBox(col, 'matte', COLOR_WOOD, root, 0, 78, 0, 70, 44, 1.8);
  addPrint(col, 'notice-board', root, 0, 78, 1.05, 67.6, 41.6);
}

/** Map table standing directly against the outer wall beneath the notice board (`codex.txt`). */
function addMapTable(col: DormCollectors, root: THREE.Matrix4): void {
  // Tabletop `y = 29.4..32.0`, legs `0.1..29.3`, apron `25.1..29.1` (between legs), drawer `22.2..29.2` (forward of apron).
  addBox(col, 'matte', COLOR_WOOD, root, 0, 30.7, 0, 80, 2.6, 40);
  addBox(col, 'matte', COLOR_EDGE, root, 0, 27.1, -14, 69, 4, 4.6);
  for (const lx of [-36, 36]) {
    for (const lz of [-16, 16]) {
      addBox(col, 'metal', COLOR_IRON, root, lx, 14.7, lz, 2.5, 29.2, 2.5);
    }
  }
  addBox(col, 'matte', COLOR_WOOD, root, 25, 25.7, 3, 22, 7, 26);
  addBox(col, 'metal', COLOR_BRASS, root, 25, 25.7, 16.55, 7, 0.85, 0.9);

  // Unfolded tactical plan + red route thread & pins (`0.15` proud of tabletop).
  const plan = composeLocal(root, -6, 32.15, 2, 1, 1, 1, 0, -0.055, 0);
  addPrint(col, 'base-plan', plan, 0, 0, 0, 55, 29, true);
  const route: readonly (readonly [number, number, number])[] = [
    [-14, 0.56, -3],
    [-6, 0.56, -5.3],
    [7, 0.56, 4.1],
    [15.2, 0.56, 0.9],
  ];
  for (let i = 1; i < route.length; i++) addRod(col, 'matte', COLOR_THREAD, plan, route[i - 1], route[i], 0.16);
  for (const [px, py, pz] of route) addOval(col, 'matte', COLOR_RUST, plan, px, py, pz, 1.05, 1.05, 1.05);

  // Banker's lamp (green shade, brass arm, emissive bulb — zero THREE.Light).
  addOval(col, 'metal', COLOR_GREEN, root, -32, 32.95, -12, 9, 1.65, 7);
  addRod(col, 'metal', COLOR_BRASS, root, [-32, 33.2, -12], [-32, 44, -12], 0.65);
  addRod(col, 'metal', COLOR_BRASS, root, [-32, 44, -12], [-25, 46, -10], 0.58);
  addOval(col, 'metal', COLOR_GREEN, root, -25, 45.5, -10, 14, 5.4, 7);
  addOval(col, 'bulb', COLOR_LAMP_BULB, root, -25, 43.9, -9.35, 11.4, 2, 6.0);

  // Black rotary telephone + cream coffee mug.
  const phone = composeLocal(root, 28, 32.1, -9, 1, 1, 1, 0, -0.16, 0);
  addBox(col, 'matte', COLOR_BLACK, phone, 0, 1.25, 0, 13, 2.5, 9);
  addPrint(col, 'dial', phone, 1, 2.65, 0.8, 6.4, 6.4, true);
  addBox(col, 'matte', COLOR_BLACK, phone, 0, 3.9, -3, 11, 1.4, 2);
  for (const hx of [-5, 5]) addOval(col, 'matte', COLOR_BLACK, phone, hx, 3.3, -2.8, 3.4, 3, 3.8);
  addCup(col, 'matte', COLOR_CREAM, root, 29, 32.1, 9, 2.45, true);
}

/** Wall-mounted barracks washstand with steel basin, faucets, towel rail and cracked mirror (`codex.txt`). */
function addWashstand(col: DormCollectors, root: THREE.Matrix4): void {
  // Legs stop cleanly 0.1 below the counter underside (`33.3`) and 0.1 above floor (`0.1`).
  for (const lx of [-25, 25]) {
    for (const lz of [-7, 8]) {
      addBox(col, 'metal', COLOR_IRON, root, lx, 16.7, lz, 1.8, 33.2, 1.8);
    }
  }
  // Counter surround split with 0.1 clearances so no rim faces are coplanar.
  addBox(col, 'metal', COLOR_STEEL, root, 0, 34.6, -7, 60, 2.6, 8);
  for (const sx of [-27, 27]) addBox(col, 'metal', COLOR_STEEL, root, sx, 34.6, 4.4, 6, 2.6, 14.6);
  addBox(col, 'metal', COLOR_STEEL, root, 0, 34.6, 10.7, 47.6, 2.6, 2);
  // Basin bottom (`28.5..29.7`) and walls (`29.8..33.2`, clear of both bottom and counter top).
  addBox(col, 'metal', COLOR_STEEL, root, 0, 29.1, 3.5, 47, 1.2, 13);
  for (const sx of [-23.6, 23.6]) addBox(col, 'metal', COLOR_STEEL, root, sx, 31.5, 3.5, 1.3, 3.4, 12.8);
  for (const sz of [-3.4, 10]) addBox(col, 'metal', COLOR_STEEL, root, 0, 31.5, sz, 45.6, 3.4, 1.2);
  // Drain plug & trap pipes entering the wall.
  addCyl(col, 'metal', COLOR_IRON, root, 0, 29.85, 3, 1.55, 0.2);
  addRod(col, 'metal', COLOR_IRON, root, [0, 28.4, 3], [0, 18, 3], 1.4);
  addRod(col, 'metal', COLOR_IRON, root, [0, 18, 3], [0, 18, -11.5], 1.4);
  // Hot/cold taps & gooseneck spout.
  for (const fx of [-9, 9]) {
    addCyl(col, 'metal', COLOR_STEEL, root, fx, 37.9, -7, 1, 3.8);
    addBox(col, 'matte', COLOR_CREAM, root, fx, 40.3, -7, 4.5, 0.85, 1.1);
  }
  addRod(col, 'metal', COLOR_STEEL, root, [0, 36, -7], [0, 42, -7], 0.8);
  addRod(col, 'metal', COLOR_STEEL, root, [0, 42, -7], [0, 41, -1], 0.8);
  addRod(col, 'metal', COLOR_STEEL, root, [0, 41, -1], [0, 39.6, -1], 0.8);
  // Wall mirror frame + cracked glass print (`0.15` proud of frame front `-10.2`).
  addBox(col, 'metal', COLOR_IRON, root, 0, 60, -11, 48, 36, 1.6);
  addPrint(col, 'cracked-glass', root, 0, 60, -10.05, 46, 34);
  // Towel rail & hanging cloth towel with webbing band (`0.15` proud of towel face).
  addRod(col, 'metal', COLOR_STEEL, root, [13, 33, 13], [27, 33, 13], 0.65);
  addBox(col, 'matte', COLOR_CLOTH, root, 20, 26.8, 13.4, 10.5, 12.8, 1);
  addBox(col, 'matte', COLOR_WEBBING, root, 20, 21.8, 14.1, 10.5, 0.65, 0.25);
}

/** Kit pile (duffel bag, boots, helmet and leaning acoustic guitar) beside the north lockers (`codex.txt`). */
function addKitPile(col: DormCollectors, root: THREE.Matrix4): void {
  addOval(col, 'matte', COLOR_OLIVE, root, -5, 6.4, -1, 36, 12.6, 15);
  for (const sx of [-14, 3]) addOval(col, 'matte', COLOR_WEBBING, root, sx, 6.5, -1, 3.1, 12.8, 14.4);
  addRod(col, 'matte', COLOR_WEBBING, root, [-10, 12.1, -1], [-8, 14.1, -1], 0.65);
  addRod(col, 'matte', COLOR_WEBBING, root, [-8, 14.1, -1], [-3, 14.1, -1], 0.65);
  addRod(col, 'matte', COLOR_WEBBING, root, [-3, 14.1, -1], [-1, 12.1, -1], 0.65);

  // Pair of combat boots resting 0.1 above floor.
  for (const bx of [-20, -13]) {
    const boot = composeLocal(root, bx, 0.1, 10, 1, 1, 1, 0, bx === -20 ? -0.12 : 0.18, 0);
    addOval(col, 'matte', COLOR_BLACK, boot, 0, 1.2, 1, 5.8, 2.4, 10);
    addOval(col, 'matte', COLOR_EDGE, boot, 0, 2.7, 1, 5.6, 4, 9.8);
    addCyl(col, 'matte', COLOR_EDGE, boot, 0, 5.7, -1.3, 2.6, 7, 0.94);
    addCyl(col, 'matte', COLOR_BLACK, boot, 0, 9.3, -1.3, 2, 0.16);
    for (const ly of [4.7, 6.3]) addBox(col, 'matte', COLOR_WEBBING, boot, 0, ly, 1.25, 2.8, 0.38, 0.45);
  }

  // Steel military helmet (hemisphere dome + brim).
  col.matte.addMatrix(
    new THREE.SphereGeometry(1, 18, 10, 0, TAU, 0, PI / 2),
    COLOR_OLIVE,
    composeLocal(root, 8, 2.1, 8, 7.2, 6.1, 6.6),
  );
  addOval(col, 'matte', COLOR_OLIVE, root, 8, 2.0, 8, 15.5, 1.2, 14.8);

  // Leaning acoustic guitar (`codex.txt`).
  const guitar = composeLocal(root, 17, 1.0, 7, 1, 1, 1, -0.32, 0, 0.28, 'ZXY');
  col.matte.addMatrix(createGuitarBodyGeometry(), COLOR_GUITAR, guitar);
  addOval(col, 'matte', COLOR_EDGE, guitar, 0, 12, 3.12, 4.3, 4.3, 0.22);
  addBox(col, 'matte', COLOR_EDGE, guitar, 0, 24.4, 1.75, 2.1, 14.2, 2.3);
  addBox(col, 'matte', COLOR_WOOD, guitar, 0, 34.1, 1.7, 3.2, 5, 2);
  addBox(col, 'matte', COLOR_EDGE, guitar, 0, 5.5, 3.16, 4.8, 1.1, 0.55);
  for (const sx of [-0.65, -0.22, 0.22, 0.65]) {
    addRod(col, 'matte', COLOR_CREAM, guitar, [sx, 5.7, 3.55], [sx, 33.8, 2.9], 0.06);
  }
}

/**
 * Steel frame, crossbars, upper guard rails, foot-end ladder and four beveled pillows fitted cleanly onto
 * each existing solid bunk bed in `shared/src/maps/base/rooms.ts` (`x = ±32, z = ±45, y = 22..30 & 68..76`).
 * Every face stays >= 0.1 units clear of the existing solid slabs so zero z-fighting occurs.
 */
function addExistingBunkFrame(col: DormCollectors, root: THREE.Matrix4): void {
  // 6 vertical posts (`y = 0.1..84.1`) just outside the existing ±32 x ±45 mattress slabs.
  for (const px of [-32.9, 0, 32.9]) {
    for (const pz of [-45.9, 45.9]) {
      addBox(col, 'metal', COLOR_BUNK_STEEL, root, px, 42.1, pz, 1.6, 84, 1.6);
    }
  }
  // Top frame rails trimmed between corner posts (`x = ±32.0`, `z = ±45.0`).
  for (const pz of [-45.9, 45.9]) {
    addBox(col, 'metal', COLOR_BUNK_STEEL, root, -16.45, 83.2, pz, 31.1, 1.4, 1.4);
    addBox(col, 'metal', COLOR_BUNK_STEEL, root, 16.45, 83.2, pz, 31.1, 1.4, 1.4);
  }
  for (const px of [-32.9, 32.9]) {
    addBox(col, 'metal', COLOR_BUNK_STEEL, root, px, 83.2, 0, 1.4, 1.4, 90.0);
  }

  // Under-slab frame support bars sitting cleanly below `y = 22` and `y = 68`.
  for (const ry of [21.1, 67.1]) {
    for (const pz of [-45.9, 45.9]) {
      addBox(col, 'metal', COLOR_BUNK_STEEL, root, -16.45, ry, pz, 31.1, 1.4, 1.4);
      addBox(col, 'metal', COLOR_BUNK_STEEL, root, 16.45, ry, pz, 31.1, 1.4, 1.4);
    }
    for (const px of [-32.9, 0, 32.9]) {
      addBox(col, 'metal', COLOR_BUNK_STEEL, root, px, ry, 0, 1.4, 1.4, 90.0);
    }
  }

  // Upper bunk safety guard rails above the `y = 68..76` mattress (`y = 76.2..82.0`).
  for (const px of [-32.9, 32.9]) {
    addBox(col, 'metal', COLOR_BUNK_STEEL, root, px, 79.1, 0, 1.0, 5.6, 89.8);
  }
  addBox(col, 'metal', COLOR_BUNK_STEEL, root, -16.45, 79.1, -45.9, 31.0, 5.6, 1.0);
  addBox(col, 'metal', COLOR_BUNK_STEEL, root, 16.45, 79.1, -45.9, 31.0, 5.6, 1.0);

  // Foot-end ladder stays clear of posts and inside the barracks end wall.
  for (const lx of [12, 20]) {
    addBox(col, 'metal', COLOR_BUNK_STEEL, root, lx, 36.1, 47.2, 0.9, 72, 0.9);
  }
  for (let i = 0; i < 16; i++) {
    addBox(col, 'metal', COLOR_BUNK_STEEL, root, 16, 4.5 + i * 4.2, 47.2, 6.9, 0.8, 0.8);
  }

  // Four beveled pillows resting 0.1 u cleanly on top of the lower (`y = 30`) and upper (`y = 76`) slabs.
  for (const py of [31.7, 77.7]) {
    for (const px of [-15.6, 15.6]) {
      col.matte.addMatrix(beveledBox(24, 3.2, 10, 1.0), COLOR_PILLOW, composeLocal(root, px, py, -34));
    }
  }
}

/** South bunks need visible mattresses because their collision slabs are intentionally map-only. */
function addSouthBunkMattresses(col: DormCollectors, root: THREE.Matrix4): void {
  for (const y of [26, 72]) addBox(col, 'matte', COLOR_CLOTH, root, 0, y, 0, 63.8, 7.6, 89.8);
}

// --- Procedural canvas artwork for the packed barracks atlas (`preview/dorm/codex.txt`, verbatim Portuguese) ---

function rect(c: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number): void {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function line(
  c: CanvasRenderingContext2D,
  color: string,
  width: number,
  points: readonly (readonly [number, number])[],
  close = false,
): void {
  c.beginPath();
  c.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) c.lineTo(points[i][0], points[i][1]);
  if (close) c.closePath();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function label(
  c: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  font = 'bold monospace',
): void {
  c.fillStyle = color;
  const family = font.includes('monospace') ? 'monospace' : 'serif';
  const style = font.replace('monospace', '').trim();
  c.font = `${style} ${size}px ${family}`.trim();
  c.fillText(value, x, y);
}

function grain(c: CanvasRenderingContext2D, random: () => number, w: number, h: number, count: number): void {
  c.fillStyle = 'rgba(56,38,22,0.12)';
  for (let i = 0; i < count; i++) c.fillRect(random() * w, random() * h, 2, 2);
}

function drawBasePlan(c: CanvasRenderingContext2D, r: () => number): void {
  rect(c, '#e4d7ac', 0, 0, 1024, 512);
  grain(c, r, 1024, 512, 5600);
  for (let x = 24; x < 1010; x += 32) rect(c, '#c9c4a2', x, 16, 1, 477);
  for (let y = 16; y < 495; y += 32) rect(c, '#c9c4a2', 18, y, 988, 1);
  label(c, 'BASE 04 / PLANTA GERAL', 30, 51, 34, '#313f39');
  label(c, 'ENGENHARIA  •  VIA 02', 694, 45, 20, '#525e51');
  const fence: readonly (readonly [number, number])[] = [
    [115, 138], [331, 86], [714, 96], [904, 176], [856, 383], [620, 444], [192, 405],
  ];
  line(c, '#506051', 7, fence, true);
  c.setLineDash([7, 6]);
  line(c, '#78816b', 15, fence, true);
  c.setLineDash([]);
  const road: readonly (readonly [number, number])[] = [[30, 340], [245, 296], [505, 270], [758, 207], [985, 231]];
  line(c, '#a99775', 32, road);
  line(c, '#eee3c4', 21, road);
  const blocks: readonly (readonly [number, number, number, number, string])[] = [
    [189, 169, 117, 61, 'ALOJ.'], [355, 137, 86, 82, 'CMD'], [520, 141, 127, 62, 'RADIO'],
    [683, 131, 75, 47, 'P-2'], [223, 329, 111, 46, 'DEP.'], [409, 319, 94, 59, 'S1'],
    [571, 293, 151, 74, 'HANGAR'], [767, 264, 62, 67, 'SILO'],
  ];
  for (const [bx, by, bw, bh, name] of blocks) {
    rect(c, '#55665c', bx, by, bw, bh);
    rect(c, '#c1c5a6', bx + 4, by + 4, bw - 8, bh - 8);
    rect(c, '#85917c', bx + 8, by + 8, bw - 16, 6);
    label(c, name, bx + 9, by + bh * 0.72, 18, '#293d38');
  }
  c.strokeStyle = '#a23831';
  c.lineWidth = 5;
  c.beginPath();
  c.ellipse(645, 330, 100, 52, -0.12, 0, TAU);
  c.stroke();
  c.save();
  c.translate(604, 414);
  c.rotate(-0.09);
  label(c, 'última chamada!', 0, 0, 32, '#962e29', 'italic');
  c.restore();
  label(c, 'sair por aqui', 43, 460, 30, '#923b32', 'italic');
  line(c, '#923b32', 4, [[135, 428], [88, 374], [80, 349], [75, 369]]);
  for (const fx of [341, 682]) {
    rect(c, 'rgba(88,75,52,0.15)', fx, 0, 4, 512);
    rect(c, 'rgba(255,255,239,0.49)', fx + 4, 0, 3, 512);
  }
  rect(c, 'rgba(94,78,50,0.13)', 0, 255, 1024, 3);
}

function drawNoticeBoard(c: CanvasRenderingContext2D, r: () => number): void {
  rect(c, '#ae8056', 0, 0, 1024, 640);
  grain(c, r, 1024, 640, 24000);
  const paper = (
    x: number,
    y: number,
    w: number,
    h: number,
    angle: number,
    color: string,
    draw: () => void,
    torn = false,
  ): void => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.shadowColor = 'rgba(44,27,18,0.38)';
    c.shadowBlur = 4;
    c.shadowOffsetY = 5;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(w, 0);
    c.lineTo(w, h);
    if (torn) for (let i = w - 7; i > 0; i -= 7) c.lineTo(i, h - r() * 10);
    c.lineTo(0, h);
    c.closePath();
    c.fill();
    c.shadowColor = 'transparent';
    draw();
    c.fillStyle = '#763b2d';
    c.beginPath();
    c.arc(w * 0.5, 9, 5, 0, TAU);
    c.fill();
    c.restore();
  };

  paper(41, 45, 410, 351, -0.035, '#e0ddc9', () => {
    label(c, 'ESCALA DE SERVIÇO', 20, 54, 32, '#354445');
    const names = ['M. COSTA', 'R. LIMA', 'A. REIS', 'F. ALVES', 'J. DIAS', 'L. ROSA'];
    const shifts = ['06–10', '10–14', '14–18', '18–22', '22–02', '02–06'];
    names.forEach((n, i) => {
      const ny = 100 + i * 38;
      line(c, '#959d92', 2, [[19, ny + 9], [390, ny + 9]]);
      label(c, n, 23, ny, 21, '#445050');
      label(c, shifts[i], 192, ny, 20, '#445050');
    });
    line(c, '#91483a', 3, [[18, 246], [304, 238]]);
  });

  paper(487, 41, 488, 199, 0.025, '#e9d9ae', () => {
    rect(c, '#844339', 14, 21, 460, 8);
    label(c, 'SILENCIO', 48, 100, 67, '#743b32');
    label(c, 'APOS AS 22H', 45, 164, 54, '#743b32');
  });

  paper(625, 285, 322, 289, 0.057, '#eee5c9', () => {
    const crayon = (color: string, pts: readonly (readonly [number, number])[]): void => line(c, color, 5, pts);
    crayon('#789359', [[18, 216], [81, 209], [161, 219], [237, 209], [297, 212]]);
    crayon('#66839c', [[51, 204], [48, 133], [96, 94], [146, 134], [145, 208], [51, 204]]);
    crayon('#af6451', [[38, 136], [95, 87], [155, 139]]);
    c.strokeStyle = '#c59843';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(245, 58, 25, 0, TAU);
    c.stroke();
    for (let i = 0; i < 10; i++) {
      const a = (i * PI) / 5;
      crayon('#c59843', [
        [245 + 32 * Math.cos(a), 58 + 32 * Math.sin(a)],
        [245 + 42 * Math.cos(a), 58 + 42 * Math.sin(a)],
      ]);
    }
    for (const [fx, fy, fs] of [[210, 133, 1], [250, 159, 0.66]] as const) {
      c.save();
      c.translate(fx, fy);
      c.scale(fs, fs);
      c.strokeStyle = '#81654b';
      c.beginPath();
      c.arc(0, 0, 12, 0, TAU);
      c.stroke();
      crayon('#81654b', [[0, 13], [0, 49], [-13, 74]]);
      crayon('#81654b', [[0, 49], [14, 72]]);
      crayon('#81654b', [[-20, 23], [0, 31], [21, 20]]);
      c.restore();
    }
    label(c, 'VOLTA LOGO, PAI', 34, 267, 27, '#647296');
  });

  paper(66, 427, 258, 154, 0.055, '#dacc91', () => {
    label(c, 'Chave reserva', 16, 57, 29, '#514b42', 'italic');
    label(c, 'com o cabo.', 19, 99, 29, '#514b42', 'italic');
  }, true);

  paper(363, 384, 222, 178, -0.08, '#d5dacc', () => {
    label(c, 'RÁDIO / 03', 17, 50, 27, '#434d4c');
    label(c, 'sem resposta', 16, 101, 27, '#82443b', 'italic');
    line(c, '#82443b', 3, [[17, 113], [181, 104]]);
  }, true);
}

function drawCrackedGlass(c: CanvasRenderingContext2D, r: () => number): void {
  const grad = c.createLinearGradient(70, 0, 430, 384);
  grad.addColorStop(0, '#64757a');
  grad.addColorStop(0.47, '#acb9b7');
  grad.addColorStop(0.53, '#96a6a5');
  grad.addColorStop(1, '#62777b');
  c.fillStyle = grad;
  c.fillRect(0, 0, 512, 384);
  const cracks: readonly (readonly (readonly [number, number])[])[] = [
    [[382, 99], [353, 121], [316, 132], [296, 172], [244, 205]],
    [[382, 99], [399, 66], [390, 37], [411, 0]],
    [[382, 99], [433, 113], [472, 96], [512, 104]],
    [[382, 99], [373, 152], [397, 194], [386, 235], [416, 278]],
    [[353, 121], [350, 92], [326, 70]],
    [[397, 194], [424, 201], [441, 228]],
  ];
  for (const path of cracks) {
    line(c, '#cbd3cb', 3, path.map(([px, py]) => [px + 2, py + 1] as const));
    line(c, '#475755', 1.7, path);
  }
  grain(c, r, 512, 384, 1400);
}

function drawDial(c: CanvasRenderingContext2D): void {
  rect(c, '#26292a', 0, 0, 128, 128);
  c.fillStyle = '#aaa58e';
  c.beginPath();
  c.arc(64, 64, 52, 0, TAU);
  c.fill();
  for (let i = 0; i < 10; i++) {
    const a = i * 0.53 + 0.3;
    c.fillStyle = '#393c39';
    c.beginPath();
    c.arc(64 + 39 * Math.cos(a), 64 + 39 * Math.sin(a), 8, 0, TAU);
    c.fill();
  }
}

function createDormPrintAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const c = canvas.getContext('2d');
  if (!c) return null;

  const paintRegion = (id: PrintId, draw: (ctx: CanvasRenderingContext2D) => void): void => {
    const reg = ATLAS_REGIONS[id];
    c.save();
    c.beginPath();
    c.rect(reg.x, reg.y, reg.w, reg.h);
    c.clip();
    c.translate(reg.x, reg.y);
    draw(c);
    c.restore();
  };

  paintRegion('base-plan', (ctx) => drawBasePlan(ctx, seeded(417 + 9 * 617)));
  paintRegion('notice-board', (ctx) => drawNoticeBoard(ctx, seeded(417 + 12 * 617)));
  paintRegion('cracked-glass', (ctx) => drawCrackedGlass(ctx, seeded(417 + 13 * 617)));
  paintRegion('dial', (ctx) => drawDial(ctx));

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Barracks furniture for both Base Militar dormitories (`preview/dorm/codex.txt`, `v22-dorm.js`, `RM.bunkBed`).
 * Draws wall-mounted furniture and frames, guard rails, ladders & pillows on the 4 existing north bunk beds.
 * Open-floor furniture footprints are solid in the shared map but still need their detailed procedural models.
 * Packs everything across both barracks into 4 merged draw calls, with zero real lights and zero coplanar faces.
 */
export class BaseDormView {
  readonly group = new THREE.Group();
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly lampMat: THREE.MeshStandardMaterial | null = null;
  private disposed = false;

  constructor() {
    this.group.name = 'base-dorm';
    const col: DormCollectors = {
      matte: new ColoredMeshBuilder(),
      metal: new ColoredMeshBuilder(),
      bulb: new ColoredMeshBuilder(),
      prints: new PrintAtlasBuilder(),
    };

    const place = (x: number, z: number, ry: number, k: 1 | -1): THREE.Matrix4 =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x * k, 0, z * k),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry + (k > 0 ? 0 : PI), 0)),
        new THREE.Vector3(1, 1, 1),
      );

    for (const k of [1, -1] as const) {
      addNoticeBoard(col, place(-1790, -1130, PI / 2, k));
      addMapTable(col, place(-1769, -1130, PI / 2, k));
      addWashstand(col, place(-1178, -985, -PI / 2, k));
      addKitPile(col, place(-1326, -1366, 0, k));
      addCardTable(col, place(-1335, -965, PI + 0.2, k));
      for (const [x, z, yaw] of [[-1691, -1240, 0], [-1565, -1240, 0.16], [-1752, -1012, PI - 0.1]] as const) {
        const locker = place(x, z, yaw, k);
        locker.premultiply(new THREE.Matrix4().makeTranslation(0, 0.1, 0));
        addFootlocker(col, locker);
      }
      for (const [bx, bz] of EXISTING_BUNK_CENTRES) {
        addExistingBunkFrame(col, place(bx, bz, 0, k));
      }
      for (const bx of [-1752, -1652]) {
        const bunk = place(bx, -944, 0, k);
        addSouthBunkMattresses(col, bunk);
        addExistingBunkFrame(col, bunk);
      }
    }

    const matteGeo = col.matte.merge();
    if (matteGeo) {
      this.ownedGeometries.push(matteGeo);
      const matteMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        metalness: 0.04,
      });
      this.ownedMaterials.push(matteMat);
      const m = new THREE.Mesh(matteGeo, matteMat);
      m.name = 'dorm-matte';
      this.group.add(m);
    }

    const metalGeo = col.metal.merge();
    if (metalGeo) {
      this.ownedGeometries.push(metalGeo);
      const metalMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.48,
        metalness: 0.56,
      });
      this.ownedMaterials.push(metalMat);
      const m = new THREE.Mesh(metalGeo, metalMat);
      m.name = 'dorm-metal';
      this.group.add(m);
    }

    const bulbGeo = col.bulb.merge();
    if (bulbGeo) {
      this.ownedGeometries.push(bulbGeo);
      const lampMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        emissive: COLOR_LAMP_EMISSIVE,
        emissiveIntensity: LAMP_EMISSIVE_POWERED,
        roughness: 0.5,
      });
      this.ownedMaterials.push(lampMat);
      this.lampMat = lampMat;
      const m = new THREE.Mesh(bulbGeo, lampMat);
      m.name = 'dorm-lamp-glow';
      this.group.add(m);
    }

    const printGeo = col.prints.merge();
    if (printGeo) {
      this.ownedGeometries.push(printGeo);
      const atlas = createDormPrintAtlas();
      if (atlas) this.ownedTextures.push(atlas);
      const printMat = new THREE.MeshStandardMaterial({
        ...(atlas ? { map: atlas } : { color: 0xddd4ad }),
        roughness: 0.94,
      });
      this.ownedMaterials.push(printMat);
      const m = new THREE.Mesh(printGeo, printMat);
      m.name = 'dorm-prints';
      this.group.add(m);
    }
  }

  /** Dims the two desk lamps' emissive glow during a blackout or power stutter dip (no real lights). */
  update(powered: boolean, lightShare?: number): void {
    if (this.disposed || !this.lampMat) return;
    const share = lightShare !== undefined
      ? Math.max(0, Math.min(1, lightShare))
      : (powered ? 1 : LAMP_EMISSIVE_BLACKOUT / LAMP_EMISSIVE_POWERED);
    const next = LAMP_EMISSIVE_POWERED * share;
    if (Math.abs(this.lampMat.emissiveIntensity - next) > 1e-4) {
      this.lampMat.emissiveIntensity = next;
    }
  }

  /** Detaches the root group and disposes every owned geometry, material and texture once (idempotent). */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.group.clear();
    for (const geo of this.ownedGeometries) geo.dispose();
    this.ownedGeometries.length = 0;
    for (const mat of this.ownedMaterials) mat.dispose();
    this.ownedMaterials.length = 0;
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedTextures.length = 0;
  }
}
