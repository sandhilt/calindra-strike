/**
 * Dev-only: chooses where the extra speakers hang, so music is heard all over a map and not only on its edges.
 *   node tools/speaker-spots.ts [mapId...] [--reach 420] [--max 400] [--write]
 *
 * For each map it lists every place a cabinet can hang (a drawn solid wall face that keeps clear of the other
 * boxes, with walkable floor in front), then picks them greedily, the one that brings music to the most
 * walkable nav nodes still out of earshot first, until `--reach` units from a speaker leaves almost none.
 * `--write` rewrites `shared/src/maps/speaker-spots-table.ts`, which `getMaps` adds to the authored speakers; without it
 * the table is printed. Re-run it after a change to a map's walls and let `shared/test/speakers.test.ts` and
 * `tools/test/speaker-coverage.test.ts` say whether the table still holds.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { CollisionWorld, STAND_EYE, buildMaps, type Box, type MapDef } from '../shared/src/index.ts';
import { flatWallPropBoxes, type SpeakerFacing } from '../shared/src/maps/speaker-spots.ts';
import { NavGrid } from '../server/src/nav.ts';
import { walkableNodes } from './sightlines.ts';
import { SAME_FLOOR_UNITS } from './speaker-coverage.ts';

const TABLE_PATH = new URL('../shared/src/maps/speaker-spots-table.ts', import.meta.url);
/** The cabinet as `buildSpeakers` draws it (units), the same numbers `shared/test/speakers.test.ts` holds it to. */
const WIDTH_UNITS = 22;
const HEIGHT_UNITS = 16;
const HALF_DEPTH_UNITS = 6;
/** The grille and cones reach this far in front of the centre, past the box (units). */
const FRONT_REACH_UNITS = 8;
/** Walkable floor must start at least this far in front of the centre, so a node behind the cabinet never counts (units). */
const WALK_IN_FRONT_UNITS = 16;
/** How far the cabinet's centre stands off the wall: the back plate reaches 10 behind it, so 9 buries one unit. */
const STANDOFF_UNITS = 9;
const BARE_STANDOFF_UNITS = 6;
/**
 * Spots along a wall face stand on a grid of this many units counted from the map's origin, so the cabinets of two walls
 * (and of two rooms) line up in rows instead of each wall starting its own count. They keep `EDGE_MARGIN_UNITS` from its ends.
 */
const GRID_UNITS = 64;
/** Two cabinets whose wall-normal coordinate is this close hang on the same wall plane (units). */
const SAME_WALL_UNITS = 12;
/** A cabinet keeps this much air (units) around a sign, banner, screen or any other piece laid flat on the wall, so it never hangs over one. */
const FLUSH_DECOR_MARGIN_UNITS = 12;
/** A piece counts as laid on the wall when it starts within this far of the wall plane and stands out past it (units). */
const FLUSH_DECOR_REACH_UNITS = 2;
/** What reads as a sign on a wall: brand panels (`brand:*`), mirrors, screens and the logo and Eitri banners. Plain wall dressing is not, or no wall would be left. */
const FLUSH_DECOR_MATS: ReadonlySet<string> = new Set(['mirror', 'screen', 'logo', 'eitri']);
const isFlushDecor = (b: Box): boolean => b.visible && !b.solid && (b.mat.startsWith('brand:') || FLUSH_DECOR_MATS.has(b.mat));
const EDGE_MARGIN_UNITS = 16;
/** Every cabinet hangs at this height over its level's floor (units), so they read as one row and never as a scatter of heights. */
const HEIGHT_OVER_FLOOR_UNITS = 96;
/** A level is a floor many nodes stand on, so a perch or a stair does not get a speaker of its own. */
const LEVEL_MIN_NODES = 300;
/** Open space a cabinet needs in front of it, and the floor it must face (units). */
const FRONT_CLEAR_UNITS = 24;
const FRONT_WALK_UNITS = 48;
const FRONT_WALK_RADIUS_UNITS = 64;
const MIN_SPACING_UNITS = 24;
const EYE_UNITS = STAND_EYE;
const CELL_UNITS = 128;
const MIN_GAIN = 4;
const STOP_SILENT = 0.012;

/** Walls a cabinet may hang on: plain building surfaces, never glass, signs, light, plants or neon. */
const HOST_MATS: ReadonlySet<string> = new Set(['concrete', 'charcoal', 'metal', 'crate', 'container', 'wood', 'white', 'brick', 'tile', 'desk']);

