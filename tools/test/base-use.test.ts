import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, CARD_IDS, RF_ALIVE, SURVIVOR_TEAM, WEAPON, ZOMBIE_TEAM, createPlayerState, getMaps, packState, rewardRows,
  type BaseSnapshot, type HazardRows, type MapDef, type RewardRows, type RewardState, type Vec3,
} from '../../shared/src/index.ts';
import { describeBaseState, nearestBaseUse } from '../mcp/base.ts';
import { GameSession, type Clock, type SocketLike } from '../mcp/session.ts';

/**
 * What USE answers on the Base Militar, for an agent: the one place get_state base.use names (the base's doors and the
 * reboot terminal, the escape, the hazards and the rewards in the server's order), and the objective a held USE takes.
 */

class Socket implements SocketLike {
  readyState = 1;
  sent: string[] = [];
  listeners = new Map<string, Set<(event: { data?: unknown; reason?: string; code?: number }) => void>>();
  addEventListener(t: string, fn: (event: { data?: unknown; reason?: string; code?: number }) => void): void {
    const set = this.listeners.get(t) ?? new Set();
    set.add(fn);
    this.listeners.set(t, set);
  }
  removeEventListener(t: string, fn: (event: { data?: unknown; reason?: string; code?: number }) => void): void {
    this.listeners.get(t)?.delete(fn);
  }
  send(s: string): void {
    this.sent.push(s);
  }
  close(): void {
    this.readyState = 3;
    this.emit('close', {});
  }
  emit(t: string, e: { data?: unknown; reason?: string; code?: number }): void {
    for (const fn of this.listeners.get(t) ?? []) fn(e);
  }
  message(m: object): void {
    this.emit('message', { data: JSON.stringify(m) });
  }
}

function baseMap(): MapDef {
  const map = getMaps().find((m) => m.id === 'base');
  if (!map?.barriers || !map.hazards || !map.rewards || !map.rescue) throw new Error('the base map has every system');
  return map;
}

const describeRelative = () => ({ distance: null, bearingDeg: null });
/** A powered base at rest: no blackout, so card doors and panels answer. */
const POWERED: BaseSnapshot = { b: [], l: [], c: [], p: 0 };
/** The hazard rows of a map at rest: no fire, no flood, no cable loose, nothing fallen. */
const RESTING_HAZARDS: HazardRows = { u: 1 };

function survivorAt(at: Vec3) {
  return Object.assign(createPlayerState(), { x: at.x, y: at.y, z: at.z, health: 100, onGround: true, dropping: false });
}

/** The base's view of a survivor at `at`, holding the cards `held`, with the rewards and the hazards of `map`. */
function baseSeen(map: MapDef, at: Vec3, held: number[] = [], rewards: RewardRows | undefined = undefined, rebooting = false) {
  const self = survivorAt(at);
  const base = describeBaseState(map, POWERED, held, self, 1000, describeRelative, undefined, RESTING_HAZARDS, 1, rewards, false, rebooting);
  assert.ok(base && typeof base === 'object', 'the base map describes itself');
  return base as { use: { system: string; place: string; answer: string; distance: number; refused?: string | null; hold?: boolean } | null };
}

function restingRewards(map: MapDef, over: Partial<RewardState> = {}): RewardRows {
  const rewards = map.rewards;
  if (!rewards) throw new Error('map has no rewards');
  return rewardRows({
    active: false,
    specimen: 0,
    lockers: rewards.lockers.map(() => 0),
    caches: rewards.caches.map(() => 0),
    boon: null,
    reactor: { kind: 'calm', heat: 0, cool: 0 },
    sandbox: { kind: 'asleep' },
    coreReady: false,
    patients: 0,
    buffs: [],
    dogs: [],
    ...over,
  });
}

/** The same map with the flood valve moved to `at`, so a test can set the valve against another place. */
function withValveAt(map: MapDef, at: Vec3): MapDef {
  if (!map.hazards) throw new Error('the base map has hazards');
  return { ...map, hazards: { ...map.hazards, valve: { ...map.hazards.valve, at } } };
}

