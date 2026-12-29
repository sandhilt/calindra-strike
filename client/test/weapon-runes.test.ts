import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, WEAPONS, type WeaponId } from '@calindra-strike/shared';
import { Box3, Mesh, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { RETICLE_MATERIAL, buildSingleWeapon, ENGRAVED_RUNE_NAME, type WeaponSkin } from '../src/game/render/weapons3d.ts';
import { RUNE_DEPTH_UNITS } from '../src/game/render/weapon-render-spec.ts';
import { RUNES, type Stroke } from '../src/game/render/runes.ts';
import { canonicalStrokes, sameShape } from './rune-shapes.ts';

/** A rune's outer face may sit a little off a host face (an older rune stands half its depth proud). */
const FACE_TOLERANCE_UNITS = RUNE_DEPTH_UNITS / 2 + 0.01;
/** Bounds are compared with this slack (model units). */
const BOUNDS_TOLERANCE_UNITS = 0.01;
/** The lime of the standard finish; a gilded rune is never this colour. */
const LIME_HEX = 'a5fa00';

interface Drawn {
  mesh: Mesh;
  box: Box3;
  rune: boolean;
}

/** Every mesh drawn on the built model, with its bounds. Hidden meshes and the sight reticles are not part of the picture. */
function drawn(root: Object3D): Drawn[] {
  root.updateMatrixWorld(true);
  const parts: Drawn[] = [];
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh || mesh.material === RETICLE_MATERIAL) return;
    for (let up: Object3D | null = mesh; up; up = up.parent) if (!up.visible) return;
    parts.push({ mesh, box: new Box3().setFromObject(mesh, true), rune: mesh.name === ENGRAVED_RUNE_NAME });
  });
  return parts;
}

function runesOf(skin: WeaponSkin, id: (typeof WEAPONS)[number]['id']) {
  const parts = drawn(buildSingleWeapon(id, 12, skin).group);
  return { parts, runes: parts.filter(p => p.rune), hosts: parts.filter(p => !p.rune) };
}

/**
 * The glyph engraved on one side of a built gun, in the glyph's own frame. `engraveRune` puts a stroke at glyph (gx, gy) as world
 * (z = z0 - side * gx, y = y0 + gy), turned about x; its box is `length + size * share` long and `size * share` tall, so the
 * length is the depth less the height.
 */
function engravedStrokes(runes: readonly Drawn[], side: 1 | -1): Stroke[] {
  return runes
    .map(({ mesh }) => mesh)
    .filter((mesh) => Math.sign(new Vector3().setFromMatrixPosition(mesh.matrixWorld).x) === side)
    .map((mesh): Stroke => {
      const centre = new Vector3().setFromMatrixPosition(mesh.matrixWorld);
      const dir = new Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
      const gx = -side * centre.z;
      const gy = centre.y;
      const dx = -side * dir.z;
      const dy = dir.y;
      const half = (mesh.scale.z - mesh.scale.y) / 2;
      return [gx - dx * half, gy - dy * half, gx + dx * half, gy + dy * half];
    });
}

test('the rune read back from a gun is the glyph its render spec names', () => {
  const read = canonicalStrokes(engravedStrokes(runesOf('standard', WEAPON.RIFLE).runes, 1));
  assert.ok(sameShape(read, canonicalStrokes(RUNES.raidho)), 'the R7 engraves its raidho');
});

/**
 * Guns the owner keeps with their runes, though the runes fall within the tolerance: Odin's ansuz and Freyr's fehu, the Martelo's
 * thurisaz and Vidar's wunjo. No other pair of guns may share a shape.
 */
const KEPT_NEAR_GUNS: readonly (readonly [WeaponId, WeaponId])[] = [[WEAPON.ODIN, WEAPON.FREYR], [WEAPON.HAMMER, WEAPON.VIDAR]];

test('every gun engraves its own rune: no two guns show the same shape', () => {
  const shapes = WEAPONS.map((def) => ({ id: def.id, tag: def.tag, strokes: canonicalStrokes(engravedStrokes(runesOf('standard', def.id).runes, 1)) }));
  const repeats: string[] = [];
  shapes.forEach((a, i) => {
    for (const b of shapes.slice(i + 1)) {
      if (KEPT_NEAR_GUNS.some(([x, y]) => (x === a.id && y === b.id) || (x === b.id && y === a.id))) continue;
      if (sameShape(a.strokes, b.strokes)) repeats.push(`${a.tag} and ${b.tag}`);
    }
  });
  assert.deepEqual(repeats, []);
});

