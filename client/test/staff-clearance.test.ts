import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { type Box, getMaps, type MapProp, staffOutfit } from '@calindra-strike/shared';
import { Parts } from '../src/game/render/prop-parts.ts';
import { addMannequinBody, addMannequinHand, addMannequinSleeve, armMatrix } from '../src/game/render/prop-models.ts';
import { ARM_REST, type ArmPose, fryHandSeed, STAFF_CYCLE_SECONDS, staffArmPose } from '../src/game/render/prop-motion.ts';

/*
 * Every staff arm, in every pose of its work cycle, against every drawn box and every other figure, on every map.
 * The arm is tested as the triangles it is drawn with, so a pitched forearm is not judged by its loose world box.
 * A counter may be touched only from above: an arm may rest over a counter top, never pass into it. Everything else
 * keeps CLEARANCE_UNITS of air.
 */

type Staff = Extract<MapProp, { kind: 'staff' }>;
type Vec = readonly [number, number, number];
interface Bounds { readonly min: Vec; readonly max: Vec }
interface Contact { placement: string; side: 1 | -1; part: string; label: string; box: string; sink: number }

/** Clearance an arm keeps from every drawn box that is not a counter, and from other figures (units, tuning value). */
const CLEARANCE_UNITS = 3;
/** Poses sampled across one work cycle of each role. */
const SAMPLES = 48;
/** A counter is a wide block its figure works behind, with its top a fixed height above the feet. */
const COUNTER_MIN_WIDTH_UNITS = 60;
const COUNTER_TOP_MIN_UNITS = 38;
const COUNTER_TOP_MAX_UNITS = 60;
/**
 * A fry cook's hand holds its basket's grip, and the grip is over its own vat: the vat's grate bars and the rim lie under the
 * hand, so they are not kept clear. The vat's own box is still no entry (first test). Half sizes of a vat's footprint, and the
 * height of the grate above the vat top (units).
 */
const VAT_HALF_X_UNITS = 14;
const VAT_HALF_Z_UNITS = 18;
const GRATE_TOP_ABOVE_VAT_UNITS = 6;

/** A grate or rim box sitting over a fryer's vat that a fry cook's hand holds the basket over. */
function isHeldFryerPart(box: Box, p: Staff, fryers: readonly Extract<MapProp, { kind: 'fryer' }>[]): boolean {
  if (p.role !== 'fryCook') return false;
  return fryers.some((f) => box.min.x > f.x - VAT_HALF_X_UNITS && box.max.x < f.x + VAT_HALF_X_UNITS
    && box.min.z > f.z - VAT_HALF_Z_UNITS && box.max.z < f.z + VAT_HALF_Z_UNITS
    && box.max.y <= f.y + GRATE_TOP_ABOVE_VAT_UNITS);
}

/** Boxes farther than this from a figure are too far for any of its parts to reach (units). */
const NEAR_UNITS = 100;

const maps = getMaps();

function staffOf(props: readonly MapProp[]): Staff[] {
  return props.filter((p): p is Staff => p.kind === 'staff');
}

function vec(p: { x: number; y: number; z: number }): Vec {
  return [p.x, p.y, p.z];
}

function boundsOf(geometry: THREE.BufferGeometry | null): Bounds {
  assert.ok(geometry, 'geometry');
  const box = new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute);
  return { min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] };
}

/** The whole figure without its arms, in the world frame the store draws it in. */
function bodyBounds(p: Staff): Bounds {
  const parts = new Parts();
  addMannequinBody(parts, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, outfit: staffOutfit(p.uniform, p.role) });
  return boundsOf(parts.merge());
}

function merged(build: (parts: Parts) => void): Float32Array {
  const parts = new Parts();
  build(parts);
  const geometry = parts.merge();
  assert.ok(geometry, 'arm geometry');
  return new Float32Array(geometry.getAttribute('position').array);
}

/** World-space triangles (9 numbers each) of the upper arm and of the forearm with its hand, for one pose. */
function armParts(p: Staff, side: 1 | -1, pose: ArmPose): { sleeve: Float32Array; forearm: Float32Array } {
  const matrix = armMatrix(new THREE.Matrix4(), p, side, pose);
  return {
    sleeve: merged((parts) => { parts.atMatrix(matrix); addMannequinSleeve(parts, 0); }),
    forearm: merged((parts) => { parts.atMatrix(matrix); addMannequinHand(parts); }),
  };
}

