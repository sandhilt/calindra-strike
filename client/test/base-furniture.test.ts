import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { getMaps } from '@calindra-strike/shared';
import { BASE_FURNITURE, FUSE_MOUNTS } from '../../shared/src/maps/base/furniture.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { BaseFurnitureView, furnitureModel } from '../src/game/render/base-furniture.ts';
import { HazardsView } from '../src/game/render/base-hazards.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

const map = getMaps().find((candidate) => candidate.id === 'base')!;

test('preview counts, mirrored bunker desks, racks and fuse mounts', () => {
  const counts: Record<string, number> = {};
  for (const p of BASE_FURNITURE) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
  assert.deepEqual(counts, {
    consoleDesk: 3, serverRack: 6, labBench: 6, hospitalBed: 4, curtain: 4, medicineCabinet: 1,
    morgueTable: 4, morgueDrawers: 1, shelf: 8, pump: 6, rad: 38, toxic: 30, fuseBox: 24,
  });
  assert.deepEqual(BASE_FURNITURE.filter((p) => p.kind === 'consoleDesk').map(({ x, z, yaw }) => [Math.round(x), z, yaw]),
    [[0, 0, 0], [67, -266, Math.PI], [-67, 266, 0]]);
  assert.deepEqual(BASE_FURNITURE.filter((p) => p.kind === 'serverRack').map(({ x, z }) => [Math.round(x), Math.round(z)]),
    [[-365, 302], [-304, 302], [-242, 302], [365, -302], [304, -302], [242, -302]]);
  assert.equal(FUSE_MOUNTS.length, map.hazards!.breakers.length);
  for (const { at, breaker } of map.hazards!.cables) {
    const mount = FUSE_MOUNTS[breaker];
    assert.equal(mount.y, at.y + 56);
    const use = map.hazards!.breakers[breaker].at;
    assert.ok(Math.hypot(mount.x - use.x, mount.z - use.z) <= 21);
  }
});

test('furniture stands inside its room with clear walls, floor contact and no painted proxy', () => {
  const checked = new Set<string>();
  for (const detail of [false, true]) for (const p of BASE_FURNITURE) {
    const root = new THREE.Group();
    const parts = furnitureModel(p, detail);
    const material = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const part of parts) root.add(new THREE.Mesh(part, material));
    const bounds = new THREE.Box3().setFromObject(root);
    const { min, max } = bounds;
    const label = JSON.stringify(p);
    const origin = new THREE.Vector3(p.x, p.y, p.z);
    assert.ok(bounds.distanceToPoint(origin) < 2, label);
    if (p.kind !== 'fuseBox') {
      assert.ok(Math.abs(min.y - p.y) < 0.001, label);
      assert.ok(map.boxes.some((b) => b.solid && b.max.y === p.y &&
        b.min.x <= p.x && b.max.x >= p.x && b.min.z <= p.z && b.max.z >= p.z), label);
    }
    assert.ok(!map.boxes.some((b) => b.visible && min.x < b.max.x - 0.01 && max.x > b.min.x + 0.01
      && min.z < b.max.z - 0.01 && max.z > b.min.z + 0.01 && min.y < b.max.y - 0.01 && max.y > b.min.y + 0.01), label);
    const key = p.kind + detail + p.seed;
    if (!checked.has(key)) assert.deepEqual(coplanarFaces(root), [], label);
    checked.add(key);
    material.dispose();
    for (const g of parts) g.dispose();
  }
});

test('only high and low build fine hardware, and the merged view releases replaced and final resources', (t) => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].furnitureDetail), ['high', 'low']);
  const view = new BaseFurnitureView(false);
  let disposed = 0;
  let triangles = 0;
  for (const detail of [false, true]) {
    view.setQuality(detail);
    assert.equal(disposed, detail ? 2 : 0);
    const meshes = view.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[];
    assert.equal(meshes.length, 2);
    const count = meshes.reduce((sum, m) => sum + m.geometry.getAttribute('position').count / 3, 0);
    t.diagnostic(`detail=${detail} draws=${meshes.length} triangles=${count}`);
    assert.ok(count > triangles);
    if (!detail) assert.ok(count <= 60000);
    triangles = count;
    for (const m of meshes) {
      m.geometry.addEventListener('dispose', () => disposed++);
      if (detail) m.material.addEventListener('dispose', () => disposed++);
    }
    view.update(false, 0.05);
    assert.ok(meshes[1].material.color.r < 0.05);
    view.update(true, 0.75);
    assert.equal(meshes[1].material.color.r, 0.75);
  }
  view.dispose();
  assert.equal(disposed, 6);
  assert.equal(view.group.children.length, 0);
});

test('the hazard view hangs one moving door on each fuse cabinet, clear of the walls', (t) => {
  const view = new HazardsView(map.hazards!, QUALITY.performance);
  t.after(() => view.dispose());
  const doors = view.group.getObjectByName('hazards-breaker-doors');
  assert.ok(doors instanceof THREE.InstancedMesh);
  assert.equal(doors.count, FUSE_MOUNTS.length);
  const matrix = new THREE.Matrix4();
  for (const [i, p] of FUSE_MOUNTS.entries()) {
    doors.getMatrixAt(i, matrix);
    const hinge = new THREE.Vector3().setFromMatrixPosition(matrix);
    const expected = new THREE.Vector3(-19, 0, 12.5).applyAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
    expected.add(new THREE.Vector3(p.x, p.y, p.z));
    assert.ok(expected.distanceTo(hinge) < 0.001);
    const bounds = new THREE.Box3().setFromBufferAttribute(doors.geometry.getAttribute('position')).applyMatrix4(matrix);
    for (const box of map.boxes) {
      if (!box.visible) continue;
      assert.ok(!bounds.intersectsBox(new THREE.Box3(new THREE.Vector3().copy(box.min), new THREE.Vector3().copy(box.max))), String(i));
    }
  }
  t.diagnostic(`moving doors draws=1 triangles=${doors.geometry.getAttribute('position').count / 3 * doors.count}`);
});