describe('base.use names the place a USE press answers', () => {
  const map = baseMap();
  const door = map.barriers?.[5];
  if (!door) throw new Error('the base map has the red card door of the infirmary');
  const doorAt: Vec3 = { x: door.x, y: door.y, z: door.z };

  it('names a card door, and says the card is refused when none is held', () => {
    const use = baseSeen(map, doorAt).use;
    assert.equal(use?.system, 'base');
    assert.equal(use?.place, door.name);
    assert.equal(use?.answer, 'latch');
    assert.equal(use?.refused, 'card');
  });

  it('opens the same card door for a player holding its card', () => {
    const red = CARD_IDS.indexOf('red');
    const use = baseSeen(map, doorAt, [red]).use;
    assert.equal(use?.system, 'base');
    assert.equal(use?.answer, 'latch');
    assert.equal(use?.refused ?? null, null);
  });

  it('names the reboot terminal as a hold only while the zombie round is in its reboot phase', () => {
    const terminal = map.terminal;
    if (!terminal) throw new Error('the base map has a reboot terminal');
    const idle = baseSeen(map, terminal, [], undefined, false).use;
    assert.notEqual(idle?.place, 'terminal de reinício', 'no terminal hold outside the reboot');
    const rebooting = baseSeen(map, terminal, [], undefined, true).use;
    assert.deepEqual(rebooting, { system: 'base', place: 'terminal de reinício', answer: 'reboot', distance: 0, hold: true, refused: null });
  });

  it('names the flood valve as a hazard place', () => {
    const use = baseSeen(map, map.hazards!.valve.at).use;
    assert.equal(use?.system, 'hazard');
    assert.equal(use?.place, 'válvula');
    assert.equal(use?.answer, 'valve');
  });

  it('names a barracks locker as a reward place, with the gun it gives', () => {
    const locker = map.rewards!.lockers[4];
    const at = { x: locker.at.x, y: locker.at.y, z: locker.at.z + 10 };
    const use = baseSeen(map, at, [], restingRewards(map)).use;
    assert.equal(use?.system, 'reward');
    assert.equal(use?.answer, 'arm');
    assert.equal(use?.distance, 10);
  });
});