type Face = { facing: SpeakerFacing; nx: number; nz: number };
const FACES: readonly Face[] = [
  { facing: '+z', nx: 0, nz: 1 }, { facing: '-z', nx: 0, nz: -1 }, { facing: '+x', nx: 1, nz: 0 }, { facing: '-x', nx: -1, nz: 0 },
];

interface Candidate { x: number; y: number; z: number; facing: SpeakerFacing; level: number; covers: number[]; }

class BoxGrid {
  private readonly cells = new Map<string, Box[]>();
  constructor(boxes: readonly Box[]) {
    for (const b of boxes) {
      for (let cx = Math.floor(b.min.x / CELL_UNITS); cx <= Math.floor(b.max.x / CELL_UNITS); cx++) {
        for (let cz = Math.floor(b.min.z / CELL_UNITS); cz <= Math.floor(b.max.z / CELL_UNITS); cz++) {
          const key = `${cx},${cz}`;
          const list = this.cells.get(key);
          if (list) list.push(b); else this.cells.set(key, [b]);
        }
      }
    }
  }
  /** Whether any box overlaps the volume by more than `slack` on every axis. */
  hits(min: { x: number; y: number; z: number }, max: { x: number; y: number; z: number }, slack: number): boolean {
    for (let cx = Math.floor(min.x / CELL_UNITS); cx <= Math.floor(max.x / CELL_UNITS); cx++) {
      for (let cz = Math.floor(min.z / CELL_UNITS); cz <= Math.floor(max.z / CELL_UNITS); cz++) {
        for (const b of this.cells.get(`${cx},${cz}`) ?? []) {
          if (max.x > b.min.x + slack && min.x < b.max.x - slack && max.y > b.min.y + slack && min.y < b.max.y - slack && max.z > b.min.z + slack && min.z < b.max.z - slack) return true;
        }
      }
    }
    return false;
  }
}

function levelsOf(nodes: readonly { y: number }[]): number[] {
  const counts = new Map<number, number>();
  for (const n of nodes) {
    const level = Math.round(n.y / 16) * 16;
    counts.set(level, (counts.get(level) ?? 0) + 1);
  }
  return [...counts].filter(([, count]) => count >= LEVEL_MIN_NODES).map(([level]) => level).toSorted((a, b) => a - b);
}

export interface Chosen { x: number; y: number; z: number; facing: SpeakerFacing; }

/** Whether a cabinet centred at `t` along the wall and height `y` would hang over a piece laid flat on the wall plane. */
function coversFlushDecor(decor: readonly Box[], face: { nx: number; nz: number }, plane: number, t: number, y: number): boolean {
  const alongX = face.nz !== 0;
  const halfAlong = WIDTH_UNITS / 2 + FLUSH_DECOR_MARGIN_UNITS;
  const halfUp = HEIGHT_UNITS / 2 + FLUSH_DECOR_MARGIN_UNITS;
  return decor.some((b) => {
    const front = face.nx > 0 ? b.max.x - plane : face.nx < 0 ? plane - b.min.x : face.nz > 0 ? b.max.z - plane : plane - b.min.z;
    const rear = face.nx > 0 ? b.min.x - plane : face.nx < 0 ? plane - b.max.x : face.nz > 0 ? b.min.z - plane : plane - b.max.z;
    if (front <= 0.2 || rear >= FLUSH_DECOR_REACH_UNITS) return false;
    const lo = alongX ? b.min.x : b.min.z;
    const hi = alongX ? b.max.x : b.max.z;
    return hi > t - halfAlong && lo < t + halfAlong && b.max.y > y - halfUp && b.min.y < y + halfUp;
  });
}

