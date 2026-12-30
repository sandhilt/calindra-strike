import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE, getMaps } from '@calindra-strike/shared';
import * as THREE from 'three';
import { BASE_HALF_X, BASE_HALF_Z, DESERT_HALF_X, DESERT_HALF_Z, GATE } from '../../shared/src/maps/base/geometry.ts';
import { coplanarFaces } from '../src/debug/coplanar-faces.ts';
import {
  CLOSED_ROOM_RECTS,
  DUNE_BASE_Y,
  FENCE_HALF_X,
  FENCE_HALF_Z,
  GATE_CHECKPOINTS,
  MOUNTAIN_RING_RADIUS,
  ROAD_HALF_WIDTH,
  ROAD_TOP_Y,
  WATCHTOWERS,
  buildDesertScatter,
  clampSearchlightDisc,
  distanceOutsideFence,
  distanceToGateRoad,
  distanceToPatrolTrack,
  duneHeight,
  patrolJeepPose,
  searchlightPoseAt,
  distanceToCoolingTower,
} from '../src/game/render/base-desert-layout.ts';
import { BaseDesertView } from '../src/game/render/base-desert.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';
import { markTexture } from '../src/game/render/uniforms.ts';

const baseMap = getMaps().find((candidate) => candidate.id === 'base')!;

function namesMatching(root: THREE.Object3D, prefix: string): string[] {
  const names: string[] = [];
  root.traverse((obj) => {
    if (obj.name.startsWith(prefix)) names.push(obj.name);
  });
  return names;
}

test('desert scatter sits strictly beyond the fence, inside the mountains, clear of roads and patrol track, and seated on dunes', () => {
  const scatter = buildDesertScatter();
  assert.ok(scatter.rocks.length > 0 && scatter.cactusTrunks.length > 0 && scatter.bushes.length > 0);
  assert.ok(scatter.cactusArms.length >= scatter.cactusTrunks.length * 2);

  for (const item of [...scatter.rocks, ...scatter.cactusTrunks, ...scatter.bushes]) {
    assert.ok(distanceOutsideFence(item.x, item.z) >= 65, `prop inside fence at (${item.x}, ${item.z})`);
    assert.ok(Math.hypot(item.x, item.z) < MOUNTAIN_RING_RADIUS, `prop past mountains at (${item.x}, ${item.z})`);
    assert.ok(distanceToGateRoad(item.x, item.z) >= ROAD_HALF_WIDTH + 120, `prop near gate road at (${item.x}, ${item.z})`);
    assert.ok(distanceToPatrolTrack(item.x, item.z) >= 115, `prop on patrol track at (${item.x}, ${item.z})`);
    assert.ok(item.y >= duneHeight(item.x, item.z) - 2.1, `prop floats/sinks at (${item.x}, ${item.z})`);
  }

  // Fence edge and road corridors stay flat so nothing floats or pokes through asphalt.
  assert.equal(duneHeight(FENCE_HALF_X, 0), DUNE_BASE_Y);
  assert.equal(duneHeight(0, FENCE_HALF_Z), DUNE_BASE_Y);
  assert.equal(duneHeight(3500, GATE.z), DUNE_BASE_Y);
  assert.equal(duneHeight(-3500, -GATE.z), DUNE_BASE_Y);
});

test('gate checkpoints sit against the outer wall face, stay clear of gate paths and every mine, and roads rise 1-2 units above sand', () => {
  assert.ok(ROAD_TOP_Y >= 1 && ROAD_TOP_Y <= 2);
  const outerWallX = BASE_HALF_X + 44.8;
  const gateMinZ = GATE.z - GATE.width / 2;
  const gateMaxZ = GATE.z + GATE.width / 2;

  for (const cp of GATE_CHECKPOINTS) {
    // Guard post is flush against outer wall face and clear of the gate opening.
    const distToWall = cp.side === 1 ? cp.guardPost.minX - outerWallX : -outerWallX - cp.guardPost.maxX;
    assert.ok(distToWall >= 1 && distToWall <= 4, `guard post flush to outer wall (dist=${distToWall})`);

    const absZ0 = Math.min(Math.abs(cp.guardPost.minZ), Math.abs(cp.guardPost.maxZ));
    const absZ1 = Math.max(Math.abs(cp.guardPost.minZ), Math.abs(cp.guardPost.maxZ));
    assert.ok(absZ1 < gateMinZ || absZ0 > gateMaxZ, 'guard post clears gate opening');

    const pedZ0 = Math.min(Math.abs(cp.barrierPedestal.minZ), Math.abs(cp.barrierPedestal.maxZ));
    const pedZ1 = Math.max(Math.abs(cp.barrierPedestal.minZ), Math.abs(cp.barrierPedestal.maxZ));
    assert.ok(pedZ1 < gateMinZ || pedZ0 > gateMaxZ, 'boom pedestal clears gate opening');

    for (const fl of cp.floodlights) {
      const poleZ = Math.abs(fl.z);
      assert.ok(poleZ + 5 < gateMinZ || poleZ - 5 > gateMaxZ, 'floodlight pole clears gate opening');
    }

    // No checkpoint body or road overlaps any land mine.
    for (const mine of baseMap.hazards!.mines) {
      const inRect = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, pad: number) =>
        mine.x >= r.minX - pad && mine.x <= r.maxX + pad && mine.z >= r.minZ - pad && mine.z <= r.maxZ + pad;
      assert.ok(!inRect(cp.guardPost, 20), `guard post on mine (${mine.x}, ${mine.z})`);
      assert.ok(!inRect(cp.barrierPedestal, 20), `boom pedestal on mine (${mine.x}, ${mine.z})`);
      assert.ok(!inRect(cp.road, 20), `road on mine (${mine.x}, ${mine.z})`);
      for (const fl of cp.floodlights) {
        assert.ok(Math.hypot(mine.x - fl.x, mine.z - fl.z) > 30, `floodlight on mine (${mine.x}, ${mine.z})`);
      }
    }
  }
});

