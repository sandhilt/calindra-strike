import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, REACTOR_HITS, REACTOR_ZONE, RF_ALIVE, SURVIVOR_TEAM, TICK_RATE, WEAPON, ZOMBIE_TEAM,
  createPlayerState, getMaps, packState, rewardChoice, rewardRows, weaponDef,
  type BaseSnapshot, type MapDef, type RewardRows, type RewardState,
} from '../../shared/src/index.ts';
import { describeBaseState } from '../mcp/base.ts';
import { describeRewards, needleInGreen, timedPressFor, type RewardsView } from '../mcp/rewards.ts';
import { GameSession, type Clock, type SocketLike } from '../mcp/session.ts';
import { createTools } from '../mcp/tools.ts';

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

function baseMap(): { index: number; map: MapDef } {
  const index = getMaps().findIndex((m) => m.id === 'base');
  if (index < 0) throw new Error('base map is not registered');
  const map = getMaps()[index];
  if (!map.rewards) throw new Error('base map has no rewards');
  return { index, map };
}

function survivorAt(x: number, y: number, z: number) {
  const s = createPlayerState();
  Object.assign(s, { x, y, z, health: 100, onGround: true, dropping: false });
  return s;
}

function restingRewards(map: MapDef, over: Partial<RewardState> = {}): RewardRows {
  return rewardRows(restingState(map, over));
}

function restingState(map: MapDef, over: Partial<RewardState> = {}): RewardState {
  const rewards = map.rewards;
  if (!rewards) throw new Error('map has no rewards');
  return {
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
  };
}

function noRelative() {
  return { distance: null, bearingDeg: null };
}