describe('nearestBaseUse follows the server order: the needle, then base, escape, hazard, radio, reward', () => {
  const map = baseMap();
  const locker = map.rewards!.lockers[4];
  const lockerRow = { x: locker.at.x, y: locker.at.y, z: locker.at.z + 10 };
  const input = (m: MapDef, at: Vec3, rewards?: RewardRows) => ({
    map: m, base: POWERED, held: [], self: survivorAt(at), selfId: 1, time: 1000,
    escape: undefined, hazards: undefined, rewards, zombie: false, rebooting: false,
  });

  it('a tie between a hazard and a reward goes to the hazard, the system read first', () => {
    const valveTen = withValveAt(map, { x: lockerRow.x + 10, y: lockerRow.y, z: lockerRow.z });
    const use = nearestBaseUse({ ...input(valveTen, lockerRow, restingRewards(map)), hazards: RESTING_HAZARDS });
    assert.equal(use?.system, 'hazard');
    assert.equal(use?.distance, 10);
  });

  it('a reward strictly nearer than the hazard takes the press', () => {
    const valveFar = withValveAt(map, { x: lockerRow.x + 30, y: lockerRow.y, z: lockerRow.z });
    const use = nearestBaseUse({ ...input(valveFar, lockerRow, restingRewards(map)), hazards: RESTING_HAZARDS });
    assert.equal(use?.system, 'reward');
    assert.equal(use?.distance, 10);
  });

  it('names a reachable field radio for a survivor', () => {
    const radio = map.rescue!.radios[0];
    const use = nearestBaseUse({ ...input(map, radio), hazards: RESTING_HAZARDS });
    assert.deepEqual(use && { system: use.system, place: use.place, answer: use.answer, distance: use.distance }, {
      system: 'radio', place: 'rádio de campo', answer: 'call', distance: 0,
    });
  });

  it('does not offer a field radio to zombies', () => {
    const radio = map.rescue!.radios[0];
    const use = nearestBaseUse({ ...input(map, radio), hazards: RESTING_HAZARDS, zombie: true });
    assert.notEqual(use?.system, 'radio');
  });

  it('the reboot terminal wins a tie with a hazard, since it is part of the base', () => {
    const origin = map.terminal!;
    const valveHere = withValveAt(map, { x: origin.x, y: origin.y, z: origin.z });
    const use = nearestBaseUse({ ...input(valveHere, origin), rebooting: true, hazards: RESTING_HAZARDS });
    assert.equal(use?.system, 'base');
    assert.equal(use?.answer, 'reboot');
  });

  it('a reactor needle the player works is answered before anything nearer', () => {
    const tank = map.rewards!.tank;
    const self = { x: tank.x + 20, y: tank.y, z: tank.z };
    const hot: RewardRows = {
      a: 1,
      b: [[1, 30 * 60, 0, 0, 0]],
      h: [42.56, 0],
      i: [[1, 2], [2, 1]],
      g: [0, 1, 1, 0.4, 0],
    };
    const valveHere = withValveAt(map, { x: self.x, y: self.y, z: self.z });
    const use = nearestBaseUse({ ...input(valveHere, self, hot), hazards: RESTING_HAZARDS });
    assert.deepEqual(use && { system: use.system, answer: use.answer }, { system: 'reward', answer: 'press' });
  });

  it('zombies answer no reward, escape or hazard place', () => {
    const valveHere = withValveAt(map, { x: lockerRow.x, y: lockerRow.y, z: lockerRow.z });
    const use = nearestBaseUse({
      ...input(valveHere, lockerRow, restingRewards(map)), hazards: RESTING_HAZARDS, zombie: true,
    });
    assert.equal(use, null);
  });
});

