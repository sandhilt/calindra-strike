import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import * as THREE from 'three';
import { DESERT_HALF_X, DESERT_HALF_Z } from '../../shared/src/maps/base/geometry.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import { BaseDesertView } from '../src/game/render/base-desert.ts';
import { BaseDressingView } from '../src/game/render/base-dressing.ts';
import {
  BASE_HORIZON_INNER_RADIUS,
  BASE_HORIZON_MAX_DRAW_CALLS,
  BASE_HORIZON_MAX_TRIANGLES,
  buildBaseHorizon,
} from '../src/game/render/base-horizon.ts';
import { dimHorizon, horizon } from '../src/game/render/horizon.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { WORLD_FAR_UNITS } from '../src/game/render/world-camera.ts';

const maps = getMaps();
const baseMap = maps.find((candidate) => candidate.id === 'base')!;

function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) mat.dispose();
  });
}

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) meshes.push(obj);
  });
  return meshes;
}

function triangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) return index.count / 3;
  return geometry.getAttribute('position').count / 3;
}

test('Base Militar horizon stays outside radius 4300, within the camera far plane, and within draw-call and triangle budgets', (t) => {
  const root = horizon(baseMap);
  t.after(() => disposeObject(root));

  let lights = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'horizon adds no lights');

  const meshes = collectMeshes(root);
  assert.ok(meshes.length > 0 && meshes.length <= BASE_HORIZON_MAX_DRAW_CALLS, `draw calls=${meshes.length}`);

  const seenMaterials = new Set<THREE.Material>();
  let totalTriangles = 0;
  const maxCornerRadius = Math.hypot(DESERT_HALF_X, DESERT_HALF_Z);
  let nearMaxY = -Infinity;
  let farMaxY = -Infinity;

  for (const mesh of meshes) {
    assert.equal(mesh.castShadow, false);
    const mat = mesh.material;
    assert.ok(mat instanceof THREE.MeshBasicMaterial, `${mesh.name} uses MeshBasicMaterial`);
    assert.equal(mat.vertexColors, true, `${mesh.name} uses vertex colors`);
    assert.equal(mat.fog, true, `${mesh.name} takes scene fog`);
    assert.equal(mat.color.getHex(), 0xffffff, `${mesh.name} keeps white base color for look.scenery`);
    assert.ok(!seenMaterials.has(mat), 'each mesh owns its own material for world.dispose()');
    seenMaterials.add(mat);

    const pos = mesh.geometry.getAttribute('position');
    const col = mesh.geometry.getAttribute('color');
    assert.ok(col && col.count === pos.count, `${mesh.name} has per-vertex color`);

    const tris = triangleCount(mesh.geometry);
    totalTriangles += tris;

    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      assert.ok(r >= BASE_HORIZON_INNER_RADIUS, `${mesh.name} vertex ${i} inside radius 4300 (r=${r.toFixed(1)})`);
      assert.ok(Math.hypot(maxCornerRadius + r, y - 64) < WORLD_FAR_UNITS, `${mesh.name} vertex ${i} beyond camera far plane`);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);

      const cr = col.getX(i);
      const cg = col.getY(i);
      const cb = col.getZ(i);
      assert.ok(Number.isFinite(cr) && cr >= 0 && cr <= 1);
      assert.ok(Number.isFinite(cg) && cg >= 0 && cg <= 1);
      assert.ok(Number.isFinite(cb) && cb >= 0 && cb <= 1);
    }

    // Check triangle edge midpoints too so chords of curved rings never cut inside radius 4300.
    for (let i = 0; i < pos.count; i += 3) {
      for (const [a, b] of [[i, i + 1], [i + 1, i + 2], [i + 2, i]] as const) {
        const mx = (pos.getX(a) + pos.getX(b)) * 0.5;
        const mz = (pos.getZ(a) + pos.getZ(b)) * 0.5;
        assert.ok(Math.hypot(mx, mz) >= BASE_HORIZON_INNER_RADIUS, `${mesh.name} edge midpoint inside radius 4300`);
      }
    }

    assert.equal(minY, -60, `${mesh.name} feet sit at y = -60`);
    if (mesh.name === 'base-horizon-near') nearMaxY = maxY;
    if (mesh.name === 'base-horizon-far') farMaxY = maxY;
  }

  assert.ok(totalTriangles > 0 && totalTriangles <= BASE_HORIZON_MAX_TRIANGLES, `triangles=${totalTriangles}`);
  assert.ok(nearMaxY >= 250 && nearMaxY <= 720, `near peak height=${nearMaxY.toFixed(1)}`);
  assert.ok(farMaxY >= 900 && farMaxY <= 1350, `far peak height=${farMaxY.toFixed(1)}`);
});

test('Base Militar horizon leaves open sky gaps and covers the ground beyond the sand edge', (t) => {
  const root = buildBaseHorizon();
  t.after(() => disposeObject(root));
  root.updateMatrixWorld(true);

  const origin = new THREE.Vector3(0, 16, 0);
  const dir = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const open: boolean[] = [];

  for (let deg = 0; deg < 360; deg++) {
    const rad = (deg * Math.PI) / 180;
    dir.set(Math.cos(rad), 0, Math.sin(rad));
    raycaster.set(origin, dir);
    open.push(raycaster.intersectObject(root, true).length === 0);
  }

  const openDegrees = open.filter(Boolean).length;
  const blockedDegrees = 360 - openDegrees;
  let gapCount = 0;
  for (let i = 0; i < 360; i++) {
    if (open[i] && !open[(i + 359) % 360]) gapCount++;
  }

  assert.ok(openDegrees >= 60, `expected wide sky gaps, got ${openDegrees} open degrees`);
  assert.ok(blockedDegrees >= 180, `expected substantial desert formations, got ${blockedDegrees} blocked degrees`);
  assert.ok(gapCount >= 6, `expected multiple distinct sky gaps around the compass, got ${gapCount}`);

  // Ground skirt extends seamlessly past `dressing-sand` (half-size 4400) even through open sky corridors.
  const down = new THREE.Vector3(0, -1, 0);
  for (const [x, z] of [
    [4450, 0],
    [-4450, 0],
    [0, 4450],
    [0, -4450],
    [5500, 1200],
    [-5500, -1200],
    [6500, 0],
  ] as const) {
    raycaster.set(new THREE.Vector3(x, 500, z), down);
    const hits = raycaster.intersectObject(root, true);
    assert.ok(hits.length > 0, `no ground or rock under (${x}, ${z})`);
  }
});

