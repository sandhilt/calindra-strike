import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BTN, CollisionWorld, NO_JAMS, PLAYER_RADIUS, STANCE, STAND_EYE, STAND_HEIGHT, WEAPON,
  applyCmd, coplanarOverlaps, createPlayerState, getMaps, inAntidoteReach, spawnState,
} from '../src/index.ts';

const map = getMaps().find(m => m.id === 'servidores')!;
const world = new CollisionWorld(map);

test('the server room has a solid central console, four doors with beacons and mirrored thresholds', () => {
  assert.deepEqual(getMaps().filter(m => m.terminal || m.ductMouths).map(m => m.id), ['servidores', 'base']);
  assert.deepEqual(map.terminal, { x: 0, y: 0, z: 0 });
  assert.ok(world.hullOverlaps(0, 0, 0, STAND_HEIGHT));
  const doors = map.features.filter(f => f.kind === 'door');
  assert.equal(doors.length, 4);
  for (const { x, z } of doors) {
    assert.ok(!world.hullOverlaps(x, 0, z, STAND_HEIGHT));
    assert.ok(map.props.some(p => p.kind === 'alarmBeacon' && p.x === x && p.z === z));
  }
  assert.deepEqual(coplanarOverlaps(map.boxes), []);
  const mouths = map.ductMouths!;
  assert.equal(mouths.length, 10);
  for (const { x, y, z, yaw } of mouths) {
    assert.ok(mouths.some(p => p.x === -x && p.z === -z && p.y === y && Math.cos(p.yaw - yaw) < -0.999));
    assert.ok(!world.hullOverlaps(x, y, z, STAND_HEIGHT));
    assert.ok(world.hullOverlaps(x + 24 * Math.sin(yaw), map.dropHeight, z + 24 * Math.cos(yaw), STAND_HEIGHT));
  }
});

test('standing eye lines through the core stay below 1400 units', () => {
  let longest = 0;
  for (let x = -180; x <= 180; x += 12) for (let z = -180; z <= 180; z += 12) {
    if (world.hullOverlaps(x, 0, z, STAND_HEIGHT)) continue;
    for (let angle = 0; angle < 180; angle++) {
      const dx = Math.sin(angle * Math.PI / 180);
      const dz = Math.cos(angle * Math.PI / 180);
      const reach = (sign: number) => world.trace(x, STAND_EYE, z, sign * dx, 0, sign * dz, 3000)?.t ?? 3000;
      longest = Math.max(longest, reach(1) + reach(-1));
    }
  }
  assert.ok(longest > 0 && longest <= 1400, `longest core line: ${longest}`);
});

type Point = readonly [x: number, z: number];