test('patrol jeep moves deterministically outside the desert fence and inside the mountains, climbing onto the east road', () => {
  const first = patrolJeepPose(0);
  assert.deepEqual(patrolJeepPose(0), first);
  const later = patrolJeepPose(12);
  assert.ok(Math.hypot(later.x - first.x, later.z - first.z) > 200);

  let sawRoadHeight = false;
  let sawSandHeight = false;
  for (let sec = 0; sec <= 90; sec += 0.5) {
    const p = patrolJeepPose(sec);
    assert.ok(distanceOutsideFence(p.x, p.z) >= 100, `jeep too close to fence at t=${sec}`);
    assert.ok(Math.hypot(p.x, p.z) < MOUNTAIN_RING_RADIUS - 80, `jeep near mountains at t=${sec}`);
    if (Math.abs(p.y - ROAD_TOP_Y) < 0.05) sawRoadHeight = true;
    if (Math.abs(p.y - DUNE_BASE_Y) < 0.05) sawSandHeight = true;
    for (const mine of baseMap.hazards!.mines) {
      assert.ok(Math.hypot(p.x - mine.x, p.z - mine.z) > 100, `jeep near mine at t=${sec}`);
    }
  }
  assert.ok(sawRoadHeight && sawSandHeight, 'jeep crosses both road asphalt and desert sand');
});

test('watchtowers stand on the wall corners and searchlight discs never enter any above-ground closed room', () => {
  assert.equal(WATCHTOWERS.length, 4);
  for (const t of WATCHTOWERS) {
    assert.ok(Math.abs(t.cx) > BASE_HALF_X && Math.abs(t.cz) > BASE_HALF_Z, 'tower centred outside inner wall face');
  }

  // Every roofed above-ground box in Base Militar must be covered by CLOSED_ROOM_RECTS so clamping cannot drift.
  const roofBoxes = baseMap.boxes.filter((b) => b.visible && b.min.y >= 100 && b.max.y <= 210 && b.max.x - b.min.x >= 100 && b.max.z - b.min.z >= 100);
  assert.ok(roofBoxes.length >= 9);
  for (const b of roofBoxes) {
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;
    assert.ok(
      CLOSED_ROOM_RECTS.some((r) => cx >= r.minX && cx <= r.maxX && cz >= r.minZ && cz <= r.maxZ),
      `roofed box centred at (${cx}, ${cz}) missing from CLOSED_ROOM_RECTS`,
    );
  }

  // Sweep every tower over a long period and confirm every disc stays clear of every closed room and inside bounds.
  for (const t of WATCHTOWERS) {
    for (let sec = 0; sec <= 60; sec += 0.5) {
      const pose = searchlightPoseAt(t, sec);
      assert.ok(Math.abs(pose.targetX) <= DESERT_HALF_X && Math.abs(pose.targetZ) <= DESERT_HALF_Z);
      if (!pose.visible) continue;
      for (const r of CLOSED_ROOM_RECTS) {
        const dx = Math.max(r.minX - pose.targetX, 0, pose.targetX - r.maxX);
        const dz = Math.max(r.minZ - pose.targetZ, 0, pose.targetZ - r.maxZ);
        assert.ok(Math.hypot(dx, dz) >= pose.majorRadius - 0.01, `disc touches room at t=${sec}`);
      }
    }
    // Even if forced straight into the bunker, clamping pushes the disc cleanly outside.
    const forced = clampSearchlightDisc(t, 0, 0);
    for (const r of CLOSED_ROOM_RECTS) {
      assert.ok(!(forced.targetX > r.minX && forced.targetX < r.maxX && forced.targetZ > r.minZ && forced.targetZ < r.maxZ));
    }
  }
});

