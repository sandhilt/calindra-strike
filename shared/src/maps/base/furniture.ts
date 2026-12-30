import { BASE_REWARDS } from './rewards.ts';
import { scale, type BaseGeometry } from './geometry.ts';
import { BASE_HAZARDS } from './hazards.ts';

type Kind = 'consoleDesk' | 'serverRack' | 'labBench' | 'hospitalBed' | 'curtain' | 'medicineCabinet'
  | 'morgueTable' | 'morgueDrawers' | 'shelf' | 'pump' | 'fuseBox' | 'rad' | 'toxic';

export interface FurniturePlace {
  readonly kind: Kind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly seed: number;
  readonly solid?: readonly [halfX: number, height: number, halfZ: number];
}

// Boxes sized from the drawn models (client/src/game/render/base-furniture.ts). A pump is a 56-unit pedestal under a
// housing that reaches y 80. A drum is a lathe of radius 15 and 44 tall; the label and straps stick out a unit and stay visual.
const PUMP_SOLID = [28, 80, 28] as const;
export const DRUM_SOLID = [15, 44, 15] as const;

/** Pumps and drums block walking, zombies, bots and shots, casks included: a tipped cask lies over its own spot. */
function bodySolid(kind: Kind): FurniturePlace['solid'] {
  if (kind === 'pump') return PUMP_SOLID;
  if (kind === 'rad' || kind === 'toxic') return DRUM_SOLID;
  return undefined;
}

// Preview centres stretch with the map. The equipment itself keeps its original dimensions.
function placements(): FurniturePlace[] {
  const rows: FurniturePlace[] = [
    { kind: 'consoleDesk', x: 0, y: 0, z: 0, yaw: 0, seed: 0, solid: [44, 42, 28] },
  ];
  for (const k of [1, -1]) {
    const turn = k === 1 ? 0 : Math.PI;
    function put(kind: Kind, x: number, z: number, solid?: FurniturePlace['solid'], yaw = turn, seed = 0, y = 0): void {
      const at = { x: scale(x * k), y, z: scale(z * k) };
      rows.push({ kind, ...at, yaw, seed, solid: solid ?? bodySolid(kind) });
    }
    put('consoleDesk', 48, -190, [44, 62, 28], Math.PI - turn);
    for (const x of [-261, -217, -173]) put('serverRack', x, 216, [19, 92, 20], Math.PI - turn);
    for (const [i, [x, z]] of [[880, -281], [880, 281], [1136, -281]].entries()) {
      put('labBench', x, z, [40, 38, 19], z > 0 ? turn : Math.PI - turn, i + (k > 0 ? 1 : 4));
    }
    for (const x of [-170, -70, 30, 130]) {
      put(k > 0 ? 'hospitalBed' : 'morgueTable', x, -1261, [20, k > 0 ? 26 : 34, 39]);
      if (k > 0) put('curtain', x + 44, -1264);
    }
    put(k > 0 ? 'medicineCabinet' : 'morgueDrawers', 243, -1286, [33, 100, 16]);
    for (const z of [-250, -140, 60, 220]) put('shelf', 1587, z + 17, [77, 104, 17], turn, z / 10);
    for (const [x, z] of [[60, -60], [60, 60], [-120, 250]]) put('pump', x, z, undefined, turn, 0, -420);
    for (const [x, z] of [[880, -420], [912, -396], [886, -386], [-560, -880], [-528, -900], [420, -560], [-200, -700]]) {
      put((x + z) % 4 ? 'rad' : 'toxic', x, z, undefined, x);
    }
    // Leave the rim clear of the container face at |x| = 907.2.
    for (const [x, z, y] of [[-637, -470, 0], [1290, -560, 0], [540, 290, -200], [-420, -1180, 0]]) {
      put('rad', x, z, undefined, x, 0, y);
    }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      put((i + j) % 4 ? 'rad' : 'toxic', 330 + i * 52 + j % 2 * 10, 250 + j * 34, undefined, i * 2 + j, 0, -640);
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      put(i % 3 ? 'rad' : 'toxic', 560 + i * 48, -310 + j * 40, undefined, i + j * 2, 0, -640);
    }
  }
  return rows;
}

