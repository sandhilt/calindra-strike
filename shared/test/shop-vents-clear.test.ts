import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMaps } from '../src/index.ts';
import type { Box, MapDef, MapProp } from '../src/index.ts';

type Vent = Extract<MapProp, { kind: 'vent' }>;

/** How far in front of a grille, and how far behind it, a display may stand before the grille hides it (units). */
const FRONT_UNITS = 14;
const BEHIND_UNITS = 6;
/** A box at least this long in a horizontal direction is the room's shell (walls, ceiling, floor), not a display (units). */
const SHELL_UNITS = 150;
/** Overlaps thinner than this are faces that merely touch (units). */
const SLACK_UNITS = 0.5;

const shoppingMaps = getMaps().filter((map) => map.id.startsWith('shopping'));

/** The unit direction a grille blows out of (its face points there). */
function outward(v: Vent): { x: number; z: number } {
  return { x: Math.round(-Math.sin(v.yaw)), z: Math.round(-Math.cos(v.yaw)) };
}

/** A box spanning [a0, a1] on one axis and [b0, b1] on another, of the grille's own depth range [d0, d1] along its outward axis. */
function volume(v: Vent, depth0: number, depth1: number): Box {
  const out = outward(v);
  const alongX = out.z !== 0;
  const face = alongX ? v.z : v.x;
  const a = face + depth0 * (alongX ? out.z : out.x);
  const b = face + depth1 * (alongX ? out.z : out.x);
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const half = v.width / 2;
  return {
    min: { x: alongX ? v.x - half : lo, y: v.y - v.height / 2, z: alongX ? lo : v.z - half },
    max: { x: alongX ? v.x + half : hi, y: v.y + v.height / 2, z: alongX ? hi : v.z + half },
    mat: 'white', solid: false, shootThrough: false, visible: true,
  } as Box;
}

function overlaps(a: Box, b: Box): boolean {
  const reach = (lo: number, hi: number, lo2: number, hi2: number) => Math.min(hi, hi2) - Math.max(lo, lo2) > SLACK_UNITS;
  return reach(a.min.x, a.max.x, b.min.x, b.max.x) && reach(a.min.y, a.max.y, b.min.y, b.max.y) && reach(a.min.z, a.max.z, b.min.z, b.max.z);
}

function isShell(b: Box): boolean {
  return b.max.x - b.min.x >= SHELL_UNITS || b.max.z - b.min.z >= SHELL_UNITS;
}

function label(v: Vent): string {
  return `vent at (${v.x}, ${v.y}, ${v.z})`;
}

/** The wall a grille hangs on: a box whose face is the grille's own face, so it is never a display in the way. */
function isMount(v: Vent, b: Box): boolean {
  const out = outward(v);
  const alongX = out.z !== 0;
  const face = alongX ? v.z : v.x;
  const surface = out.x + out.z > 0 ? (alongX ? b.max.z : b.max.x) : (alongX ? b.min.z : b.min.x);
  return Math.abs(surface - face) < SLACK_UNITS;
}

function blockers(map: MapDef, v: Vent, depth0: number, depth1: number): Box[] {
  const zone = volume(v, depth0, depth1);
  return map.boxes.filter((b) => b.visible && b.mat !== 'clip' && !isShell(b) && !isMount(v, b) && overlaps(zone, b));
}

describe('air conditioning grilles in the shops', () => {
  for (const map of shoppingMaps) {
    const vents = map.props.filter((p): p is Vent => p.kind === 'vent');

    it(`${map.id}: no grille has a display, shelf, sign or screen standing in front of it`, () => {
      const hits = vents.map((v) => ({ v, hit: blockers(map, v, 0.5, FRONT_UNITS)[0] })).filter((h) => h.hit);
      assert.deepEqual(hits.map((h) => `${label(h.v)} in front: ${h.hit?.mat} x ${h.hit?.min.x}..${h.hit?.max.x} y ${h.hit?.min.y}..${h.hit?.max.y}`), []);
    });

    it(`${map.id}: no grille is hidden behind a display, shelf, sign or screen`, () => {
      const hits = vents.map((v) => ({ v, hit: blockers(map, v, -BEHIND_UNITS, -0.5)[0] })).filter((h) => h.hit);
      assert.deepEqual(hits.map((h) => `${label(h.v)} behind: ${h.hit?.mat} x ${h.hit?.min.x}..${h.hit?.max.x} y ${h.hit?.min.y}..${h.hit?.max.y}`), []);
    });
  }
});