function sub(a: Vec, b: Vec): Vec { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a: Vec, b: Vec): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: Vec, b: Vec): Vec {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/**
 * Exact triangle against axis-aligned box (separating axis theorem, Akenine-Moeller). The box is grown by `grow` on every
 * side. Returns the lowest point of the triangle when it touches, else null.
 */
function touchLowest(positions: Float32Array, offset: number, lo: Vec, hi: Vec, grow: number): number | null {
  const c: Vec = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const h: Vec = [(hi[0] - lo[0]) / 2 + grow, (hi[1] - lo[1]) / 2 + grow, (hi[2] - lo[2]) / 2 + grow];
  const v: Vec[] = [0, 1, 2].map((k) => [
    positions[offset + k * 3] - c[0], positions[offset + k * 3 + 1] - c[1], positions[offset + k * 3 + 2] - c[2],
  ]);
  const lowest = Math.min(positions[offset + 1], positions[offset + 4], positions[offset + 7]);
  for (let axis = 0; axis < 3; axis++) {
    const low = Math.min(v[0][axis], v[1][axis], v[2][axis]);
    const high = Math.max(v[0][axis], v[1][axis], v[2][axis]);
    if (low > h[axis] || high < -h[axis]) return null;
  }
  const normal = cross(sub(v[1], v[0]), sub(v[2], v[0]));
  const reach = h[0] * Math.abs(normal[0]) + h[1] * Math.abs(normal[1]) + h[2] * Math.abs(normal[2]);
  if (Math.abs(dot(normal, v[0])) > reach) return null;
  for (const edge of [sub(v[1], v[0]), sub(v[2], v[1]), sub(v[0], v[2])]) {
    for (let k = 0; k < 3; k++) {
      const unit: Vec = k === 0 ? [1, 0, 0] : k === 1 ? [0, 1, 0] : [0, 0, 1];
      const axis = cross(unit, edge);
      const projected = v.map((q) => dot(axis, q));
      const radius = h[0] * Math.abs(axis[0]) + h[1] * Math.abs(axis[1]) + h[2] * Math.abs(axis[2]);
      if (Math.min(...projected) > radius || Math.max(...projected) < -radius) return null;
    }
  }
  return lowest;
}

/** The lowest point of any triangle of an arm part that touches the box, or null. */
function touchPoint(part: Float32Array, box: Bounds, grow: number): number | null {
  let deepest: number | null = null;
  for (let o = 0; o < part.length; o += 9) {
    const low = touchLowest(part, o, box.min, box.max, grow);
    if (low !== null && (deepest === null || low < deepest)) deepest = low;
  }
  return deepest;
}

/**
 * Every pose a figure goes through: its rest pose, then one work cycle of its role, for each arm that works. A fry cook's
 * resting hand is only the rest pose; its working hands follow their basket's cycle with their own seed.
 */
function poses(p: Staff): { side: 1 | -1; pose: ArmPose; label: string }[] {
  const out: { side: 1 | -1; pose: ArmPose; label: string }[] = [];
  for (const side of [1, -1] as const) {
    out.push({ side, pose: { ...ARM_REST }, label: 'rest' });
    const working = p.role !== 'fryCook' || (p.fryHands?.includes(side > 0 ? 'right' : 'left') ?? false);
    if (!working) continue;
    const seed = p.role === 'fryCook' ? fryHandSeed(side) : 0;
    for (let i = 0; i < SAMPLES; i++) {
      const seconds = (i / SAMPLES) * STAFF_CYCLE_SECONDS[p.role];
      out.push({ side, pose: { ...staffArmPose({ pitch: 0, roll: 0 }, p.role, side, seconds, seed) }, label: `${seconds.toFixed(2)}s` });
    }
  }
  return out;
}

/** Boxes that could touch a figure at (p.x, p.z): anything within NEAR_UNITS of it in the ground plane. */
function nearBoxes(boxes: readonly Box[], p: Staff): Box[] {
  return boxes.filter((b) => b.min.x < p.x + NEAR_UNITS && b.max.x > p.x - NEAR_UNITS && b.min.z < p.z + NEAR_UNITS && b.max.z > p.z - NEAR_UNITS);
}

/** A counter: a wide block its figure works behind, with its top at counter height above the feet. */
function isCounter(box: Box, p: Staff): boolean {
  const top = box.max.y - p.y;
  return top >= COUNTER_TOP_MIN_UNITS && top <= COUNTER_TOP_MAX_UNITS && box.max.x - box.min.x >= COUNTER_MIN_WIDTH_UNITS;
}

/**
 * A piece of counter: a counter, or a box set inside one's footprint below its top (a glowing strip or a sign built into
 * the till). The arm may reach a counter's back face, so such a piece gets the counter's rule: no entry, no clearance.
 */
function isCounterPiece(box: Box, p: Staff, counters: readonly Box[]): boolean {
  if (isCounter(box, p)) return true;
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  return counters.some((c) => cx > c.min.x && cx < c.max.x && cz > c.min.z && cz < c.max.z && box.max.y <= c.max.y);
}

function placeOf(p: Staff): string {
  return `${p.role} at ${p.x}, ${p.y}, ${p.z} (${p.uniform})`;
}

function boxOf(b: Box): string {
  return `${b.mat} ${b.min.x}..${b.max.x}, ${b.min.y}..${b.max.y}, ${b.min.z}..${b.max.z}`;
}

/** One line per failing placement: how many contacts, and the deepest one (how far below the box top the arm sits). */
function summarize(contacts: Contact[]): string[] {
  const byPlacement = new Map<string, Contact[]>();
  for (const c of contacts) byPlacement.set(c.placement, [...(byPlacement.get(c.placement) ?? []), c]);
  return [...byPlacement].map(([placement, list]) => {
    const deepest = list.reduce((a, b) => (b.sink > a.sink ? b : a));
    return `${placement}: ${list.length} contacts, deepest ${deepest.sink.toFixed(1)} below the top of ${deepest.box} (${deepest.part}, ${deepest.label}, side ${deepest.side})`;
  });
}

for (const map of maps) {
  const figures = staffOf(map.props);
  if (figures.length === 0) continue;
  const drawn: Box[] = map.boxes.filter((box) => box.visible && box.mat !== 'clip');
  const bodies = new Map<Staff, Bounds>(figures.map((p) => [p, bodyBounds(p)]));

  test(`${map.id}: no staff arm passes into a drawn box, counter or not, in any pose`, () => {
    const contacts: Contact[] = [];
    for (const p of figures) {
      const obstacles = nearBoxes(drawn, p);
      for (const { side, pose, label } of poses(p)) {
        const parts = armParts(p, side, pose);
        for (const [part, name] of [[parts.sleeve, 'sleeve'], [parts.forearm, 'forearm']] as const) {
          for (const box of obstacles) {
            const low = touchPoint(part, { min: vec(box.min), max: vec(box.max) }, 0);
            if (low !== null) contacts.push({ placement: placeOf(p), side, part: name, label, box: boxOf(box), sink: box.max.y - low });
          }
        }
      }
    }
    assert.deepEqual(summarize(contacts), []);
  });

  test(`${map.id}: no staff arm comes within ${CLEARANCE_UNITS} units of a drawn box that is not a counter, or of another figure`, () => {
    const contacts: Contact[] = [];
    for (const p of figures) {
      const near = nearBoxes(drawn, p);
      const counters = near.filter((box) => isCounter(box, p));
      const obstacles = near.filter((box) => !isCounterPiece(box, p, counters) && !isHeldFryerPart(box, p, map.props.filter((q): q is Extract<MapProp, { kind: 'fryer' }> => q.kind === 'fryer')));
      const others = figures.filter((o) => o !== p);
      for (const { side, pose, label } of poses(p)) {
        const parts = armParts(p, side, pose);
        for (const [part, name] of [[parts.sleeve, 'sleeve'], [parts.forearm, 'forearm']] as const) {
          for (const box of obstacles) {
            const low = touchPoint(part, { min: vec(box.min), max: vec(box.max) }, CLEARANCE_UNITS);
            if (low !== null) contacts.push({ placement: placeOf(p), side, part: name, label, box: boxOf(box), sink: box.max.y - low });
          }
          for (const other of others) {
            const body = bodies.get(other);
            assert.ok(body);
            const low = touchPoint(part, body, CLEARANCE_UNITS);
            if (low !== null) contacts.push({ placement: placeOf(p), side, part: name, label, box: `${placeOf(other)} body`, sink: body.max[1] - low });
          }
        }
      }
    }
    assert.deepEqual(summarize(contacts), []);
  });
}
