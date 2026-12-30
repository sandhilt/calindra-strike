import * as THREE from 'three';
import { SPECIMEN_NAMES, type BaseSandbox, type SandboxTube, type Vec3 } from '@calindra-strike/shared';
import { canvasTexture } from './textures.ts';
import type { ProcessLine } from './sandbox-motion.ts';

/**
 * The Sandbox's geometry: the tubes, the broken ones, the props and the atlas of the name plates, all in world units.
 * Static pieces come back as Parts (geometry + matrix + material key) so the view merges them into one mesh per material.
 */

/** A tube, standing on the floor: the glass is centred on the tube's frame, the base sits below it. */
export const TUBE = { glassRadius: 18.5, glassHeight: 48, baseTop: 20, baseBottom: 21.5, baseHeight: 6, capRadius: 20, capHeight: 5 } as const;
/** The frame's height above the floor: the glass centre of a standing tube, and of a lying one (its base disc clears the floor). */
const STANDING_CENTRE = TUBE.glassHeight / 2 + TUBE.baseHeight;
const LYING_CENTRE = TUBE.baseBottom;
const BASE_Y = -(TUBE.glassHeight + TUBE.baseHeight) / 2;
const CAP_Y = (TUBE.glassHeight + TUBE.capHeight) / 2;
export const LIQUID_HEIGHT = TUBE.glassHeight - 3;
/** The status lamp sits on top of the cap. */
export const STATUS_LAMP_Y = TUBE.glassHeight / 2 + TUBE.capHeight + 1;
const PLATE = { width: 34, height: 8.5, y: BASE_Y + 1.5, z: 22 } as const;
/** The name atlas: one canvas with a cell per creature name, four across. */
export const ATLAS = { cols: 4, rows: 5, width: 1024, height: 320 } as const;

export type PartKey = 'desk' | 'dark' | 'metal' | 'paper' | 'jar' | 'liquid' | 'slime' | 'cable' | 'strap' | 'grille' | 'scratch' | 'tubeGlass' | 'plate';

/** One static piece: its geometry, where it stands in the room, and which material paints it. */
export interface Part {
  readonly key: PartKey;
  readonly geometry: THREE.BufferGeometry;
  readonly matrix: THREE.Matrix4;
}

const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

/** The frame of a tube: its centre on the floor, turned to its yaw, and lying along the room's x axis when it lies. */
export function tubeFrame(tube: SandboxTube, floorY: number): THREE.Matrix4 {
  const centre = tube.lying ? LYING_CENTRE : STANDING_CENTRE;
  const frame = at(tube.x, floorY + centre, tube.z, 0, tube.yaw, 0);
  return tube.lying ? frame.multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)) : frame;
}

/** Y of a tube's glass centre above the floor, for the places that stand on it (the lamp's pool, the drips). */
export function tubeCentreHeight(tube: SandboxTube): number {
  return tube.lying ? LYING_CENTRE : STANDING_CENTRE;
}

/** A plain open cylinder or closed one, centred on its origin. */
export function cylinder(top: number, bottom: number, height: number, segments: number, open = false): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(top, bottom, height, segments, 1, open);
}

/** A glass tube's glass: an open cylinder, drawn on both sides. */
export function glassGeometry(): THREE.CylinderGeometry {
  return cylinder(TUBE.glassRadius, TUBE.glassRadius, TUBE.glassHeight, 20, true);
}

/** The liquid of a standing tube, up to a little under the cap. */
export function liquidGeometry(): THREE.BufferGeometry {
  return cylinder(TUBE.glassRadius - 0.7, TUBE.glassRadius - 0.7, LIQUID_HEIGHT, 20).translate(0, (LIQUID_HEIGHT - TUBE.glassHeight) / 2, 0);
}

/** Parts of one tube's metal: the base always, the cap while it is closed (a lying one has its cap tilted). */
export function tubeMetal(tube: SandboxTube, floorY: number, broken: boolean): Part[] {
  const frame = tubeFrame(tube, floorY);
  const parts: Part[] = [{ key: 'metal', geometry: cylinder(TUBE.baseTop, TUBE.baseBottom, TUBE.baseHeight, 24), matrix: frame.clone().multiply(at(0, BASE_Y, 0)) }];
  if (!broken) {
    const tilt = tube.lying ? 0.35 : 0;
    parts.push({ key: 'metal', geometry: cylinder(TUBE.capRadius, TUBE.capRadius, TUBE.capHeight, 24), matrix: frame.clone().multiply(at(0, CAP_Y, 0, tilt, 0, 0)) });
  }
  return parts;
}