function setupBase(team: number = SURVIVOR_TEAM) {
  const { index } = baseMap();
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
  const session = new GameSession({
    url: 'ws://test',
    origin: 'http://test',
    connect: () => socket,
    clock,
    random: () => 0.5,
  });
  const start = async () => {
    const joined = session.join({ name: 'agent', color: 0, primary: WEAPON.RIFLE, code: '' });
    socket.emit('open', {});
    socket.message({
      t: 'welcome',
      spectators: [],
      id: 1,
      time: 1000,
      roster: [[1, 'agent', 0, team, 0], [2, 'other', 1, SURVIVOR_TEAM, 0]],
      match: { phase: 'live', mode: 'zumbi', map: index, endsAt: 100000, teams: [0, 0], limit: 0 },
      token: '',
      maxPlayers: 10,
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

describe('base.rewards perception', () => {
  const { map } = baseMap();
  const places = map.rewards;
  if (!places) throw new Error('base map has no rewards');
  const emptyBase: BaseSnapshot = { b: [], l: [], c: [], p: 0 };

  it('omits base.rewards when absent or completely empty', () => {
    const self = survivorAt(0, 0, 0);
    const absent = describeBaseState(map, emptyBase, [], self, 1000, noRelative, undefined, undefined, 1, undefined, false);
    assert.ok(absent && !Object.hasOwn(absent, 'rewards'));
    const empty = describeBaseState(map, emptyBase, [], self, 1000, noRelative, undefined, undefined, 1, {}, false);
    assert.ok(empty && !Object.hasOwn(empty, 'rewards'));
  });

  it('reports only USE places in reach, nearest first, matching rewardChoice', () => {
    const locker = places.lockers[4]; // barracks locker
    const self = survivorAt(locker.at.x, locker.at.y, locker.at.z + 10);
    const state = restingState(map, {
      active: true,
      boon: { kind: 'crystal', nook: 0, age: 120 }, // far away in S1
      patients: 0b101,
      dogs: [{ owner: 2, at: { x: 0, y: 0, z: 0 }, left: 100 }],
      buffs: [{ id: 2, time: { ammo: 600, immune: 0, vest: 0, pace: 0 } }],
    });
    const rows = rewardRows(state);
    const view = describeRewards(map, rows, self, 1, false);
    assert.deepEqual(view?.use, { place: `armário de ${weaponDef(locker.weapon).name}`, answer: 'arm', distance: 10 });
    assert.equal(view.buffs, undefined, 'does not leak another player buffs');
    assert.equal(view.carried, undefined);
    assert.equal(view.reactor, undefined);

    const expected = rewardChoice(places, state, { id: 1, x: self.x, y: self.y, z: self.z, alive: true, zombie: false, onFoot: true, ill: false });
    assert.equal(expected?.answer.kind, 'arm');

    // A locker on cooldown is no longer the answer: the next locker in reach (50 units away here) takes its place.
    const usedLockers = places.lockers.map((_, i) => (i === 4 ? 100 : 0));
    const cooled = describeRewards(map, rewardRows({ ...state, lockers: usedLockers }), self, 1, false);
    assert.notEqual(cooled?.use?.place, `armário de ${weaponDef(locker.weapon).name}`);
    assert.equal(cooled?.use?.distance, 50);
  });

  it('reports own buffs, carried reactor items, reactor heat, and needle only for the operator', () => {
    const tank = places.tank;
    const self = survivorAt(tank.x + 20, tank.y, tank.z);
    const hotRows: RewardRows = {
      a: 1,
      b: [[1, 30 * TICK_RATE, 0, 15 * TICK_RATE, 0], [2, 60 * TICK_RATE, 0, 0, 0]],
      h: [42.56, 0],
      i: [[1, 2], [2, 1]], // reagent carried by 2, sample carried by 1
      g: [0, 1, 1, 0.4, 0], // needle at position 0.5, green [0.4, 0.6], 1 hit
    };
    const asOperator = describeRewards(map, hotRows, self, 1, false);
    assert.deepEqual(asOperator, {
      use: { place: 'tanque do reator', answer: 'press', distance: 20 },
      buffs: { ammo: 30, vest: 15 },
      carried: ['sample'],
      reactor: {
        state: 'hot',
        heat: 42.6,
        needle: {
          station: 'tank',
          position: 0.5,
          green: { start: 0.4, end: 0.6 },
          hits: 1,
          hitsNeeded: REACTOR_HITS,
        },
      },
    } satisfies RewardsView);

    // Another player sees heat only, never the operator's needle, carried item, or buffs.
    const bystander = describeRewards(map, hotRows, self, 3, false);
    assert.deepEqual(bystander, { reactor: { state: 'hot', heat: 42.6 } });

    // A zombie never gets USE places, buffs, carried items, or the needle.
    const zombie = describeRewards(map, hotRows, self, 1, true);
    assert.deepEqual(zombie, { reactor: { state: 'hot', heat: 42.6 } });

    const packed = describeBaseState(map, emptyBase, [], self, 1000, noRelative, undefined, undefined, 1, hotRows, false);
    assert.ok(packed && Object.hasOwn(packed, 'rewards'));
  });
});

describe('reactor needle via use tool', () => {
  const { map } = baseMap();
  const places = map.rewards;
  if (!places) throw new Error('base map has no rewards');

  const needleSnap = (phase: number, green = 0.4, hits = 0) => {
    const s = survivorAt(places.tank.x, places.tank.y, places.tank.z);
    return {
      t: 'snap',
      time: 1000,
      ack: 0,
      me: packState(s),
      ps: [[1, s.x, s.y, s.z, 0, 0, RF_ALIVE, WEAPON.RIFLE]],
      ad: [],
      rw: { a: 1, h: [25, 0], i: [[1, 1]], g: [0, 1, hits, green, phase] } satisfies RewardRows,
    };
  };

  it('needleInGreen checks the visible green band', () => {
    assert.equal(needleInGreen({ station: 'tank', player: 1, hits: 0, green: 0.4, phase: 0 }), true);
    assert.equal(needleInGreen({ station: 'tank', player: 1, hits: 0, green: 0.4, phase: Math.PI / 2 }), false);
    assert.equal(needleInGreen({ station: 'tank', player: 1, hits: 0, green: 0.4, phase: -Math.PI / 2 }), false);
    assert.equal(REACTOR_ZONE, 0.2);
  });

  it('refuses green: true when no reactor needle is active for the player', async () => {
    const { session, socket, start } = setupBase();
    await start();
    socket.message({ ...needleSnap(0), rw: { a: 1, h: [25, 0] } });
    const res = await createTools(session).find((t) => t.name === 'use')!.call({ green: true });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /No game of yours to time/);
    session.close();
  });

  it('waits until the needle enters green before sending a single normal USE press, then resolves and releases', async () => {
    const { session, socket, start, tickCmds } = setupBase();
    await start();
    // Needle starts outside [0.4, 0.6] at position 1.0 (phase pi/2).
    socket.message(needleSnap(Math.PI / 2, 0.4, 0));
    const pending = createTools(session).find((t) => t.name === 'use')!.call({ ms: 2000, green: true });
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) === 0), 'does not press outside green');

    // Needle moves into green at position 0.5 (phase 0).
    socket.message(needleSnap(0, 0.4, 0));
    assert.ok(tickCmds().some((c) => (c[1] & BTN.USE) !== 0), 'presses BTN.USE once inside green');

    socket.message({ t: 'ev', e: [{ k: 'reward', ev: { kind: 'reactor-game', target: 1, station: 'tank', phase: 'hit' } }] });
    const res = await pending;
    assert.equal(res.isError, undefined);
    assert.deepEqual(JSON.parse(res.content[0].text), { outcome: 'hit', reason: 'Reactor needle hit at tank' });
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) === 0), 'releases BTN.USE after outcome');
    session.close();
  });

  it('times out without pressing when the needle never enters green', async () => {
    const { session, socket, start, advance, tickCmds } = setupBase();
    await start();
    socket.message(needleSnap(Math.PI / 2, 0.4, 0));
    const pending = session.use(200, true);
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) === 0));
    advance(200);
    assert.deepEqual(await pending, { outcome: 'interrupted', reason: 'The moment to press did not come in time' });
    session.close();
  });

  it('presses immediately if the needle is already in green and reports interruption when the game ends', async () => {
    const { session, socket, start, tickCmds } = setupBase();
    await start();
    socket.message(needleSnap(0, 0.4, 2));
    const pending = session.use(2000, true);
    assert.ok(tickCmds().some((c) => (c[1] & BTN.USE) !== 0));
    socket.message({ ...needleSnap(0), rw: { a: 1, h: [25, 0] } });
    assert.deepEqual(await pending, { outcome: 'interrupted', reason: 'The game ended' });
    session.close();
  });

  it('waits for the lamp of the Escalonador to reach the stirring tube before pressing', async () => {
    const { session, socket, start, tickCmds } = setupBase();
    await start();
    const desk = places.sandbox.console;
    const s = survivorAt(desk.x + 50, desk.y, desk.z);
    const lampSnap = (lamp: number) => ({
      t: 'snap', time: 1000, ack: 0, me: packState(s), ps: [[1, s.x, s.y, s.z, 0, 0, RF_ALIVE, WEAPON.RIFLE]], ad: [],
      rw: { a: 1, q: [0, 1, lamp, 5, 0, 0] } satisfies RewardRows,
    });
    socket.message(lampSnap(4));
    const pending = session.use(2000, true);
    assert.ok(tickCmds().every((c) => (c[1] & BTN.USE) === 0), 'not before the lamp arrives');
    socket.message(lampSnap(5));
    assert.ok(tickCmds().some((c) => (c[1] & BTN.USE) !== 0));
    socket.message({ t: 'ev', e: [{ k: 'reward', ev: { kind: 'sandbox', target: 1, phase: 'hit' } }] });
    assert.deepEqual(await pending, { outcome: 'hit', reason: 'Escalonador hit' });
    session.close();
  });

  it('uses a barracks locker in zumbi and resolves on the armed event', async () => {
    const { session, socket, start, tickCmds } = setupBase(SURVIVOR_TEAM);
    await start();
    const locker = places.lockers[4];
    const s = survivorAt(locker.at.x, locker.at.y, locker.at.z);
    socket.message({
      t: 'snap',
      time: 1000,
      ack: 0,
      me: packState(s),
      ps: [[1, s.x, s.y, s.z, 0, 0, RF_ALIVE, WEAPON.PISTOL]],
      ad: [],
      rw: {},
    });
    const pending = session.use(1000);
    assert.ok(tickCmds().some((c) => (c[1] & BTN.USE) !== 0));
    socket.message({ t: 'ev', e: [{ k: 'reward', ev: { kind: 'armed', target: 1, locker: 4, weapon: locker.weapon } }] });
    assert.deepEqual(await pending, { outcome: 'armed', reason: `Equipped ${weaponDef(locker.weapon).name}` });
    session.close();
  });

  it('does not treat a zombie as eligible for reward USE', async () => {
    const { session, socket, start } = setupBase(ZOMBIE_TEAM);
    await start();
    const locker = places.lockers[4];
    const s = survivorAt(locker.at.x, locker.at.y, locker.at.z);
    socket.message({
      t: 'snap',
      time: 1000,
      ack: 0,
      me: packState(s),
      ps: [[1, s.x, s.y, s.z, 0, 0, RF_ALIVE, WEAPON.HAMMER]],
      ad: [],
      rw: {},
    });
    assert.throws(() => session.use(1000), /No loot bag within reach/);
    session.close();
  });
});

