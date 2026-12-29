import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, type Mat, type MapDef } from '@calindra-strike/shared';
import * as THREE from 'three';
import { TOURS, type TourPoint } from '../src/benchmark/tours.ts';
import { ambientEmitters } from '../src/game/nearby-loops.ts';
import { buildProps } from '../src/game/render/props.ts';
import { PLAQUE_TEXT } from '../src/game/render/plaque-text.ts';
import { QUALITY } from '../src/game/render/quality.ts';

/** Open ground between the benchmark walk and a plaque (units). */
const TOUR_CLEARANCE_UNITS = 40;

const mapNamed = (id: string): MapDef => getMaps().find((m) => m.id === id) as MapDef;

function distanceToSegment(px: number, pz: number, a: TourPoint, b: TourPoint): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

test('a frozen fountain is silent: no water loop plays by it, while the running one still does', () => {
  const water = (map: MapDef) => ambientEmitters(map.props).filter((e) => e.kind === 'noise' && e.voice === 'water');
  assert.equal(water(mapNamed('shopping')).length, 1);
  assert.deepEqual(water(mapNamed('shopping-natal')), []);
});

test('each plaque stays off the benchmark walk by a clear margin', () => {
  const tour = TOURS['shopping-natal'];
  const plaques = mapNamed('shopping-natal').props.filter((p) => p.kind === 'plaque');
  assert.equal(plaques.length, 4);
  assert.equal(plaques.filter((p) => p.text === 'ice-rink').length, 2);
  assert.equal(PLAQUE_TEXT['ice-rink'].title, 'PISTA DE GELO');
  for (const p of plaques) {
    tour.forEach((a, i) => {
      const b = tour[(i + 1) % tour.length];
      assert.ok(distanceToSegment(p.x, p.z, a, b) > TOUR_CLEARANCE_UNITS, `walk leg ${i} passes the plaque at (${p.x}, ${p.z})`);
    });
  }
});

test('the plaque reads CHAFARIZ CONGELADO with the cold line under it', () => {
  const text = PLAQUE_TEXT['frozen-fountain'];
  assert.equal(text.title, 'CHAFARIZ CONGELADO');
  assert.deepEqual(text.lines, ['O frio chegou ao Rio!', 'A água volta na primavera.']);
});

/** Counts the instanced meshes under a prop view, where the moving drops are. */
function instancedMeshes(group: THREE.Object3D): number {
  let count = 0;
  group.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) count += 1;
  });
  return count;
}

test('a frozen fountain builds no moving jets and never scrolls the water texture', () => {
  const water = new THREE.MeshStandardMaterial({ map: new THREE.Texture() });
  const ice = new THREE.MeshStandardMaterial();
  const materialOf = (mat: Mat) => (mat === 'water' ? water : mat === 'ice' ? ice : undefined);
  const fountainsOnly = (id: string) => mapNamed(id).props.filter((p) => p.kind === 'fountain');
  const frozen = buildProps(fountainsOnly('shopping-natal'), materialOf, QUALITY.high);
  frozen.update(1, 0);
  assert.equal(instancedMeshes(frozen.group), 0, 'no animated drops');
  let iced = 0;
  frozen.group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.geometry.getAttribute('position')?.count) iced += 1;
  });
  assert.ok(iced > 0, 'the iced jets and frozen drops are drawn as still scenery');
  assert.deepEqual([water.map?.offset.x, water.map?.offset.y], [0, 0]);
  const running = buildProps(fountainsOnly('shopping'), materialOf, QUALITY.high);
  running.update(1, 0);
  assert.equal(instancedMeshes(running.group), 1, 'the base fountain still animates');
  assert.notDeepEqual([water.map?.offset.x, water.map?.offset.y], [0, 0]);
});