/** How far a dead one's plate leans back from upright, and how far from its tube's axis it stands, on the floor. */
const FLOOR_PLATE = { lean: 0.95, away: TUBE.baseBottom + 6.5, lift: 3.4 } as const;

/** The name plate of a tube: on the base of a standing one, through its yaw, and leaning on the floor before one that lies, on the side of the aisle. */
export function plateGeometry(): THREE.PlaneGeometry {
  return new THREE.PlaneGeometry(PLATE.width, PLATE.height);
}
export function plateMatrix(tube: SandboxTube, floorY: number): THREE.Matrix4 {
  if (!tube.lying) return tubeFrame(tube, floorY).multiply(at(0, PLATE.y, PLATE.z));
  const yaw = Math.cos(tube.yaw) * tube.z > 0 ? tube.yaw + Math.PI : tube.yaw;
  return at(tube.x + Math.sin(yaw) * FLOOR_PLATE.away, floorY + FLOOR_PLATE.lift, tube.z + Math.cos(yaw) * FLOOR_PLATE.away, 0, yaw, 0)
    .multiply(at(0, 0, 0, -FLOOR_PLATE.lean, 0, 0));
}

/** The steel back of a plate that leans on the floor. */
export function floorPlateBack(tube: SandboxTube, floorY: number): Part {
  return { key: 'metal', geometry: new THREE.BoxGeometry(PLATE.width + 2, PLATE.height + 1.5, 1), matrix: plateMatrix(tube, floorY).multiply(at(0, 0, -0.8)) };
}

const CRATE_BAR = 3;
/** The steel frame round a tube held upright: four posts, and rails at the floor and at the top. */
export function crateParts(tube: SandboxTube, floorY: number): Part[] {
  const { crate } = tube;
  if (!crate) return [];
  const x = (crate.width - CRATE_BAR) / 2;
  const z = (crate.depth - CRATE_BAR) / 2;
  const bar = (w: number, h: number, d: number, dx: number, y: number, dz: number): Part =>
    ({ key: 'dark', geometry: new THREE.BoxGeometry(w, h, d), matrix: at(tube.x + dx, floorY + y, tube.z + dz) });
  const rails = [CRATE_BAR / 2, crate.height - CRATE_BAR / 2];
  return [-1, 1].flatMap((side) => [
    ...[-1, 1].map((end) => bar(CRATE_BAR, crate.height, CRATE_BAR, side * x, crate.height / 2, end * z)),
    ...rails.flatMap((y) => [
      bar(crate.width - 2 * CRATE_BAR, CRATE_BAR, CRATE_BAR, 0, y, side * z),
      bar(CRATE_BAR, CRATE_BAR, crate.depth - 2 * CRATE_BAR, side * x, y, 0),
    ]),
  ]);
}

/** The uv of one plate's six triangle corners (non-indexed), before they are moved into a cell of the atlas. */
const PLANE_UV: readonly (readonly [number, number])[] = (() => {
  const plane = new THREE.PlaneGeometry(1, 1).toNonIndexed();
  const uv = plane.getAttribute('uv');
  return Array.from({ length: uv.count }, (_, i) => [uv.getX(i), uv.getY(i)] as const);
})();

/** Where a creature's name sits in the atlas: the cell of `wire`, as the offset and size of its uv window. */
export function atlasCell(wire: number): { readonly ox: number; readonly oy: number; readonly cw: number; readonly ch: number } {
  const col = wire % ATLAS.cols;
  const row = Math.floor(wire / ATLAS.cols);
  return { ox: col / ATLAS.cols, oy: 1 - (row + 1) / ATLAS.rows, cw: 1 / ATLAS.cols, ch: 1 / ATLAS.rows };
}

/** Writes the name of `wire` into the six corners of plate `slot` in a merged plate geometry. */
export function setPlateName(uv: THREE.BufferAttribute, slot: number, wire: number): void {
  const cell = atlasCell(wire);
  PLANE_UV.forEach(([u, v], j) => uv.setXY(slot * PLANE_UV.length + j, cell.ox + u * cell.cw, cell.oy + v * cell.ch));
  uv.needsUpdate = true;
}

