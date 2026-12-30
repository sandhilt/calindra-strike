import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BTN, CollisionWorld, CTF_DELIVERY_RADIUS_UNITS, CTF_PICKUP_RADIUS_UNITS, LIFT_CALL_DELAY_TICKS,
  NO_JAMS, PLAYER_RADIUS, STAND_HEIGHT, STEP_SIZE, TICK_RATE, WEAPON, ZOMBIE_ESCAPE_REACH_UNITS,
  applyCmd, createPlayerState, getMaps, inAntidoteReach, inFootprint, inSupplyReach, inTerminalReach,
  parkedTrip, restingBarrier, sendLift, spawnState, type BarrierState, type Lift, type LiftDoor, type Vec3,
} from '@calindra-strike/shared';
import { MINE_DRESSING } from '../../shared/src/maps/base/mine-dressing.ts';
import { mouthFooting } from '../src/foot-spawn.ts';
import { Game } from '../src/game.ts';
import { NavGrid, type NavNode } from '../src/nav.ts';

const map = getMaps().find((m) => m.id === 'base')!;
const world = new CollisionWorld(map);
const nav = new NavGrid(world, map);

const distance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const position = ({ x, y, z }: Vec3): string => `${x}, ${y}, ${z}`;

function target(at: Vec3, reach: number): NavNode {
  const node = nav.nearestOnFloor(at.x, at.y, at.z);
  assert.ok(node, `no standing target at ${position(at)}`);
  assert.ok(Math.abs(node.y - at.y) <= STEP_SIZE && distance(node, at) <= reach,
    `target ${position(node)} is too far from ${position(at)}`);
  return node;
}

function linked(a: NavNode, b: NavNode, name: string): void {
  assert.ok(nav.findPath(a, b), `no route to ${name} at ${position(b)} from ${position(a)}`);
  assert.ok(nav.findPath(b, a), `no route back from ${name} at ${position(b)} to ${position(a)}`);
}

const terminal = map.terminal!;
const terminalApproach = target(terminal, 96);

test('the bunker terminal connects to the helipad, team bases and every room and interaction', () => {
  assert.deepEqual(terminal, { x: 0, y: 0, z: 0 });
  assert.ok(inTerminalReach(terminal, terminalApproach));
  assert.ok(map.escape && map.escape.y === 176);
  linked(terminalApproach, target(map.escape, ZOMBIE_ESCAPE_REACH_UNITS), 'heliporto');

  const bases = map.flagBases.map((base) => target({ ...base, y: 0 }, CTF_PICKUP_RADIUS_UNITS));
  for (const base of bases) linked(terminalApproach, base, 'flag base');

  const rooms = map.interiors.filter((room) => room.y === 0);
  assert.ok(rooms.length >= 8, 'reactor, lab, infirmary, morgue, warehouse, armoury and both barracks');
  for (const room of map.interiors) linked(terminalApproach, target(room, 40), 'interior');

  assert.ok(map.antidotes && map.antidotes.length >= 2);
  for (const cabinet of map.antidotes) {
    const node = target(cabinet, 64);
    assert.ok(inAntidoteReach(node, cabinet), `cannot use cabinet at ${position(cabinet)}`);
    linked(terminalApproach, node, 'antidote');
  }
  for (const [i, base] of bases.entries()) {
    assert.ok(map.antidotes[i] && nav.findPath(base, target(map.antidotes[i], 64)), `base ${i + 1} can reach an antidote`);
  }

  assert.ok(map.supplies.length > 0);
  for (const supply of map.supplies) {
    const node = target(supply, 64);
    assert.ok(inSupplyReach(node, supply), `cannot use supply stand at ${position(supply)}`);
    linked(terminalApproach, node, 'supply');
  }

  assert.ok(map.deliveries.length > 0);
  for (const delivery of map.deliveries) {
    linked(terminalApproach, target(delivery, CTF_DELIVERY_RADIUS_UNITS), delivery.name);
  }
});

test('the side rooms of S1, where the red card lies, open to the hall', () => {
  for (const side of [1, -1]) {
    const spot = { x: 560 * side, y: -200, z: 154 * side };
    linked(terminalApproach, target(spot, 60), 'S1 side room');
  }
});