export function chooseSpots(map: MapDef, nav: NavGrid, reach: number, max: number): { chosen: Chosen[]; silent: number } {
  const nodes = walkableNodes(nav, map);
  const levels = levelsOf(nodes);
  const speakers = map.props.filter((p) => p.kind === 'speaker');
  const bare = speakers[0]?.station === 'escritorio';
  // A wall that already carries an authored cabinet facing the same way keeps its own row: a second one at another height
  // beside it reads as crooked, so the generator leaves that wall face alone.
  const authoredOnWall = (x: number, z: number, facing: SpeakerFacing): boolean => speakers.some((p) => {
    const sx = Math.round(Math.sin(p.yaw ?? 0));
    const sz = Math.round(Math.cos(p.yaw ?? 0));
    const sameWay = (facing === '+x' && sx > 0) || (facing === '-x' && sx < 0) || (facing === '+z' && sz > 0) || (facing === '-z' && sz < 0);
    return sameWay && (sx !== 0 ? Math.abs(p.x - x) : Math.abs(p.z - z)) <= SAME_WALL_UNITS;
  });
  const standoff = bare ? BARE_STANDOFF_UNITS : STANDOFF_UNITS;
  const drawn = new BoxGrid(map.boxes.filter((b) => b.visible));
  // Signs, banners and screens are thin boxes laid on a wall face. They do not collide with the cabinet (its back plate
  // sits in the wall), but a cabinet in front of one covers it, so their area on the wall is off limits.
  const flushDecor = [...map.boxes.filter(isFlushDecor), ...flatWallPropBoxes(map)];
  const solid = new BoxGrid(map.boxes.filter((b) => b.solid));
  const nodeCells = new Map<string, number[]>();
  nodes.forEach((n, i) => {
    const key = `${Math.floor(n.x / CELL_UNITS)},${Math.floor(n.z / CELL_UNITS)}`;
    const list = nodeCells.get(key);
    if (list) list.push(i); else nodeCells.set(key, [i]);
  });
  const nodesNear = (x: number, y: number, z: number, radius: number): number[] => {
    const out: number[] = [];
    const span = Math.ceil(radius / CELL_UNITS);
    for (let cx = Math.floor(x / CELL_UNITS) - span; cx <= Math.floor(x / CELL_UNITS) + span; cx++) {
      for (let cz = Math.floor(z / CELL_UNITS) - span; cz <= Math.floor(z / CELL_UNITS) + span; cz++) {
        for (const i of nodeCells.get(`${cx},${cz}`) ?? []) {
          const n = nodes[i];
          if (Math.abs(n.y + EYE_UNITS - y) <= SAME_FLOOR_UNITS && Math.hypot(n.x - x, n.y + EYE_UNITS - y, n.z - z) <= radius) out.push(i);
        }
      }
    }
    return out;
  };

  const placed: Chosen[] = speakers.map((s) => ({ x: s.x, y: s.y, z: s.z, facing: '+z' }));
  const candidates: Candidate[] = [];
  for (const host of map.boxes) {
    if (!host.solid || !host.visible || host.duct || host.stair || !HOST_MATS.has(host.mat)) continue;
    for (const face of FACES) {
      const alongX = face.nz !== 0;
      const lo = (alongX ? host.min.x : host.min.z) + EDGE_MARGIN_UNITS + WIDTH_UNITS / 2 - 8;
      const hi = (alongX ? host.max.x : host.max.z) - EDGE_MARGIN_UNITS - WIDTH_UNITS / 2 + 8;
      if (hi < lo) continue;
      const plane = face.nx > 0 ? host.max.x : face.nx < 0 ? host.min.x : face.nz > 0 ? host.max.z : host.min.z;
      for (let t = Math.ceil(lo / GRID_UNITS) * GRID_UNITS; t <= hi; t += GRID_UNITS) {
        for (const level of levels) {
          for (const height of [HEIGHT_OVER_FLOOR_UNITS]) {
            const y = level + height;
            if (host.min.y > y - HEIGHT_UNITS / 2 || host.max.y < y + HEIGHT_UNITS / 2) continue;
            const x = alongX ? t : plane + face.nx * standoff;
            const z = alongX ? plane + face.nz * standoff : t;
            const halfX = face.nx !== 0 ? HALF_DEPTH_UNITS : WIDTH_UNITS / 2;
            const halfZ = face.nz !== 0 ? HALF_DEPTH_UNITS : WIDTH_UNITS / 2;
            // the drawn cabinet: its box, and the grille that reaches `FRONT_REACH_UNITS` in front of the centre
            const reachX = face.nx > 0 ? FRONT_REACH_UNITS : halfX;
            const reachZ = face.nz > 0 ? FRONT_REACH_UNITS : halfZ;
            const backX = face.nx < 0 ? FRONT_REACH_UNITS : halfX;
            const backZ = face.nz < 0 ? FRONT_REACH_UNITS : halfZ;
            if (drawn.hits({ x: x - backX, y: y - HEIGHT_UNITS / 2, z: z - backZ }, { x: x + reachX, y: y + HEIGHT_UNITS / 2, z: z + reachZ }, 0.5)) continue;
            // open air in front of it, so it never faces a wall a step away
            const frontX = x + face.nx * (HALF_DEPTH_UNITS + FRONT_CLEAR_UNITS / 2);
            const frontZ = z + face.nz * (HALF_DEPTH_UNITS + FRONT_CLEAR_UNITS / 2);
            const fx = face.nx !== 0 ? FRONT_CLEAR_UNITS / 2 : WIDTH_UNITS / 2;
            const fz = face.nz !== 0 ? FRONT_CLEAR_UNITS / 2 : WIDTH_UNITS / 2;
            if (solid.hits({ x: frontX - fx, y: y - HEIGHT_UNITS / 2, z: frontZ - fz }, { x: frontX + fx, y: y + HEIGHT_UNITS / 2, z: frontZ + fz }, 0.5)) continue;
            if (authoredOnWall(x, z, face.facing)) continue;
            if (coversFlushDecor(flushDecor, face, plane, alongX ? x : z, y)) continue;
            if (placed.some((s) => Math.hypot(s.x - x, s.y - y, s.z - z) < MIN_SPACING_UNITS)) continue;
            // walkable floor of this level in front of it
            const wx = x + face.nx * FRONT_WALK_UNITS;
            const wz = z + face.nz * FRONT_WALK_UNITS;
            const walkable = nodesNear(wx, level + EYE_UNITS, wz, FRONT_WALK_RADIUS_UNITS)
              .some((i) => (nodes[i].x - x) * face.nx + (nodes[i].z - z) * face.nz >= WALK_IN_FRONT_UNITS);
            if (!walkable) continue;
            candidates.push({ x, y, z, facing: face.facing, level, covers: nodesNear(x, y, z, reach) });
          }
        }
      }
    }
  }

  const covered = new Uint8Array(nodes.length);
  for (const s of placed) for (const i of nodesNear(s.x, s.y, s.z, reach)) covered[i] = 1;
  const silent = () => covered.reduce((n, c) => n + (c ? 0 : 1), 0) / nodes.length;
  const gains = candidates.map((c) => c.covers.length);
  const fresh = (c: Candidate) => c.covers.reduce((n, i) => n + (covered[i] ? 0 : 1), 0);
  const chosen: Chosen[] = [];
  while (chosen.length < max && silent() > STOP_SILENT) {
    let best = -1;
    for (let i = 0; i < candidates.length; i++) if (gains[i] > MIN_GAIN - 1 && (best < 0 || gains[i] > gains[best])) best = i;
    if (best < 0) break;
    const gain = fresh(candidates[best]);
    if (gain !== gains[best]) { gains[best] = gain; continue; }
    const pick = candidates[best];
    chosen.push({ x: pick.x, y: pick.y, z: pick.z, facing: pick.facing });
    placed.push(pick);
    for (const i of pick.covers) covered[i] = 1;
    gains[best] = 0;
    // a neighbour inside the minimum spacing can no longer hang
    candidates.forEach((c, i) => { if (gains[i] > 0 && Math.hypot(c.x - pick.x, c.y - pick.y, c.z - pick.z) < MIN_SPACING_UNITS) gains[i] = 0; });
  }
  return { chosen, silent: silent() };
}