describe('the Sandbox in get_state', () => {
  const { map } = baseMap();
  const desk = map.rewards!.sandbox.console;
  const self = survivorAt(desk.x + 50, desk.y, desk.z);
  const rows = restingRewards(map, { active: true, specimen: 1, sandbox: { kind: 'game', player: 7, lamp: 1, stirring: 1, hits: 2, misses: 1 } });

  it('gives the player of the Escalonador the lamp, the stirring creature and the counts', () => {
    assert.deepEqual(describeRewards(map, rows, self, 7, false)?.sandbox, {
      state: 'game', consoleDistance: 50,
      game: {
        hits: 2, hitsNeeded: 4, misses: 1, missesAllowed: 3,
        stirring: { tube: 1, creature: 'System Bug' }, lamp: { tube: 1, creature: 'System Bug' },
      },
    });
    assert.deepEqual(timedPressFor(map, rows, 7), { kind: 'lamp', due: true });
  });

  it('shows anybody else only that a game is on, and nothing of a sleeping room from another floor', () => {
    assert.deepEqual(describeRewards(map, rows, self, 8, false)?.sandbox, { state: 'game', consoleDistance: 50 });
    assert.equal(timedPressFor(map, rows, 8), null);
    const asleep = restingRewards(map, { active: true });
    assert.equal(describeRewards(map, asleep, survivorAt(0, 0, 0), 7, false)?.sandbox, undefined);
    assert.deepEqual(describeRewards(map, asleep, self, 7, false)?.sandbox, { state: 'asleep', consoleDistance: 50 });
  });
});