/** The atlas: every creature name on its own plate, drawn once. */
export function nameAtlas(names: readonly string[]): THREE.CanvasTexture {
  return canvasTexture(ATLAS.width, (g) => {
    g.fillStyle = '#0b1514';
    g.fillRect(0, 0, ATLAS.width, ATLAS.height);
    const cellW = ATLAS.width / ATLAS.cols;
    const cellH = ATLAS.height / ATLAS.rows;
    names.forEach((name, i) => {
      const x = (i % ATLAS.cols) * cellW;
      const y = Math.floor(i / ATLAS.cols) * cellH;
      g.strokeStyle = '#4fd6b4';
      g.lineWidth = 4;
      g.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);
      g.fillStyle = '#9dffe4';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let px = 40;
      g.font = `700 ${px}px "Consolas", monospace`;
      while (g.measureText(name).width > cellW * 0.86 && px > 14) {
        px -= 2;
        g.font = `700 ${px}px "Consolas", monospace`;
      }
      g.fillText(name, x + cellW / 2, y + cellH / 2);
    });
  }, false, ATLAS.width, ATLAS.height);
}

/** Deterministic pseudo-random in 0..1 for a whole number, so the broken glass looks the same in every round. */
export function hash01(n: number): number {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

const SHARDS = 10;
/** Jagged glass of a broken tube: a ring of uneven shards standing on the base. */
export function shardParts(tube: SandboxTube, floorY: number, index: number): Part[] {
  const frame = tubeFrame(tube, floorY);
  const bottom = -TUBE.glassHeight / 2;
  return Array.from({ length: SHARDS }, (_, k) => {
    const angle = (k / SHARDS) * Math.PI * 2;
    const h1 = 7 + 24 * hash01(index * 100 + k);
    const h2 = 7 + 24 * hash01(index * 100 + k + 50);
    const half = 5;
    const positions = [-half, bottom, 0, half, bottom, 0, half, bottom + h2, 0, -half, bottom + h1, 0];
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const local = at(Math.sin(angle) * TUBE.glassRadius, 0, Math.cos(angle) * TUBE.glassRadius, 0, angle, 0);
    return { key: 'tubeGlass' as const, geometry, matrix: frame.clone().multiply(local) };
  });
}

/** The torn cable of a broken tube: it hangs from the broken rim to the floor. */
export function tornCable(tube: SandboxTube, floorY: number): Part {
  const frame = tubeFrame(tube, floorY);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 21, 18.5), new THREE.Vector3(2, 6, 20.5), new THREE.Vector3(5, -20, 23), new THREE.Vector3(7, -29, 27),
  ]);
  return { key: 'cable', geometry: new THREE.TubeGeometry(path, 16, 0.9, 5), matrix: frame };
}

/** Radius of a puddle at `angle`: an uneven edge, the same in every round. */
const puddleEdge = (angle: number, index: number): number =>
  1 + 0.16 * Math.sin(angle * 3 + index * 2.1) + 0.1 * Math.sin(angle * 5 + index) + 0.06 * Math.sin(angle * 9 + index * 4);