test('searchlightBeams is gated at the source (high & low only, never built on performance)', (t) => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].searchlightBeams), ['high', 'low']);

  const perf = new BaseDesertView(QUALITY.performance);
  const low = new BaseDesertView(QUALITY.low);
  const high = new BaseDesertView(QUALITY.high);
  t.after(() => {
    perf.dispose();
    low.dispose();
    high.dispose();
  });

  assert.equal(namesMatching(perf.group, 'desert-searchlight-cone-').length, 0);
  assert.equal(namesMatching(perf.group, 'desert-searchlight-disc-').length, 0);
  assert.equal(namesMatching(perf.group, 'desert-patrol-beam-').length, 0);

  assert.equal(namesMatching(low.group, 'desert-searchlight-cone-').length, 4);
  assert.equal(namesMatching(high.group, 'desert-searchlight-cone-').length, 4);
  assert.equal(namesMatching(high.group, 'desert-searchlight-disc-').length, 4);
  assert.equal(namesMatching(high.group, 'desert-patrol-beam-').length, 2);

  // Switching high -> performance drops beams immediately; blackout hides them while powered restores them.
  assert.equal(high.group.getObjectByName('desert-searchlight-cone-0')!.visible, false, 'no beam shows by day');
  high.setDarkness(1);
  high.setPowered(false);
  assert.equal(high.group.getObjectByName('desert-searchlight-cone-0')!.visible, false);
  high.setPowered(true);
  assert.equal(high.group.getObjectByName('desert-searchlight-cone-0')!.visible, true);

  high.setQuality(QUALITY.performance);
  assert.equal(namesMatching(high.group, 'desert-searchlight-cone-').length, 0);
  high.setQuality(QUALITY.low);
  assert.equal(namesMatching(high.group, 'desert-searchlight-cone-').length, 4);
});

test('BaseDesertView adds zero lights, moves deterministically, avoids coplanar faces, and disposes owned resources once', (t) => {
  const view = new BaseDesertView(QUALITY.high);
  view.update(TICK_RATE * 5, true);

  let lights = 0;
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Light) lights++;
  });
  assert.equal(lights, 0, 'desert view adds no SpotLight or other lights');

  // Check coplanar faces across the static desert structures (dunes, roads, checkpoints, watchtowers).
  const staticCheck = new THREE.Group();
  for (const name of ['desert-dunes', 'desert-gate-roads', 'desert-checkpoints-body', 'desert-checkpoints-glass', 'desert-floodlight-lenses', 'desert-gate-signs', 'desert-watchtowers']) {
    const obj = view.group.getObjectByName(name);
    if (obj) staticCheck.add(obj.clone());
  }
  const hits = coplanarFaces(staticCheck)
    .filter((hit) => !hit.pulled)
    .map((hit) => `${hit.a.name} vs ${hit.b.name} at (${hit.at.map((n) => n.toFixed(2)).join(', ')})`);
  assert.deepEqual(hits, [], 'no coplanar visible faces on desert checkpoints, roads, dunes or watchtowers');

  const sharedMark = typeof document === 'undefined' ? null : markTexture();
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  view.group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    geos.add(obj.geometry);
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) {
      mats.add(mat);
      for (const value of Object.values(mat)) {
        if (value instanceof THREE.Texture) texs.add(value);
      }
    }
  });
  const counts = new Map<{ dispose(): void }, number>();
  for (const r of [...geos, ...mats, ...texs]) {
    counts.set(r, 0);
    r.addEventListener('dispose', () => counts.set(r, (counts.get(r) ?? 0) + 1));
  }
  view.dispose();
  assert.equal(view.group.parent, null);
  for (const g of geos) assert.equal(counts.get(g), 1);
  for (const m of mats) assert.equal(counts.get(m), 1);
  for (const tx of texs) assert.equal(counts.get(tx), tx === sharedMark ? 0 : 1);
  view.dispose();
  for (const g of geos) assert.equal(counts.get(g), 1);
  t.diagnostic('verified without DOM');
});

test('the patrol, the scatter and the gate roads keep clear of the cooling towers', () => {
  for (let seconds = 0; seconds < 90; seconds += 0.5) {
    const jeep = patrolJeepPose(seconds);
    assert.ok(distanceToCoolingTower(jeep.x, jeep.z) > 80, `the jeep at ${seconds} s`);
  }
  const { rocks, cactusTrunks, bushes } = buildDesertScatter();
  assert.ok([...rocks, ...cactusTrunks, ...bushes].every(({ x, z }) => distanceToCoolingTower(x, z) > 0));
  for (const { road } of GATE_CHECKPOINTS) for (const x of [road.minX, road.maxX]) for (const z of [road.minZ, road.maxZ]) {
    assert.ok(distanceToCoolingTower(x, z) > 0);
  }
});