/** One continuous walk with steering only. No position corrections between corners or stairs. */
function walk(y: number, [startX, startZ]: Point, targets: Point[], endY: number, within?: (x: number, z: number) => boolean): void {
  const s = createPlayerState();
  spawnState(s, startX, y, startZ, 0, WEAPON.RIFLE);
  s.dropping = false;
  let seq = 0;
  for (const [x, z] of targets) {
    const distance = () => Math.hypot(s.x - x, s.z - z);
    for (let i = 0; i < 720 && distance() > 6; i++) {
      const yaw = Math.atan2(s.x - x, s.z - z);
      applyCmd(world, s, { seq: seq++, buttons: BTN.FWD, yaw, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
      assert.equal(s.stance, STANCE.STAND);
      assert.ok(!world.hullOverlaps(s.x, s.y + 0.1, s.z, STAND_HEIGHT));
      assert.ok(!within || within(s.x, s.z), `left the ducts at ${s.x},${s.z}`);
    }
    assert.ok(distance() <= 6, `stopped at ${s.x},${s.y},${s.z} heading to ${x},${z}`);
  }
  assert.ok(Math.abs(s.y - endY) < 0.1);
}

test('a standing player walks the complete perimeter ring', () => {
  walk(0, [-1104, -912], [[1104, -912], [1104, 912], [-1104, 912], [-1104, -912]], 0);
});

for (const { x, y, z, yaw } of map.ductMouths!) {
  test(`walk standing from the aisle through ${x},${y},${z} to the ring and back`, () => {
    const outside: Point = [x - 48 * Math.sin(yaw), z - 48 * Math.cos(yaw)];
    const ring: Point = Math.abs(z) === 672 ? [x, Math.sign(z) * 912] : [Math.sign(x) * 1104, z];
    walk(y, outside, [ring], 0);
    walk(0, ring, [outside], y);
  });
}

/** Under a duct's roof: the roof boxes cover the walkable inside of the ducts (the walls are thin and never entered). */
const underDuct = (x: number, z: number): boolean =>
  map.boxes.some(b => b.duct && b.solid && x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z);

/** The spot 24 units inside a mouth, where a player stands to step out of it (`yaw` faces out). */
const inside = ({ x, z, yaw }: { x: number; z: number; yaw: number }): Point => [x + 24 * Math.sin(yaw), z + 24 * Math.cos(yaw)];
const mouthAt = (x: number, z: number) => {
  const mouth = map.ductMouths!.find(p => p.x === x && p.z === z);
  assert.ok(mouth, `no mouth at ${x},${z}`);
  return mouth;
};

test('a standing player walks from one duct mouth to another through the ducts alone, on two pairs', () => {
  const pairs: [Point, Point[]][] = [
    [inside(mouthAt(432, -672)), [[432, -912], [1104, -912], [1104, 912], [-432, 912], inside(mouthAt(-432, 672))]],
    [inside(mouthAt(-432, -672)), [[-432, -912], [1104, -912], [1104, -432], inside(mouthAt(864, -432))]],
  ];
  for (const [start, route] of pairs) walk(0, start, route, 0, underDuct);
});

test('every spawn, delivery, supply stand, bomb site and airdrop point stands on free floor', () => {
  const spots = [
    ...map.flagBases.map(p => ({ ...p, y: 0 })), ...map.deliveries, ...map.supplies, ...map.defuseSites!.flat(),
    ...map.airdropPoints.map(p => ({ ...p, y: world.groundBelow(p.x, map.dropHeight, p.z, PLAYER_RADIUS) })),
  ];
  for (const { x, y, z } of spots) {
    assert.equal(world.groundBelow(x, y + STAND_HEIGHT, z, PLAYER_RADIUS), y, `no floor at ${x},${y},${z}`);
    assert.equal(world.hullOverlaps(x, y + 0.1, z, STAND_HEIGHT), false, `a solid at ${x},${y},${z}`);
  }
});

test('a mirrored pair of antidote cabinets hangs far from the terminal, each reachable from open floor', () => {
  const cabinets = map.antidotes!;
  assert.equal(cabinets.length, 2);
  for (const { x, y, z, yaw } of cabinets) {
    assert.ok(cabinets.some(p => p.x === -x && p.z === -z && p.y === y && Math.cos(p.yaw - yaw) < -0.999), 'the pair is not mirrored');
    assert.ok(Math.hypot(x, z) > 800, `the cabinet at ${x},${z} is too near the terminal`);
    // The doors face `yaw`, so a survivor stands that way out from the wall and reaches in.
    const [sx, sz] = [x - 40 * Math.sin(yaw), z - 40 * Math.cos(yaw)];
    assert.equal(world.groundBelow(sx, y + STAND_HEIGHT, sz, PLAYER_RADIUS), y, `no floor in front of ${x},${z}`);
    assert.equal(world.hullOverlaps(sx, y + 0.1, sz, STAND_HEIGHT), false, `a solid in front of ${x},${z}`);
    assert.ok(inAntidoteReach({ x: sx, y, z: sz }, { x, y, z }));
  }
});

test('the ceiling is closed: a shot up from any aisle hits it and nobody stands on top', () => {
  for (const [x, z] of [[0, -720], [300, -300], [-864, -672], [696, 120]]) {
    const hit = world.trace(x, 200, z, 0, 1, 0, 1000);
    assert.ok(hit && hit.mat === 'metal' && hit.t <= 120, `open sky over ${x},${z}`);
    assert.ok(world.groundBelow(x, 1500, z, PLAYER_RADIUS) < 200);
  }
});

test('a player who comes in anywhere in the drop area starts under the ceiling and lands inside', () => {
  const { minX, maxX, minZ, maxZ } = map.dropArea;
  for (let x = minX; x <= maxX; x += 124) for (let z = minZ; z <= maxZ; z += 108) {
    assert.ok(!world.hullOverlaps(x, map.dropHeight, z, STAND_HEIGHT), `spawns inside a solid at ${x},${z}`);
    const s = createPlayerState();
    spawnState(s, x, map.dropHeight, z, 0, WEAPON.RIFLE);
    for (let i = 0; i < 1200 && s.dropping; i++) applyCmd(world, s, { seq: i, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
    assert.ok(!s.dropping && s.y >= 0 && s.y < 200, `did not land from ${x},${z}`);
  }
});