test('every zombie duct mouth can spawn a standing zombie on its own floor', () => {
  const mouths = map.ductMouths!;
  assert.ok(mouths.some((mouth) => mouth.y === 0) && mouths.some((mouth) => mouth.y < 0));
  for (const mouth of mouths) {
    const spot = mouthFooting(world, [mouth], [], []);
    assert.ok(spot, `cannot spawn at grille ${position(mouth)}`);
    assert.equal(spot.y, mouth.y, `spawn floor at grille ${position(mouth)}`);
    assert.ok(!world.hullOverlaps(spot.x, spot.y + 0.1, spot.z, STAND_HEIGHT), `blocked at ${position(spot)}`);
    linked(terminalApproach, target(spot, 48), 'duct mouth');
  }
});

const stops = [-860, -640, -420, -200, 0];
const shaftCenter = (lift: Lift, y: number) => ({ x: (lift.minX + lift.maxX) / 2, y, z: (lift.minZ + lift.maxZ) / 2 });
const mine = [{ x: 1640, y: -860, z: -250 }, { x: -1640, y: -860, z: 250 }];

test('both lifts link the surface to a standing exit on every underground level and into the mine', () => {
  assert.equal(map.lifts.length, 2);
  for (const lift of map.lifts) {
    assert.deepEqual(lift.stops, stops);
    const top = shaftCenter(lift, 0);
    const from = nav.nearest(top.x, top.y, top.z, 0);
    assert.ok(from && inFootprint(lift, from.x, from.z), `no surface cab node at ${position(top)}`);
    linked(terminalApproach, from, 'surface cab');
    for (const floor of lift.stops) {
      const cab = nav.nearest(from.x, floor, from.z, floor);
      assert.ok(cab && cab.y === floor && cab.x === from.x && cab.z === from.z, `missing cab node at y=${floor}`);
      if (floor !== 0) {
        assert.ok(nav.edgeBetween(from, cab)?.lift, `missing downward ride to y=${floor}`);
        assert.ok(nav.edgeBetween(cab, from)?.lift, `missing upward ride from y=${floor}`);
      }
      const exit = nav.liftExit(cab, cab.x, cab.z);
      assert.ok(exit && exit.y === floor && !inFootprint(lift, exit.x, exit.z), `no exit at y=${floor}`);
      linked(cab, exit, 'lift exit');
      linked(terminalApproach, exit, 'lift landing');
      if (floor === -860) {
        for (const point of mine) linked(exit, target(point, 48), 'mine passage');
      }
    }
  }
});

type Walker = ReturnType<typeof createPlayerState>;

function walker(at: Vec3, yaw: number): Walker {
  const player = createPlayerState();
  spawnState(player, at.x, at.y, at.z, yaw, WEAPON.RIFLE);
  player.dropping = false;
  player.onGround = true;
  return player;
}

