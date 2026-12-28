import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Box } from '../src/index.ts';
import { coplanarOverlaps, type CoplanarOverlap } from '../src/maps/coplanar.ts';

interface Region { x1: number; x2: number; z1: number; z2: number }

/** Flush faces of the glass lift shaft, the lime strip at its doorway and the Mirante and food court rails, both halves. */
const LIFT: readonly Region[] = [{ x1: -70, x2: 70, z1: -700, z2: -640 }, { x1: -70, x2: 70, z1: 640, z2: 700 }];
const RAILS: readonly Region[] = [
  { x1: -1400, x2: -40, z1: -690, z2: -660 }, { x1: 40, x2: 1400, z1: -690, z2: -660 },
  { x1: -1400, x2: -40, z1: 660, z2: 690 }, { x1: 40, x2: 1400, z1: 660, z2: 690 },
];
/** The small kiosks of the atrium: their walls, roof and counter share no plane (the roof band flickered at the corners). */
const KIOSKS: readonly Region[] = [[-640, -120], [-1350, -470], [-110, -350], [1340, -180]].map(([x, z]) => ({ x1: x - 50, x2: x + 50, z1: z - 50, z2: z + 50 }));

const touches = (box: Box, r: Region): boolean => box.max.x >= r.x1 && box.min.x <= r.x2 && box.max.z >= r.z1 && box.min.z <= r.z2;
/** A box lying inside a region: the rails and lift panes, not the long roof glass that merely crosses one. */
const inside = (box: Box, r: Region): boolean => box.min.x >= r.x1 && box.max.x <= r.x2 && box.min.z >= r.z1 && box.max.z <= r.z2;

function describe(h: CoplanarOverlap): string {
  const b = (box: Box) => `${box.mat}${box.tint === undefined ? '' : '/' + box.tint.toString(16)} [${box.min.x},${box.min.y},${box.min.z}]-[${box.max.x},${box.max.y},${box.max.z}]`;
  return `${h.axis}${h.side} at ${h.plane}: ${b(h.boxes[0])} / ${b(h.boxes[1])}`;
}

const AXES = ['x', 'y', 'z'] as const;
const SIDES = ['min', 'max'] as const;

/**
 * Glass is drawn on both sides (DoubleSide), so a pane is flush with an opaque box's face on either side of the plane: this
 * checks every face of a glass box against every face of an opaque box, whichever way either faces.
 */
function glassFlush(boxes: readonly Box[], regions: readonly Region[]): string[] {
  const panes = boxes.filter((box) => box.mat === 'glass' && box.visible && regions.some((r) => inside(box, r)));
  const opaque = boxes.filter((box) => box.visible && box.mat !== 'glass' && box.mat !== 'clip');
  const out: string[] = [];
  for (const pane of panes) for (const other of opaque) {
    if (other === pane) continue;
    for (const axis of AXES) {
      const [u, v] = AXES.filter((a) => a !== axis);
      for (const ps of SIDES) for (const os of SIDES) {
        if (Math.abs(pane[ps][axis] - other[os][axis]) > 0.01) continue;
        const overlap = (a: 'x' | 'y' | 'z') => Math.min(pane.max[a], other.max[a]) - Math.max(pane.min[a], other.min[a]);
        if (overlap(u) > 0.01 && overlap(v) > 0.01) out.push(`${axis}=${pane[ps][axis]} pane ${pane.min.x},${pane.min.y},${pane.min.z}-${pane.max.x},${pane.max.y},${pane.max.z} / ${other.mat} ${other.min.x},${other.min.y},${other.min.z}-${other.max.x},${other.max.y},${other.max.z}`);
      }
    }
  }
  return out;
}

for (const id of ['shopping', 'shopping-natal']) {
  const map = getMaps().find((m) => m.id === id);
  if (!map) throw new Error(`no map ${id}`);
  const overlaps = coplanarOverlaps(map.boxes);

  test(`${id}: the glass lift shaft and its lime strip share no plane with the slabs, roof or posts`, () => {
    const hits = overlaps.filter((h) => h.boxes.some((box) => LIFT.some((r) => touches(box, r))));
    assert.deepEqual(hits.map(describe), []);
  });

  test(`${id}: the Mirante and food court glass rails share no plane with the columns or slabs`, () => {
    const hits = overlaps.filter((h) => h.boxes.some((box) => box.mat === 'glass' && RAILS.some((r) => touches(box, r))));
    assert.deepEqual(hits.map(describe), []);
  });

  test(`${id}: no glass rail or lift pane is flush with a column or slab on either side`, () => {
    assert.deepEqual(glassFlush(map.boxes, [...RAILS, ...LIFT]), []);
  });

  test(`${id}: the atrium kiosks share no plane between their walls, roof and counter`, () => {
    const hits = overlaps.filter((h) => h.boxes.some((box) => KIOSKS.some((r) => touches(box, r))));
    assert.deepEqual(hits.map(describe), []);
  });
}