const num = (v: number) => String(Math.round(v * 100) / 100);

function tableSource(tables: Record<string, Chosen[]>): string {
  const body = Object.entries(tables).map(([id, spots]) =>
    `  '${id}': [\n${spots.map((s) => `    [${num(s.x)}, ${num(s.y)}, ${num(s.z)}, '${s.facing}'],`).join('\n')}\n  ],`).join('\n');
  return `${HEADER}\nexport const SPEAKER_SPOTS: Readonly<Record<string, readonly SpeakerSpot[]>> = {\n${body}\n};\n`;
}

const HEADER = `import type { SpeakerSpot } from './speaker-spots.ts';

/**
 * Extra speakers, written by \`node tools/speaker-spots.ts --write\`: each hangs on a drawn solid wall face with open floor
 * in front, picked greedily by the walkable nav nodes it brings music to, so music is heard all over a map and not
 * only on its edges. Do not edit by hand, re-run the tool after a change to a map's walls. \`withSpeakerSpots\`
 * (\`speaker-spots.ts\`) adds them to the speakers each map authors.
 */`;

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { reach: { type: 'string' }, max: { type: 'string' }, write: { type: 'boolean' } },
  });
  const reach = Number(values.reach ?? 420);
  const max = Number(values.max ?? 400);
  const tables: Record<string, Chosen[]> = {};
  for (const map of buildMaps().filter((m) => !positionals.length || positionals.includes(m.id))) {
    const nav = new NavGrid(new CollisionWorld(map), map);
    const { chosen, silent } = chooseSpots(map, nav, reach, max);
    tables[map.id] = chosen;
    console.error(`${map.id.padEnd(15)} +${chosen.length} speakers, ${(silent * 100).toFixed(1)}% of nodes still farther than ${reach} from one`);
  }
  if (values.write) {
    if (positionals.length) throw new Error('--write rewrites the whole table, so pass no map ids');
    writeFileSync(TABLE_PATH, tableSource(tables));
  } else {
    console.log(tableSource(tables));
  }
}
