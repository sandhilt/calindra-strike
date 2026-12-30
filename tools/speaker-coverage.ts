/**
 * Dev-only: where can a player not hear a speaker, and where is a speaker close by?
 *   node tools/speaker-coverage.ts [mapId...] [--map] [--audible 420] [--near 220]
 *
 * Walks the same reachable nav nodes the bots use and finds the nearest speaker on the same level, with the
 * rule `nearestEmitters` plays by (`SPEAKER_AUDIBLE_UNITS`, `SAME_FLOOR_UNITS`). `audible` is the share of nodes with a
 * speaker in earshot, `well` the share with one within `--near` (well covered), both per map and per level. `--map`
 * draws each level as a grid of 128-unit cells: `#` has a speaker within `--near`, `+` one in earshot, `.` none, a space is not walkable.
 */
import { parseArgs } from 'node:util';
import { CollisionWorld, STAND_EYE, getMaps, floorAt, inYard, type MapDef } from '../shared/src/index.ts';
import { NavGrid } from '../server/src/nav.ts';
import { walkableNodes } from './sightlines.ts';

/** Mirrors `SPEAKER_AUDIBLE_UNITS` (`client/src/game/station-tracks.ts`) and `SAME_FLOOR_UNITS` (`nearby-loops.ts`). */
export const AUDIBLE_UNITS = 420;
export const SAME_FLOOR_UNITS = 120;
/** A speaker this close is well covered (units, tuning value). */
export const NEAR_UNITS = 220;
/** A node's eye is a standing player's eye over its feet, the height speakers are compared at. */
const EYE_UNITS = STAND_EYE;
const CELL_UNITS = 128;

export interface Coverage {
  nodes: number;
  /** Share of the nodes with a speaker in earshot. */
  audible: number;
  /** Share of the nodes with a speaker within the near range. */
  wellCovered: number;
  /** Per level name, the two shares above. */
  audibleByFloor: Record<string, number>;
  wellCoveredByFloor: Record<string, number>;
}

export interface Reach {
  x: number;
  y: number;
  z: number;
  /** Distance to the nearest speaker on this level, Infinity when there is none. */
  nearest: number;
  floor: string;
}

export function reaches(map: MapDef, nav: NavGrid): Reach[] {
  const speakers = map.props.filter((p) => p.kind === 'speaker');
  // Nobody hangs a speaker in the minefield outside the walls.
  return walkableNodes(nav, map).filter((n) => inYard(map, n)).map((n) => {
    const eye = n.y + EYE_UNITS;
    let nearest = Infinity;
    for (const s of speakers) {
      if (Math.abs(s.y - eye) > SAME_FLOOR_UNITS) continue;
      nearest = Math.min(nearest, Math.hypot(s.x - n.x, s.y - eye, s.z - n.z));
    }
    return { x: n.x, y: n.y, z: n.z, nearest, floor: floorAt(map.floors, n.y)?.name ?? 'térreo' };
  });
}

export function coverage(points: readonly Reach[], audible = AUDIBLE_UNITS, near = NEAR_UNITS): Coverage {
  const audibleByFloor: Record<string, number> = {};
  const wellCoveredByFloor: Record<string, number> = {};
  const totals: Record<string, number> = {};
  let inEarshot = 0;
  let well = 0;
  for (const p of points) {
    totals[p.floor] = (totals[p.floor] ?? 0) + 1;
    if (p.nearest <= audible) { inEarshot += 1; audibleByFloor[p.floor] = (audibleByFloor[p.floor] ?? 0) + 1; }
    if (p.nearest <= near) { well += 1; wellCoveredByFloor[p.floor] = (wellCoveredByFloor[p.floor] ?? 0) + 1; }
  }
  for (const floor of Object.keys(totals)) {
    audibleByFloor[floor] = (audibleByFloor[floor] ?? 0) / totals[floor];
    wellCoveredByFloor[floor] = (wellCoveredByFloor[floor] ?? 0) / totals[floor];
  }
  return { nodes: points.length, audible: inEarshot / points.length, wellCovered: well / points.length, audibleByFloor, wellCoveredByFloor };
}

function draw(map: MapDef, points: readonly Reach[], audible: number, near: number): string {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const cols = Math.ceil((maxX - minX) / CELL_UNITS);
  const rows = Math.ceil((maxZ - minZ) / CELL_UNITS);
  const out: string[] = [];
  for (const floor of map.floors.length ? map.floors.map((f) => f.name) : ['térreo']) {
    const grid = Array.from({ length: rows }, () => Array<string>(cols).fill(' '));
    for (const p of points.filter((q) => q.floor === floor)) {
      const c = Math.min(cols - 1, Math.floor((p.x - minX) / CELL_UNITS));
      const r = Math.min(rows - 1, Math.floor((p.z - minZ) / CELL_UNITS));
      const mark = p.nearest <= near ? '#' : p.nearest <= audible ? '+' : '.';
      const rank = (ch: string) => ' .+#'.indexOf(ch);
      // A cell shows its worst node, so a hole is never hidden by a covered neighbour.
      if (grid[r][c] === ' ' || rank(mark) < rank(grid[r][c])) grid[r][c] = mark;
    }
    out.push(`  ${floor}`, ...grid.map((row) => `  ${row.join('')}`));
  }
  return out.join('\n');
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { map: { type: 'boolean' }, audible: { type: 'string' }, near: { type: 'string' } },
  });
  const audible = Number(values.audible ?? AUDIBLE_UNITS);
  const near = Number(values.near ?? NEAR_UNITS);
  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  for (const map of getMaps().filter((m) => !positionals.length || positionals.includes(m.id))) {
    const nav = new NavGrid(new CollisionWorld(map), map);
    const points = reaches(map, nav);
    const c = coverage(points, audible, near);
    const floors = Object.keys(c.audibleByFloor).map((f) => `${f} audible ${pct(c.audibleByFloor[f])} well ${pct(c.wellCoveredByFloor[f])}`).join(', ');
    console.log(`${map.id.padEnd(15)} speakers=${map.props.filter((p) => p.kind === 'speaker').length} nodes=${c.nodes} audible=${pct(c.audible)} well covered=${pct(c.wellCovered)} (${floors})`);
    if (values.map) console.log(draw(map, points, audible, near));
  }
}