test('Base Militar horizon has clean outward/upward winding and zero coplanar faces with the desert sand and dunes', (t) => {
  const root = buildBaseHorizon();
  const dressing = new BaseDressingView();
  const desert = new BaseDesertView(QUALITY.performance);
  t.after(() => {
    disposeObject(root);
    dressing.dispose();
    desert.dispose();
  });

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  let minLuma = Infinity;
  let maxLuma = -Infinity;

  for (const mesh of collectMeshes(root)) {
    const pos = mesh.geometry.getAttribute('position');
    const col = mesh.geometry.getAttribute('color');
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      n.crossVectors(e1, e2);
      const len = n.length();
      assert.ok(len > 1e-4, `${mesh.name} has degenerate triangle at vertex ${i}`);
      n.divideScalar(len);
      if (a.y === -4 && b.y === -4 && c.y === -4) {
        assert.ok(n.y > 0.99, `sand skirt triangle faces downward (ny=${n.y})`);
      } else {
        assert.ok(n.y > -0.25, `${mesh.name} has inverted face (ny=${n.y})`);
      }
      const luma = col.getX(i) * 0.3 + col.getY(i) * 0.59 + col.getZ(i) * 0.11;
      minLuma = Math.min(minLuma, luma);
      maxLuma = Math.max(maxLuma, luma);
    }
  }
  assert.ok(maxLuma - minLuma > 0.15, 'baked sunlit/shaded strata produce visible tonal contrast');

  const combined = new THREE.Group();
  combined.add(root);
  const sand = dressing.group.getObjectByName('dressing-sand');
  const dunes = desert.group.getObjectByName('desert-dunes');
  if (sand) combined.add(sand.clone());
  if (dunes) combined.add(dunes.clone());

  const hits = coplanarFaces(combined)
    .filter((hit) => !hit.pulled)
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((v) => v.toFixed(1)).join(', ')})`);
  assert.deepEqual(hits, [], 'no coplanar faces inside horizon or against sand/dunes');
});

test('two builds of the Base Militar horizon match by plain position and colour values', (t) => {
  const first = buildBaseHorizon();
  const second = buildBaseHorizon();
  t.after(() => {
    disposeObject(first);
    disposeObject(second);
  });

  const readTriples = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number[] => {
    const out: number[] = [];
    for (let i = 0; i < attr.count; i++) out.push(attr.getX(i), attr.getY(i), attr.getZ(i));
    return out;
  };
  const snapshot = (root: THREE.Object3D) =>
    collectMeshes(root).map((mesh) => ({
      name: mesh.name,
      positions: readTriples(mesh.geometry.getAttribute('position')),
      colors: readTriples(mesh.geometry.getAttribute('color')),
    }));

  assert.deepEqual(snapshot(first), snapshot(second));
});

test('other maps keep their existing horizon unchanged', (t) => {
  const created: THREE.Object3D[] = [];
  t.after(() => {
    for (const obj of created) disposeObject(obj);
  });

  for (const map of maps) {
    if (map.id === 'base') continue;
    const h = horizon(map);
    created.push(h);
    const meshes = collectMeshes(h);

    if (map.id === 'escritorio') {
      assert.equal(meshes.length, 1, 'office keeps its single instanced skyline');
      assert.ok(meshes[0] instanceof THREE.InstancedMesh);
      assert.equal(meshes[0].count, 140);
      assert.ok(meshes[0].material instanceof THREE.MeshStandardMaterial);
      continue;
    }

    assert.equal(meshes.length, 2, `${map.id} keeps two flat mountain rings`);
    const rings = meshes.map((mesh) => {
      const mat = mesh.material;
      assert.ok(mat instanceof THREE.MeshBasicMaterial);
      assert.equal(mat.vertexColors, false);
      assert.equal(mat.side, THREE.DoubleSide);
      const pos = mesh.geometry.getAttribute('position');
      const r0 = Math.hypot(pos.getX(0), pos.getZ(0));
      return { color: mat.color.getHexString(), radius: Math.round(r0) };
    });
    assert.deepEqual(rings, [
      { color: '5a4560', radius: 5600 },
      { color: '3a2f3d', radius: 4300 },
    ], `${map.id} ring radii and colours stay intact`);
  }
});

test('at night the painted rock goes darker than a flat silhouette and turns blue, and by day both keep their colour', () => {
  const white = new THREE.Color(1, 1, 1);
  const painted = new THREE.MeshBasicMaterial({ vertexColors: true });
  const flat = new THREE.MeshBasicMaterial();
  for (const mat of [painted, flat]) dimHorizon(mat, white, 1);
  assert.deepEqual(painted.color.toArray(), [1, 1, 1]);
  assert.deepEqual(flat.color.toArray(), [1, 1, 1]);
  for (const mat of [painted, flat]) dimHorizon(mat, white, 0.3);
  assert.deepEqual(flat.color.toArray(), [0.3, 0.3, 0.3]);
  assert.ok(painted.color.b < 0.15 && painted.color.b > painted.color.r);
});
