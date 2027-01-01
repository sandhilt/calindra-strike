import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, CollisionWorld, NO_JAMS, SNAPSHOT_EVERY_TICKS, TICK_MS, WEAPON,
  applyCmd, createPlayerState, getMaps, spawnState, type BarrierDef, type BaseSnapshot, type Cmd, type MapDef, type PlayerState,
} from '../../shared/src/index.ts';
import { BaseDirector, type BasePlayer } from '../../server/src/base-director.ts';
import { baseViewOf } from '../../client/src/game/base/sync.ts';

/**
 * Client prediction of the base: the client runs `applyCmd` on the barriers and called lifts it reads from each snapshot,
 * the server on the director's own state, and both must land on the same positions tick by tick. The snapshot cadence is
 * the real one (`SNAPSHOT_EVERY_TICKS`), so the client predicts the snapshot's door states for the ticks in between.
 */

const FREE: (x: number, y: number, z: number, clearance: number) => boolean = () => true;
const PLAYER_ID = 1;

function baseMap(): MapDef {
  const map = getMaps().find((m) => m.id === 'base');
  if (!map) throw new Error('the base map is not registered');
  return map;
}

function doorOf(map: MapDef, kind: BarrierDef['kind']): BarrierDef {
  const door = map.barriers?.find((b) => b.kind === kind);
  if (!door) throw new Error(`the base has no ${kind} barrier`);
  return door;
}

/** A fresh world with a player standing at (x, y, z) facing `yaw`. */
function sideAt(map: MapDef, x: number, y: number, z: number, yaw: number): { world: CollisionWorld; s: PlayerState } {
  const world = new CollisionWorld(map);
  const s = createPlayerState();
  spawnState(s, x, y, z, yaw, WEAPON.RIFLE);
  Object.assign(s, { dropping: false, onGround: true });
  return { world, s };
}

interface Plan {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly ticks: number;
  /** The buttons held on a tick. */
  readonly buttons: (tick: number) => number;
  /** A lift order given before a tick's command, if any. */
  readonly order?: { readonly tick: number; readonly order: 'up' | 'down' | 'call' };
}

interface Trace {
  readonly server: [number, number, number][];
  readonly client: [number, number, number][];
  /** The client that never reads a snapshot: its barriers and lifts stay at their rest. */
  readonly ignorant: [number, number, number][];
  readonly events: readonly unknown[];
}

/**
 * Runs the plan on the server (director plus `applyCmd`), on a client fed by the snapshots, and on a client that ignores
 * them, and records the positions after every command.
 */
function replay(map: MapDef, plan: Plan): Trace {
  const director = new BaseDirector({ map, free: FREE });
  const server = sideAt(map, plan.x, plan.y, plan.z, plan.yaw);
  const client = sideAt(map, plan.x, plan.y, plan.z, plan.yaw);
  const ignorant = sideAt(map, plan.x, plan.y, plan.z, plan.yaw);
  const events: unknown[] = [];
  const trace: Trace = { server: [], client: [], ignorant: [], events };
  const serverPositions = trace.server;
  const clientPositions = trace.client;
  const ignorantPositions = trace.ignorant;
  let snapshot: BaseSnapshot | null = null;

  for (let tick = 0; tick < plan.ticks; tick++) {
    const player: BasePlayer = { id: PLAYER_ID, zombie: false, x: server.s.x, y: server.s.y, z: server.s.z };
    events.push(...director.step({ tick, bodies: [player], people: [player], clawing: [] }));
    if (plan.order?.tick === tick) events.push(...director.order(player, plan.order.order));

    if (tick % SNAPSHOT_EVERY_TICKS === 0) {
      snapshot = JSON.parse(JSON.stringify(director.snapshot((t) => Math.round(t * TICK_MS)))) as BaseSnapshot;
    }
    const view = snapshot ? baseViewOf(map, snapshot) : null;
    if (view) {
      client.world.barriers = view.barriers;
      client.world.liftTrips = view.trips;
    }

    const cmd: Cmd = { seq: tick, buttons: plan.buttons(tick), yaw: plan.yaw, pitch: 0, weapon: 0, interp: tick * TICK_MS };
    server.world.barriers = director.barrierStates;
    server.world.liftTrips = director.liftTrips;
    server.world.liftTick = tick;
    client.world.liftTick = tick;
    ignorant.world.liftTick = tick;
    applyCmd(server.world, server.s, cmd, 1, NO_JAMS);
    applyCmd(client.world, client.s, cmd, 1, NO_JAMS);
    applyCmd(ignorant.world, ignorant.s, cmd, 1, NO_JAMS);
    serverPositions.push([server.s.x, server.s.y, server.s.z]);
    clientPositions.push([client.s.x, client.s.y, client.s.z]);
    ignorantPositions.push([ignorant.s.x, ignorant.s.y, ignorant.s.z]);
  }
  return trace;
}

function firstDifference(a: readonly [number, number, number][], b: readonly [number, number, number][]): number {
  return a.findIndex((p, i) => p[0] !== b[i][0] || p[1] !== b[i][1] || p[2] !== b[i][2]);
}

describe('base prediction matches the server through an opening door', () => {
  it('walks through an auto door with the same positions on both sides, and a client that ignores ba diverges', () => {
    const map = baseMap();
    const door = doorOf(map, 'auto');
    // The door runs along x, so its passage is along z: start 150 units short of it and walk through.
    const alongZ = door.along === 'x';
    const plan: Plan = {
      x: alongZ ? door.x : door.x + 150,
      y: door.y,
      z: alongZ ? door.z + 150 : door.z,
      yaw: alongZ ? 0 : Math.PI / 2,
      ticks: 240,
      buttons: () => BTN.FWD,
    };
    const trace = replay(map, plan);
    const last = trace.server[trace.server.length - 1];
    const passedDoor = alongZ ? last[2] < door.z - 100 : last[0] < door.x - 100;
    assert.ok(passedDoor, `the server rider should pass the door, ended at ${last.join(', ')}`);
    assert.equal(firstDifference(trace.server, trace.client), -1, 'the client predicts the server position on every command');
    assert.notEqual(firstDifference(trace.server, trace.ignorant), -1, 'without ba the client stays shut out and drifts from the server');
  });
});

describe('base prediction matches the server on a called lift', () => {
  it('rides a cab sent from inside, with the same positions on both sides, and a client that ignores ba diverges', () => {
    const map = baseMap();
    const lift = map.lifts.find((l) => l.called);
    if (!lift) throw new Error('the base has no called lift');
    const top = lift.stops[lift.stops.length - 1];
    const plan: Plan = {
      x: (lift.minX + lift.maxX) / 2,
      y: top,
      z: (lift.minZ + lift.maxZ) / 2,
      yaw: 0,
      ticks: 900,
      buttons: () => 0,
      order: { tick: 2, order: 'down' },
    };
    const trace = replay(map, plan);
    const lowest = Math.min(...trace.server.map((p) => p[1]));
    assert.ok(lowest < top - 100, `the rider should go down with the cab, lowest y ${lowest}`);
    assert.equal(firstDifference(trace.server, trace.client), -1, 'the client predicts the cab and the rider on every command');
    assert.notEqual(firstDifference(trace.server, trace.ignorant), -1, 'without ba the client keeps the cab parked and drifts');
  });
});
