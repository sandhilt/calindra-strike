import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPONS } from '@calindra-strike/shared';
import { Box3, Mesh, Object3D, Vector3 } from 'three';
import { buildSingleWeapon, RED_DOT_MATERIAL, RETICLE_MATERIAL } from '../src/game/render/weapons3d.ts';

/** Two meshes count as one piece when their boxes are this close (model units). */
const TOUCH_UNITS = 0.05;
/** The belt length the viewer and the match build the LMG with, so its rounds are in the rest pose. */
const BELT_LINKS = 12;

interface Part {
  box: Box3;
  /** The mesh's own bounds, for the failure message. */
  label: string;
}

/** Distance between two boxes, zero when they touch or overlap. */
function gapBetween(a: Box3, b: Box3): number {
  const dx = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const dy = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
  const dz = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return new Vector3(dx, dy, dz).length();
}

/** Every mesh drawn at rest: hidden ones (an ejected shell, an unfired casing) are not part of the pose. */
function restingParts(root: Object3D): Part[] {
  root.updateMatrixWorld(true);
  const parts: Part[] = [];
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || mesh.material === RETICLE_MATERIAL || mesh.material === RED_DOT_MATERIAL) return;
    for (let up: Object3D | null = mesh; up; up = up.parent) if (!up.visible) return;
    const box = new Box3().setFromObject(mesh, true);
    parts.push({ box, label: `x[${box.min.x.toFixed(2)},${box.max.x.toFixed(2)}] y[${box.min.y.toFixed(2)},${box.max.y.toFixed(2)}] z[${box.min.z.toFixed(2)},${box.max.z.toFixed(2)}]` });
  });
  return parts;
}

/** The pieces the parts form when parts within TOUCH_UNITS of each other join. */
function islands(parts: readonly Part[]): Part[][] {
  const unplaced = new Set(parts);
  const result: Part[][] = [];
  for (const first of parts) {
    if (!unplaced.has(first)) continue;
    unplaced.delete(first);
    const island = [first];
    for (const part of island) {
      for (const other of [...unplaced]) {
        if (gapBetween(part.box, other.box) > TOUCH_UNITS) continue;
        unplaced.delete(other);
        island.push(other);
      }
    }
    result.push(island);
  }
  return result;
}

/** What a detached piece is and how far it hangs from the main body. */
function describeDetached(piece: readonly Part[], body: readonly Part[]): string {
  const gap = Math.min(...piece.flatMap(p => body.map(b => gapBetween(p.box, b.box))));
  return `${piece.length} mesh(es) at ${piece.map(p => p.label).join(' / ')}, gap ${gap.toFixed(2)} units`;
}

for (const def of WEAPONS) {
  test(`${def.tag} is one connected piece at rest`, () => {
    const { group } = buildSingleWeapon(def.id, BELT_LINKS, 'standard');
    const parts = restingParts(group);
    assert.ok(parts.length > 0, `${def.tag} has no drawn meshes`);
    const pieces = islands(parts).sort((a, b) => b.length - a.length);
    const [body = [], ...detached] = pieces;
    const detail = detached.map(piece => describeDetached(piece, body)).join('; ');
    assert.equal(detached.length, 0, `${def.tag} has ${detached.length} detached piece(s): ${detail}`);
  });
}