function walk(player: Walker, yaw: number, tick: number, buttons: number = BTN.FWD): void {
  world.liftTick = tick;
  applyCmd(world, player, { seq: tick, buttons, yaw, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
}

function entry(lift: Lift, door: LiftDoor): { at: Vec3; yaw: number } {
  const midX = (door.minX + door.maxX) / 2;
  const midZ = (door.minZ + door.maxZ) / 2;
  const centre = shaftCenter(lift, door.y);
  const gap = PLAYER_RADIUS + 24;
  if (door.maxX - door.minX < door.maxZ - door.minZ) {
    return centre.x < midX
      ? { at: { x: door.maxX + gap, y: door.y, z: midZ }, yaw: Math.PI / 2 }
      : { at: { x: door.minX - gap, y: door.y, z: midZ }, yaw: -Math.PI / 2 };
  }
  return centre.z < midZ
    ? { at: { x: midX, y: door.y, z: door.maxZ + gap }, yaw: 0 }
    : { at: { x: midX, y: door.y, z: door.minZ - gap }, yaw: Math.PI };
}

test('every lift door keeps the shaft shut when the cab is away, opens when it is sent there, and the cab carries whoever steps in', () => {
  for (const [shaft, lift] of map.lifts.entries()) {
    assert.deepEqual(lift.doors.map((door) => door.y).toSorted((a, b) => a - b), stops);
    for (const door of lift.doors) {
      const { at, yaw } = entry(lift, door);
      const elsewhere = stops.find((y) => y !== door.y)!;
      const send = (from: number, to: number) => {
        world.liftTrips = world.liftTrips.with(shaft, { from, to, departs: LIFT_CALL_DELAY_TICKS });
      };
      assert.equal(world.groundBelow(at.x, at.y + 1, at.z, PLAYER_RADIUS), at.y, `no landing at ${position(at)}`);
      assert.ok(!world.hullOverlaps(at.x, at.y + 0.1, at.z, STAND_HEIGHT), `blocked entry at ${position(at)}`);

      send(elsewhere, elsewhere);
      const waiting = walker(at, yaw);
      for (let tick = 1000; tick < 1000 + TICK_RATE * 2; tick++) {
        walk(waiting, yaw, tick, BTN.FWD | (tick === 1018 ? BTN.JUMP : 0));
        assert.ok(!inFootprint(lift, waiting.x, waiting.z) && waiting.y >= door.y - 0.1,
          `entered or fell into the empty shaft at ${position(waiting)}`);
      }
      assert.ok(distance(at, waiting) > 8, 'the walker reached the door from the landing');

      send(elsewhere, door.y);
      const entering = walker(at, yaw);
      let tick = 1000;
      for (; tick < 1000 + TICK_RATE && entering.lift < 0; tick++) walk(entering, yaw, tick);
      assert.equal(entering.lift, shaft, `cannot board from ${position(at)}`);

      world.liftTrips = world.liftTrips.with(shaft, sendLift(lift, world.liftTrips[shaft], elsewhere, tick)!);
      for (const end = tick + TICK_RATE * 10; tick < end; tick++) walk(entering, yaw, tick, 0);
      assert.equal(entering.y, elsewhere, 'the cab carried them there');
      assert.ok(world.doorOpen(lift, lift.doors.find((d) => d.y === elsewhere)!));
    }
    world.liftTrips = world.liftTrips.with(shaft, parkedTrip(lift));
  }
});

test('the perimeter has no walkable node outside the walls and the vehicle gates hold', () => {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  assert.ok(nav.nodes.length > 0);
  for (const node of nav.nodes) {
    assert.ok(node.x > minX && node.x < maxX && node.z > minZ && node.z < maxZ, `outside node at ${position(node)}`);
  }

  // NavGrid clips its columns to bounds, so probe the collision world just outside them as well.
  const exteriorIsBlocked = (x: number, z: number): void => {
    const y = world.groundBelow(x, 600, z, PLAYER_RADIUS);
    assert.ok(y === -Infinity || world.hullOverlaps(x, y + 0.1, z, STAND_HEIGHT), `standing spot outside at ${x}, ${y}, ${z}`);
  };
  for (const offset of [0, 16, 32, 48, 64, 96, 128]) {
    for (let x = minX - 128; x <= maxX + 128; x += 24) {
      exteriorIsBlocked(x, minZ - offset);
      exteriorIsBlocked(x, maxZ + offset);
    }
    for (let z = minZ - 128; z <= maxZ + 128; z += 24) {
      exteriorIsBlocked(minX - offset, z);
      exteriorIsBlocked(maxX + offset, z);
    }
  }

  for (const x of [minX, maxX]) {
    for (const z of [-1120, 1120]) {
      const side = Math.sign(x);
      const yaw = -side * Math.PI / 2;
      const start = { x: x - side * 96, y: 0, z };
      const p = walker(start, yaw);
      for (let tick = 0; tick < TICK_RATE; tick++) walk(p, yaw, tick, BTN.FWD | (tick === 18 ? BTN.JUMP : 0));
      assert.ok(Math.sign(p.x) === side && Math.abs(p.x) < Math.abs(x), `escaped through the gate at ${position(p)}`);
      assert.ok(distance(start, p) > 16, 'walker approached the gate');
    }
  }
});

test('authoritative player input keeps a walker in the mine and its dry sump', () => {
  const game = new Game({ maxPlayers: 8, matchMs: 60_000, podiumMs: 5_000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['base'] });
  const player = game.join('Caminhante', 0, WEAPON.RIFLE, () => {});
  assert.ok(typeof player !== 'string');
  const sumpBottom = { x: 686, y: -972, z: 714 };
  for (const [seq, at] of [mine[0], sumpBottom].entries()) {
    assert.equal(game.world.groundBelow(at.x, at.y + 0.1, at.z, PLAYER_RADIUS), at.y, `expected floor at ${position(at)}`);
    Object.assign(player.state, walker(at, 0));
    game.input(player, [{ seq: seq + 1, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: 0 }]);
    game.update();
    assert.ok(player.alive && !player.state.dropping, `lost walker at ${position(at)}`);
    assert.ok(distance(player.state, at) < 0.1, `walker teleported to ${position(player.state)}`);
  }
});

/** Walks a crouched player through way points with real commands. */
function crawl(name: string, from: Vec3, points: readonly (readonly [number, number])[], floor: number): void {
  const player = walker(from, 0);
  let tick = 0;
  for (const [x, z] of points) {
    const limit = tick + TICK_RATE * 40;
    while (Math.hypot(player.x - x, player.z - z) > 12 && tick < limit) {
      walk(player, Math.atan2(player.x - x, player.z - z), tick++, BTN.FWD | BTN.DUCK);
    }
    assert.ok(Math.hypot(player.x - x, player.z - z) <= 12, `${name}: stuck at ${position(player)} on the way to ${x}, ${z}`);
  }
  assert.ok(Math.abs(player.y - floor) < 1, `${name}: ended at ${player.y}, not on ${floor}`);
}

test('a crouched player crawls every duct that joins the levels, and a vent, once their grilles are open', () => {
  world.barriers = map.barriers!.map((def): BarrierState => ({ ...restingBarrier(def), open: true, from: 1 }));
  for (const side of [1, -1]) {
    const at = (x: number, z: number): readonly [number, number] => [x * side, z * side];
    const start = (x: number, y: number, z: number): Vec3 => ({ x: x * side, y, z: z * side });
    crawl('yard to S1', start(730.8, 0, 1030), [at(730.8, 440)], -200);
    for (const [y, dir] of [[-200, 1], [-420, -1], [-640, 1]] as const) {
      crawl(`duct from ${y}`, start(80 * dir, y, -240.8), [at(700 * dir, -240.8)], y - 220);
    }
    crawl('vent from the bunker to the machine house', start(400, 0, 240.8), [at(1200, 240.8)], 0);
  }
});

test('nobody underground sees the sky: every line from there ends on something drawn', () => {
  const drawn = new CollisionWorld({ ...map, barriers: [], boxes: map.boxes.filter((b) => b.visible && b.mat !== 'clip') });
  const RAYS = 150;
  const below = nav.reachableFrom(terminalApproach).filter((n) => n.y < -100).filter((_, i) => i % 23 === 0);
  assert.ok(below.length > 100);
  for (const { x, y, z } of below) {
    for (let i = 0; i < RAYS; i++) {
      const dy = (2 * (i + 0.5)) / RAYS - 1;
      const turn = i * 2.399963; // the golden angle spreads the rays evenly over the sphere
      const flat = Math.sqrt(1 - dy * dy);
      const [dx, dz] = [flat * Math.cos(turn), flat * Math.sin(turn)];
      assert.ok(drawn.trace(x, y + 60, z, dx, dy, dz, 6000), `open to the sky from ${x}, ${y}, ${z} towards ${dx}, ${dy}, ${dz}`);
    }
  }
});

/** How far from a cart's middle a walk past it starts and ends, along its tunnel (units), and the time a bot gets for it (ticks). */
const PAST_CART_UNITS = 150;
const PAST_CART_TICKS = 6 * TICK_RATE;

test('the route bots take past every ore cart of the mine can be walked without getting stuck on it', () => {
  for (const { x, z, alongX } of MINE_DRESSING.carts) {
    const end = (side: number): NavNode => nav.nearestOnFloor(
      x + (alongX ? side * PAST_CART_UNITS : 0), map.floors![0].y, z + (alongX ? 0 : side * PAST_CART_UNITS))!;
    for (const side of [-1, 1]) {
      const [from, to] = [end(side), end(-side)];
      const path = nav.findPath(from, to);
      assert.ok(path, `a route past the cart at ${x}, ${z}`);
      const player = walker(from, 0);
      let next = 0;
      for (let tick = 0; tick < PAST_CART_TICKS && next < path.length; tick++) {
        const aim = path[next];
        if (Math.hypot(aim.x - player.x, aim.z - player.z) < 16) next++;
        else walk(player, Math.atan2(player.x - aim.x, player.z - aim.z), tick);
      }
      assert.equal(next, path.length, `stuck by the cart at ${x}, ${z} at ${position(player)}`);
    }
  }
});