/** Which face of a host the rune's outer face sits on: the sign of the side, and the host box that carries it. */
function flushHost(rune: Box3, side: 1 | -1, hosts: readonly Drawn[]): Drawn | undefined {
  const outer = side === 1 ? 'max' : 'min';
  return hosts.find(({ box: host }) => {
    if (Math.abs(rune[outer].x - host[outer].x) > FACE_TOLERANCE_UNITS) return false;
    // The rune must lie on the host, not beside it: its y and z spans overlap the host's.
    const overlapsY = rune.min.y <= host.max.y && rune.max.y >= host.min.y;
    const overlapsZ = rune.min.z <= host.max.z && rune.max.z >= host.min.z;
    return overlapsY && overlapsZ;
  });
}

for (const def of WEAPONS) {
  test(`${def.tag} wears an engraved rune on both sides`, () => {
    const { runes } = runesOf('standard', def.id);
    assert.ok(runes.length > 0, `${def.tag} has no engraved rune`);
    const sides = new Set(runes.map(({ mesh }) => Math.sign(new Vector3().setFromMatrixPosition(mesh.matrixWorld).x)));
    assert.ok(sides.has(1) && sides.has(-1), `${def.tag} has runes on one side only`);
  });

  test(`${def.tag} runes lie inside the gun's bounds`, () => {
    const { parts, runes } = runesOf('standard', def.id);
    const bounds = new Box3();
    for (const { box } of parts) bounds.union(box);
    for (const { box } of runes) {
      assert.ok(box.min.x >= bounds.min.x - BOUNDS_TOLERANCE_UNITS && box.max.x <= bounds.max.x + BOUNDS_TOLERANCE_UNITS, `${def.tag}: rune outside bounds in x`);
      assert.ok(box.min.y >= bounds.min.y - BOUNDS_TOLERANCE_UNITS && box.max.y <= bounds.max.y + BOUNDS_TOLERANCE_UNITS, `${def.tag}: rune outside bounds in y`);
      assert.ok(box.min.z >= bounds.min.z - BOUNDS_TOLERANCE_UNITS && box.max.z <= bounds.max.z + BOUNDS_TOLERANCE_UNITS, `${def.tag}: rune outside bounds in z`);
    }
  });

  test(`${def.tag} runes sit flush on a face of the gun`, () => {
    const { runes, hosts } = runesOf('standard', def.id);
    for (const { mesh, box } of runes) {
      const side = Math.sign(new Vector3().setFromMatrixPosition(mesh.matrixWorld).x) as 1 | -1;
      assert.ok(flushHost(box, side, hosts), `${def.tag}: rune stroke at x ${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)} has no face under it`);
    }
  });

  test(`${def.tag} runes are not buried in another part`, () => {
    const { runes, hosts } = runesOf('standard', def.id);
    for (const { mesh } of runes) {
      // Each stroke is its own mesh, so its centre is on the glyph; step out past the face to where a viewer stands.
      const centre = new Vector3().setFromMatrixPosition(mesh.matrixWorld);
      const side = Math.sign(centre.x);
      const outside = centre.clone();
      outside.x += side * (RUNE_DEPTH_UNITS / 2 + 0.02);
      const covering = hosts.find(({ box }) => box.containsPoint(outside));
      const where = centre.toArray().map(v => v.toFixed(2)).join(', ');
      assert.ok(!covering, `${def.tag}: rune at ${where} is covered by a part at x[${covering?.box.min.x.toFixed(2)},${covering?.box.max.x.toFixed(2)}] y[${covering?.box.min.y.toFixed(2)},${covering?.box.max.y.toFixed(2)}] z[${covering?.box.min.z.toFixed(2)},${covering?.box.max.z.toFixed(2)}]`);
    }
  });
}

test('a gilded rune takes the gold of the Carrapeta finish, not lime', () => {
  for (const def of WEAPONS) {
    const { runes } = runesOf('carrapeta', def.id);
    for (const { mesh } of runes) {
      assert.notEqual((mesh.material as MeshStandardMaterial).color.getHexString(), LIME_HEX, def.tag);
    }
  }
});