describe('a held USE on the base, as the session answers it', () => {
  const map = baseMap();
  const mapIndex = getMaps().findIndex((m) => m.id === 'base');

  function setup(team: number = SURVIVOR_TEAM) {
    const socket = new Socket();
    const jobs = new Map<ReturnType<typeof setInterval>, () => void>();
    let nextId = 0;
    let now = 0;
    const clock: Clock = {
      now: () => now,
      setInterval: (fn) => {
        const handle = ++nextId as unknown as ReturnType<typeof setInterval>;
        jobs.set(handle, fn);
        return handle;
      },
      clearInterval: (id) => {
        jobs.delete(id);
      },
    };
    const session = new GameSession({ url: 'ws://test', origin: 'http://test', connect: () => socket, clock, random: () => 0.5 });
    const start = async () => {
      const joined = session.join({ name: 'agent', color: 0, primary: WEAPON.RIFLE, code: '' });
      socket.emit('open', {});
      socket.message({
        t: 'welcome', spectators: [], id: 1, time: 1000,
        roster: [[1, 'agent', 0, team, 0], [2, 'other', 1, SURVIVOR_TEAM, 0]],
        match: { phase: 'live', mode: 'zumbi', map: mapIndex, endsAt: 100000, teams: [0, 0], limit: 0 },
        token: '', maxPlayers: 10,
      });
      await joined;
    };
    const advance = (ms: number) => {
      now += ms;
      for (const fn of [...jobs.values()]) fn();
    };
    const tickCmds = () => {
      for (const fn of [...jobs.values()]) fn();
      return (JSON.parse(socket.sent.at(-1)!) as { c: number[][] }).c;
    };
    return { session, socket, start, advance, tickCmds };
  }

  /** A living snapshot with the survivor at `at`; `extra` adds the snapshot fields a test needs (zu, bc, es, rw, hz, ba). */
  function snap(at: Vec3, extra: Record<string, unknown> = {}) {
    const s = survivorAt(at);
    return {
      t: 'snap', time: 1000, ack: 0, me: packState(s),
      ps: [[1, s.x, s.y, s.z, 0, 0, RF_ALIVE, WEAPON.RIFLE]], ad: [], rw: {}, ba: POWERED, hz: RESTING_HAZARDS, ...extra,
    };
  }

  it('holds USE at the reboot terminal until the round leaves the reboot phase, then reports rebooted', async () => {
    const { session, socket, start, tickCmds } = setup();
    await start();
    const terminal = map.terminal!;
    socket.message(snap(terminal, { zu: { phase: 'reboot', until: 0 } }));
    const pending = session.use(10000);
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) !== 0), 'keeps USE down while it holds');
    socket.message(snap(terminal, { zu: { phase: 'reboot', until: 0, reboot: { by: 1, doneAt: 4000 } } }));
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) !== 0), 'still holds while the reboot runs');
    socket.message(snap(terminal, { zu: { phase: 'escape', until: 0 } }));
    assert.deepEqual(await pending, { outcome: 'rebooted', reason: 'The system is rebooted' });
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) === 0), 'releases USE after the reboot');
    session.close();
  });

  it('gives up the reboot hold when another survivor takes the terminal', async () => {
    const { session, socket, start } = setup();
    await start();
    const terminal = map.terminal!;
    socket.message(snap(terminal, { zu: { phase: 'reboot', until: 0 } }));
    const pending = session.use(10000);
    socket.message(snap(terminal, { zu: { phase: 'reboot', until: 0, reboot: { by: 1, doneAt: 4000 } } }));
    socket.message(snap(terminal, { zu: { phase: 'reboot', until: 0, reboot: { by: 2, doneAt: 4000 } } }));
    assert.deepEqual(await pending, { outcome: 'interrupted', reason: 'Another survivor took the reboot' });
    session.close();
  });

  it('a press at a card door the player cannot open is answered by its denial, with the place', async () => {
    const { session, socket, start, tickCmds } = setup();
    await start();
    const door = map.barriers![5];
    const at: Vec3 = { x: door.x, y: door.y, z: door.z };
    socket.message(snap(at, { bc: [] }));
    const pending = session.use(1000);
    assert.ok(tickCmds().some((c) => (c[1] & BTN.USE) !== 0), 'presses once');
    socket.message({ t: 'ev', e: [{ k: 'denied', id: 1, card: 'red', seen: 0, door: 5 }] });
    assert.deepEqual(await pending, { outcome: 'denied', reason: `The card was denied at ${door.name}` });
    session.close();
  });

  it('a press at a door is answered by the door moving, and a press at the valve by the flood event', async () => {
    const { session, socket, start } = setup();
    await start();
    const door = map.barriers![5];
    const at: Vec3 = { x: door.x, y: door.y, z: door.z };
    socket.message(snap(at, { bc: [CARD_IDS.indexOf('red')] }));
    const opening = session.use(1000);
    socket.message({ t: 'ev', e: [{ k: 'door', index: 5 }] });
    assert.deepEqual(await opening, { outcome: 'door', reason: `${door.name} moved` });

    socket.message(snap(map.hazards!.valve.at));
    const filling = session.use(1000);
    socket.message({ t: 'ev', e: [{ k: 'hazard', ev: { kind: 'flood', filling: true } }] });
    assert.deepEqual(await filling, { outcome: 'hazard', reason: 'válvula answered' });
    session.close();
  });

  it('a press nothing answers ends after the short window, with the reason', async () => {
    const { session, socket, start, advance } = setup();
    await start();
    const door = map.barriers![5];
    const at: Vec3 = { x: door.x, y: door.y, z: door.z };
    socket.message(snap(at, { bc: [] }));
    const pending = session.use(5000);
    advance(1000);
    assert.deepEqual(await pending, { outcome: 'interrupted', reason: 'The base gave no answer to the press' });
    session.close();
  });

  it('with nothing in reach the error still says so', async () => {
    const { session, socket, start } = setup(ZOMBIE_TEAM);
    await start();
    socket.message(snap({ x: 9000, y: 0, z: 9000 }));
    assert.throws(() => session.use(1000), /No loot bag within reach|No live debug defusion/);
    session.close();
  });
});