/** A flat puddle of slime with an uneven edge, lying on the floor round its own origin. */
export function puddleGeometry(radius: number, index: number): THREE.BufferGeometry {
  const corners = 40;
  const shape = new THREE.Shape(Array.from({ length: corners }, (_, k) => {
    const angle = (k / corners) * Math.PI * 2;
    const reach = radius * puddleEdge(angle, index);
    return new THREE.Vector2(Math.cos(angle) * reach, Math.sin(angle) * reach);
  }));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** What a tube that fell has spilled: a puddle round its open end. */
export function spilled(tube: SandboxTube, floorY: number, index: number): Part {
  const end = new THREE.Vector3(0, TUBE.glassHeight / 2, 0).applyMatrix4(tubeFrame(tube, floorY));
  return { key: 'slime', geometry: puddleGeometry(24, index + 7), matrix: at(end.x, floorY + 1.05, end.z) };
}

/** Slime of a broken tube that stands: what is left inside, and the runs down its base. */
export function slimeRuns(tube: SandboxTube, floorY: number, index: number): Part[] {
  if (tube.lying) return [];
  const frame = tubeFrame(tube, floorY);
  const runs: Part[] = [{ key: 'liquid', geometry: cylinder(TUBE.glassRadius - 1, TUBE.glassRadius - 1, 3, 20), matrix: frame.clone().multiply(at(0, BASE_Y + 4, 0)) }];
  for (let k = 0; k < 9; k++) {
    const angle = (k / 9) * Math.PI * 2 + hash01(index * 10 + k);
    const length = 3 + 3 * hash01(index * 20 + k);
    const geometry = new THREE.CapsuleGeometry(1.8 + 1.4 * hash01(index * 30 + k), length, 3, 6);
    runs.push({ key: 'liquid', geometry, matrix: frame.clone().multiply(at(Math.sin(angle) * TUBE.baseTop, BASE_Y + 4 - length / 2, Math.cos(angle) * TUBE.baseTop)) });
  }
  return runs;
}

/** The slime trail on the floor, from a broken tube to the grille: something wet was dragged out, wide at the tube and thinner on the way. */
export function slimeTrail(from: Vec3, to: Vec3, floorY: number, index: number): THREE.BufferGeometry {
  const segments = 36;
  const halfWidth = 10;
  const y = floorY + 0.9;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const along = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const sway = Math.sin(t * 9 + index * 2) * 10 * Math.sin(t * Math.PI);
    const half = halfWidth * (1 - 0.55 * t) * (1 + 0.28 * Math.sin(i * 1.7 + index));
    const x = from.x + along.x * length * t - along.z * sway;
    const z = from.z + along.z * length * t + along.x * sway;
    positions.push(x + along.z * half, y, z - along.x * half, x - along.z * half, y, z + along.x * half);
    if (i < segments) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(indices);
  return geometry;
}

/** The duct grille at the end of the trail, on the west wall: a frame, slats, and the lower slats bent into the room. */
export function ductGrille(end: Vec3, floorY: number): Part[] {
  // Local x runs along the wall (the grille's width) and local z out into the room (its depth): the grille faces +x.
  const base = at(end.x, floorY + 38, end.z, 0, Math.PI / 2, 0);
  const out: Part[] = [];
  const add = (geometry: THREE.BufferGeometry, x: number, y: number, z: number) => out.push({ key: 'grille', geometry, matrix: base.clone().multiply(at(x, y, z)) });
  add(new THREE.BoxGeometry(46, 3, 1.2), 0, 29, 0);
  add(new THREE.BoxGeometry(46, 3, 1.2), 0, -29, 0);
  add(new THREE.BoxGeometry(3, 58, 1.2), 21.5, 0, 0);
  add(new THREE.BoxGeometry(3, 58, 1.2), -21.5, 0, 0);
  for (let k = 0; k < 7; k++) {
    const y = -18 + k * 6;
    add(new THREE.BoxGeometry(40, 1.4, 1.2), 0, y, y < 0 ? -1 : 0);
  }
  return out;
}

/** The room's props, flush to the walls and clear of the aisle and of the tubes' fronts. The footprints below are the contract the test checks. */
export interface Footprint { readonly name: string; readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number }
export const PROP_FOOTPRINTS: readonly Footprint[] = [
  { name: 'console', minX: -1418, maxX: -1382, minZ: -36, maxZ: 36 },
  { name: 'shelf', minX: -1700, maxX: -1676, minZ: -225, maxZ: -130 },
  { name: 'chair', minX: -1150, maxX: -1104, minZ: -120, maxZ: -82 },
  { name: 'gurney', minX: -1170, maxX: -1110, minZ: -210, maxZ: -140 },
];

/** Where the things the view animates or lights stand: the monitor's screen, the warning sign, the autopsy lamp. */
/** Height of the overhead cable bundles above the floor: above the glass tops, under the ceiling. */
const OVERHEAD_Y = 118;
export const SCREEN_X = -1401.6;
export const SIGN_X = -1104.6;
export const LAMP_PIVOT = { x: -1140, z: -175, y: 126 };
export const SIGN_Y = 100;
export const SCREEN = { width: 60, height: 30, y: 78 };

/** The chair by the door, knocked over. */
const tippedChair = (f: number): Part[] => [
  { key: 'dark', geometry: new THREE.BoxGeometry(38, 6, 38), matrix: at(-1127, f + 6, -101) },
  { key: 'dark', geometry: new THREE.BoxGeometry(6, 36, 38), matrix: at(-1108, f + 18, -101) },
  { key: 'metal', geometry: new THREE.BoxGeometry(3, 30, 3), matrix: at(-1148, f + 15, -85) },
  { key: 'metal', geometry: new THREE.BoxGeometry(3, 30, 3), matrix: at(-1148, f + 15, -117) },
];

/** The same chair on its feet. */
const uprightChair = (f: number): Part[] => [
  { key: 'dark', geometry: new THREE.BoxGeometry(34, 4, 34), matrix: at(-1127, f + 24, -101) },
  { key: 'dark', geometry: new THREE.BoxGeometry(4, 30, 34), matrix: at(-1112, f + 41, -101) },
  ...[-1142, -1112].flatMap((x) => [-116, -86].map((z): Part => ({ key: 'metal', geometry: new THREE.BoxGeometry(3, 22, 3), matrix: at(x, f + 11, z) }))),
];

/** Scratches on the wall of the door, from the inside. */
const scratches = (f: number): Part[] => Array.from({ length: 10 }, (_, k) => {
  const length = 12 + 8 * hash01(k + 7);
  return { key: 'scratch', geometry: new THREE.BoxGeometry(0.4, length, 0.5), matrix: at(-1104.8, f + 14 + ((k * 11) % 55), -190 + k * 38 + (k % 3) * 4, 0, 0, 0.4 + 0.1 * (k % 3)) };
});

/** The marks something left on the furniture, or the same furniture in order. */
export const wreckedParts = (floorY: number): Part[] => [...tippedChair(floorY), ...scratches(floorY)];
export const tidyParts = (floorY: number): Part[] => uprightChair(floorY);

/** The static props of every round: desk and monitor, the shelf of jars, the gurney and the cables. */
export function propParts(floorY: number): Part[] {
  const f = floorY;
  const parts: Part[] = [
    { key: 'desk', geometry: new THREE.BoxGeometry(36, 52, 72), matrix: at(-1400, f + 26, 0) },
    { key: 'dark', geometry: new THREE.BoxGeometry(12, 36, 66), matrix: at(-1408, f + 78, 0) },
    { key: 'dark', geometry: new THREE.BoxGeometry(14, 8, 24), matrix: at(-1408, f + 56, 0) },
    { key: 'paper', geometry: new THREE.PlaneGeometry(18, 24), matrix: at(-1391, f + 52.4, 24, -Math.PI / 2, 0, 0) },
    { key: 'dark', geometry: new THREE.BoxGeometry(12, 1.5, 30), matrix: at(-1391, f + 52.8, -8) },
    { key: 'metal', geometry: new THREE.BoxGeometry(3, 96, 3), matrix: at(-1698.5, f + 48, -223.5) },
    { key: 'metal', geometry: new THREE.BoxGeometry(3, 96, 3), matrix: at(-1698.5, f + 48, -131.5) },
  ];
  for (const y of [30, 60, 90]) {
    parts.push({ key: 'metal', geometry: new THREE.BoxGeometry(24, 3, 95), matrix: at(-1688, f + y, -177.5) });
    for (const z of [-200, -177, -154]) {
      parts.push({ key: 'jar', geometry: cylinder(6, 6, 14, 12), matrix: at(-1688, f + y + 8.5, z) });
      parts.push({ key: 'liquid', geometry: cylinder(4.6, 4.6, 8, 10), matrix: at(-1688, f + y + 6.5, z) });
    }
  }
  parts.push(
    { key: 'metal', geometry: new THREE.BoxGeometry(60, 3, 70), matrix: at(-1140, f + 36, -175) },
    { key: 'strap', geometry: new THREE.BoxGeometry(61, 1.4, 2), matrix: at(-1140, f + 37.7, -190) },
    { key: 'strap', geometry: new THREE.BoxGeometry(61, 1.4, 2), matrix: at(-1140, f + 37.7, -160) },
  );
  for (const x of [-1165, -1115]) for (const z of [-200, -150]) parts.push({ key: 'metal', geometry: new THREE.BoxGeometry(4, 34, 4), matrix: at(x, f + 17, z) });
  // The cable bundles run overhead, above the tubes' glass and under the ceiling, so they never stand in front of a tube.
  for (const side of [-1, 1]) {
    const z = side * 224;
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1640, f + OVERHEAD_Y, z), new THREE.Vector3(-1372, f + OVERHEAD_Y, z), new THREE.Vector3(-1408, f + OVERHEAD_Y, side * 90), new THREE.Vector3(-1408, f + 92, side * 28),
    ]);
    parts.push({ key: 'cable', geometry: new THREE.TubeGeometry(path, 80, 2.2, 6), matrix: at(0, 0, 0) });
  }
  return parts;
}