export function addFurniture(b: BaseGeometry): void {
  for (const { x, y, z, kind, solid } of BASE_FURNITURE) {
    if (!solid) continue;
    const [w, h, d] = solid;
    const desk = kind === 'labBench' || kind === 'hospitalBed' || kind === 'morgueTable';
    b.builder.add(x - w, y, z - d, x + w, y + h, z + d, desk ? 'desk' : 'metal', { visible: false });
  }
  // Only the USE points scale with the room. The plinths keep their original dimensions.
  for (const { x, y, z } of [BASE_REWARDS.core, BASE_REWARDS.tank]) {
    b.builder.add(x - 72, y, z - 84, x + 72, y + 150, z + 84, 'metal', { visible: false });
  }
}

// Wall origins in breaker index order. Preview mounts face +Z before rotation.
// The interaction points remain in the hazards table.
function mounts(): FurniturePlace[] {
  const rows: FurniturePlace[] = [];
  const right = Math.PI / 2;
  for (const k of [1, -1]) {
    const turn = k > 0 ? 0 : Math.PI;
    function mount(x: number, floor: number, z: number, yaw: number): void {
      rows.push({ kind: 'fuseBox', x: k * x, y: floor + 56, z: k * z, yaw: yaw + turn, seed: 0 });
    }
    mount(scale(1183), 0, -252, -right);
    mount(84, 0, scale(-1121), Math.PI);
    mount(scale(1441), 0, -280, right);
    mount(k > 0 ? 145.37 : 165.93, 0, -336, 0);
    if (k > 0) {
      mount(440.91, -200, 305.2, Math.PI);
      mount(372.4, -200, -308.87, right);
      mount(350, -200, -98.43, -right);
      mount(561.35, -420, -484.4, 0);
      mount(962.06, -420, 327.6, Math.PI);
    } else {
      mount(372.4, -200, 154, right);
      mount(372.4, -200, -221.88, right);
      mount(350, -200, -90.68, -right);
      mount(539.09, -420, -484.4, 0);
      mount(372.4, -420, 147.54, right);
    }
    mount(372.4, -640, k > 0 ? -26.54 : 368.09, right);
    mount(1080.8, -640, k > 0 ? -185.16 : -147.67, -right);
    mount(372.4, -860, k > 0 ? -337.39 : -354.16, right);
  }
  return rows;
}

export const FUSE_MOUNTS: readonly FurniturePlace[] = mounts();
export const BASE_FURNITURE: readonly FurniturePlace[] = [...placements(), ...FUSE_MOUNTS];

/** Float noise from `scale()` in the placements; a drum and its cask spot are the same place within this. */
const SAME_SPOT_UNITS = 0.01;

/** The drum on each cask spot, in `BASE_HAZARDS.casks` order. The hazard view draws these so they can tip, and the furniture view leaves them out. */
export const CASK_DRUMS: readonly FurniturePlace[] = BASE_HAZARDS.casks.map((cask) => {
  const drum = BASE_FURNITURE.find((place) => (place.kind === 'rad' || place.kind === 'toxic')
    && place.y === cask.y && Math.hypot(place.x - cask.x, place.z - cask.z) < SAME_SPOT_UNITS);
  if (!drum) throw new Error('cask at ' + cask.x + ', ' + cask.y + ', ' + cask.z + ' has no drum');
  return drum;
});
const CASK_DRUM_SET: ReadonlySet<FurniturePlace> = new Set(CASK_DRUMS);

/** True for the drums of `CASK_DRUMS`: one drum per spot, drawn by the hazard view. */
export function isCaskDrum(place: FurniturePlace): boolean {
  return CASK_DRUM_SET.has(place);
}
