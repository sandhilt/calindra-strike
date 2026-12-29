import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, PLAYER_RADIUS, STAND_HEIGHT, getMaps, type Vec3 } from '@calindra-strike/shared';
import { NavGrid, type NavNode } from '../src/nav.ts';

const map = getMaps().find(m => m.id === 'servidores')!;
const world = new CollisionWorld(map);
const nav = new NavGrid(world, map);

function target({ x, y, z }: Vec3): NavNode {
  const node = nav.standTarget(x, y, z)?.node;
  assert.ok(node, `no standing target at ${x},${y},${z}`);
  assert.equal(node.y, y);
  return node;
}

test('both bases connect in both directions to every objective, supply, grille and terminal approach', () => {
  const bases = map.flagBases.map(p => target({ ...p, y: 0 }));
  const goals = [
    ...map.deliveries, ...map.defuseSites!.flat(), ...map.supplies, ...map.ductMouths!,
    ...map.airdropPoints.map(p => ({ ...p, y: 0 })),
  ].map(target);
  // The desk occupies the origin. Route to its nearest floor node, in front of the screen.
  const { x, y, z } = map.terminal!;
  const consoleNode = nav.nearest(x, y, z);
  assert.ok(consoleNode && consoleNode.y === y && Math.hypot(consoleNode.x - x, consoleNode.z - z) <= 80);
  for (const base of bases) {
    for (const goal of [...bases, ...goals, consoleNode]) {
      assert.ok(nav.findPath(base, goal), `cannot reach ${goal.x},${goal.y},${goal.z}`);
      assert.ok(nav.findPath(goal, base), `cannot return from ${goal.x},${goal.y},${goal.z}`);
    }
  }
});

test('every mouth reaches every other mouth by walking entirely under solid duct roofs', () => {
  const roofs = map.boxes.filter(b => b.duct && b.solid && b.mat === 'metal' && !b.shootThrough);
  const inside = new Set(nav.nodes.filter(n => roofs.some(b =>
    b.min.y === n.y + 96 && n.x > b.min.x && n.x < b.max.x && n.z > b.min.z && n.z < b.max.z)).map(n => n.id));
  const mouths = map.ductMouths!.map(({ x, y, z, yaw }) =>
    target({ x: x + 24 * Math.sin(yaw), y, z: z + 24 * Math.cos(yaw) }));
  assert.ok(mouths.length >= 8);
  for (const start of mouths) {
    assert.ok(inside.has(start.id));
    const seen = new Set([start.id]);
    for (const id of seen) {
      for (const edge of nav.nodes[id].edges) {
        if (!edge.jump && inside.has(edge.to)) seen.add(edge.to);
      }
    }
    assert.deepEqual(seen, inside, `isolated tunnel from ${start.x},${start.z}`);
  }
});

test('no look-only wall, rack or shelf that a player can walk to has a standing spot inside it', () => {
  const start = target({ x: -864, y: 0, z: -672 });
  const walkable = nav.reachableFrom(start);
  const reachableAt = (x: number, y: number, z: number) =>
    walkable.some(n => Math.abs(n.y - y) < 1 && Math.hypot(n.x - x, n.z - z) <= 24);
  for (const b of map.boxes) {
    if (b.solid || !b.visible || b.mat === 'tile' || b.max.y - b.min.y < 8) continue;
    for (let x = b.min.x + 0.5; x < b.max.x; x += 8) {
      for (let z = b.min.z + 0.5; z < b.max.z; z += 8) {
        const floor = world.groundBelow(x, b.max.y + 200, z, PLAYER_RADIUS);
        if (floor < 0 || floor > 200 || b.max.y <= floor || b.min.y >= floor + STAND_HEIGHT) continue;
        if (world.hullOverlaps(x, floor + 0.1, z, STAND_HEIGHT)) continue;
        assert.ok(!reachableAt(x, floor, z), `a player can stand inside the look-only ${b.mat} box at ${x},${floor},${z}`);
      }
    }
  }
});

test('no floor a standing player can reach lies outside the seal', () => {
  const standable: string[] = [];
  for (let x = -1600; x <= 1600; x += 32) {
    for (let z = -1400; z <= 1400; z += 32) {
      if (Math.abs(x) < 1152 + 32 && Math.abs(z) < 960 + 32) continue;
      const ground = world.groundBelow(x, map.dropHeight, z, PLAYER_RADIUS);
      if (ground > -50 && !world.hullOverlaps(x, ground, z, STAND_HEIGHT)) standable.push(`${x},${z}`);
    }
  }
  assert.deepEqual(standable.slice(0, 6), [], `${standable.length} standing spots outside the seal`);
});