/** A dim wall sign: the warning in the Sandbox's colours, on a canvas. */
export function warningSign(): THREE.CanvasTexture {
  return canvasTexture(512, (g) => {
    g.fillStyle = '#7a0c10';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#ffd21f';
    g.lineWidth = 10;
    g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#ffd21f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 26px "Consolas", monospace';
    g.fillText('SANDBOX', 256, 34);
    let px = 40;
    g.font = `700 ${px}px "Consolas", monospace`;
    while (g.measureText('NÃO ACORDE OS PROCESSOS').width > 460 && px > 16) {
      px -= 2;
      g.font = `700 ${px}px "Consolas", monospace`;
    }
    g.fillText('NÃO ACORDE OS PROCESSOS', 256, 84);
  }, false, 512, 128);
}

const STATUS_INK: Record<ProcessLine['status'], string> = { zzz: '#7dffb0', RUNNING: '#ffd21f', '<defunct>': '#a34a4a' };

/** The monitor's screen: a process per line, zzz while asleep, RUNNING once awake and <defunct> when dead. */
export function consoleTexture(rows: readonly { readonly name: string; readonly status: ProcessLine['status'] }[]): THREE.CanvasTexture {
  return canvasTexture(512, (g) => {
    g.fillStyle = '#04120c';
    g.fillRect(0, 0, 512, 320);
    g.fillStyle = '#7dffb0';
    g.textBaseline = 'top';
    g.font = '700 20px "Consolas", monospace';
    g.fillText('SANDBOX  ps --all', 14, 10);
    rows.forEach((row, i) => {
      const y = 44 + i * 16;
      g.fillStyle = STATUS_INK[row.status];
      g.font = '700 13px "Consolas", monospace';
      g.fillText(row.name.padEnd(20, '.'), 14, y);
      g.fillText(row.status, 330, y);
    });
  }, false, 512, 320);
}

/** A soft patch of cold mist on the floor, as one canvas with a radial falloff. */
export function mistTexture(): THREE.CanvasTexture {
  return canvasTexture(256, (g) => {
    const gradient = g.createRadialGradient(128, 64, 4, 128, 64, 128);
    gradient.addColorStop(0, 'rgba(190,230,255,0.9)');
    gradient.addColorStop(1, 'rgba(190,230,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 256, 128);
  }, false, 256, 128);
}

/** One geometry for many parts: each is copied corner by corner (non-indexed) and moved by its matrix, so normals and uv travel with it. */
export function union(parts: readonly { readonly geometry: THREE.BufferGeometry; readonly matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const pieces = parts.map(({ geometry, matrix }) => {
    const base = geometry.clone();
    const flat = base.index ? base.toNonIndexed() : base;
    if (flat !== base) base.dispose();
    flat.applyMatrix4(matrix);
    if (!flat.getAttribute('normal')) flat.computeVertexNormals();
    if (!flat.getAttribute('uv')) flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(flat.getAttribute('position').count * 2).fill(0), 2));
    return flat;
  });
  const count = pieces.reduce((n, g) => n + g.getAttribute('position').count, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  let v = 0;
  for (const piece of pieces) {
    const p = piece.getAttribute('position');
    const n = piece.getAttribute('normal');
    const t = piece.getAttribute('uv');
    for (let i = 0; i < p.count; i++, v++) {
      position.set([p.getX(i), p.getY(i), p.getZ(i)], v * 3);
      normal.set([n.getX(i), n.getY(i), n.getZ(i)], v * 3);
      uv.set([t.getX(i), t.getY(i)], v * 2);
    }
    piece.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return merged;
}
