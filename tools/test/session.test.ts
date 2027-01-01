import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, snapToStandable, floorsNear, judgeMoveTo, judgeOtherFloors, MOVE_TO_SNAP_RADIUS_UNITS, MOVE_TO_FLOOR_SLACK_UNITS, type SocketLike, type Clock } from '../mcp/session.ts';
import { NavGrid, type NavNode } from '../../server/src/nav.ts';
import { createTools } from '../mcp/tools.ts';
import type { Log } from '../mcp/log.ts';
import { toolDefinitions } from '../mcp/tools.ts';
import { BUY_AGENT_WEAPONS } from '../mcp/view.ts';
import { LOOT_USE_WINDOW_MS, getMaps, MAX_ARMOR, ZPC_ARMOR_PRICE, effectiveBalance, quoteFactor, PRIMARY_CHOICES, BUY_MENU_WEAPONS, KICK_CLOSE_CODE,SLIDE_MIN_SPEED, SLIDE_STAMINA_COST, STAMINA_MAX, BOMB_DESK_SIZE_UNITS, BOMB_DESK_HEIGHT_UNITS, BOMB_CRATE_SIZE_UNITS, BOMB_CRATE_HEIGHT_UNITS, BTN, PROTOCOL_VERSION, WEAPON, applyCmd, giveWeapon, NO_JAMS, getMap, liftAt, radioLineAt, radioMenuById, packState, CollisionWorld, surfaceOf, TICK_MS, STANCE, dirFromAngles, eyeHeight, createPlayerState, RF_ALIVE, RF_PROTECT, lavaAt, inFootprint, STAND_HEIGHT, PLAYER_RADIUS, weaponDef, type CarrapetaSnapshot, type WeaponId } from '../../shared/src/index.ts';
class Socket implements SocketLike {
  readyState = 1;
  sent: string[] = [];
  listeners = new Map<string, Set<(event: { data?: unknown; reason?: string; code?: number }) => void>>();
  addEventListener(t: string, fn: (event: { data?: unknown; reason?: string; code?: number }) => void) {
    if (!this.listeners.has(t)) this.listeners.set(t, new Set());
    this.listeners.get(t)!.add(fn);
  }
  removeEventListener(t: string, fn: (event: { data?: unknown; reason?: string; code?: number }) => void) {
    this.listeners.get(t)?.delete(fn);
  }
  send(s: string) {
    this.sent.push(s);
  }
  close() {
    this.readyState = 3;
    this.emit('close', {});
  }
  emit(t: string, e: { data?: unknown; reason?: string; code?: number }) {
    for (const fn of this.listeners.get(t) ?? []) fn(e);
  }
  message(m: object) {
    this.emit('message', { data: JSON.stringify(m) });
  }
}
function setup(omniscient = false, autoVote = false, log?: Log) {
  const socket = new Socket();
  const jobs = new Map<ReturnType<typeof setInterval>, () => void>();
  let id = 0;
  let now = 0;
  const clock: Clock = {
    now: () => now,
    setInterval: (fn) => {
      const handle = ++id as unknown as ReturnType<typeof setInterval>;
      jobs.set(handle, fn);
      return handle;
    },
    clearInterval: (id) => {
      jobs.delete(id);
    },
  };
  const session = new GameSession({
    omniscient,
    autoVote,
    log,
    url: 'ws://test',
    origin: 'http://test',
    connect: () => socket,
    clock,
    random: () => 0.5,
  });
  return { session, socket, jobs, advance: (ms: number) => { now += ms; for (const fn of [...jobs.values()]) fn(); } };
}
const noActions = { crouch: false, walk: false, zoom: null, sprint: false, lean: 'off', prone: false };
const args = { name: 'agent', color: 0, primary: WEAPON.RIFLE, outfit: 2, code: 'secret' };
const welcome = {
  t: 'welcome', spectators: [],
  id: 1,
  time: 100,
  roster: [
    [1, 'agent', 0, 0, 0],
    [2, 'enemy', 1, 1, 0],
  ],
  match: { phase: 'live', mode: 'tdm', map: 0, endsAt: 10000, teams: [1, 2], limit: 20 },
  token: '',
  maxPlayers: 10,
};
test('session hello, snapshot layout, event bounds, cadence and closed tools', async () => {
  const { session, socket, jobs } = setup();
  const joined = session.join(args);
  socket.emit('open', {});
  assert.deepEqual(JSON.parse(socket.sent[0]), { t: 'hello', v: PROTOCOL_VERSION, ...args });
  socket.message(welcome);
  await joined;
  const s = createPlayerState();
  s.x = 10;
  s.health = 75;
  s.mag[s.weapon] = 15;
  socket.message({
    t: 'snap',
    time: 200,
    me: packState(s),
    ps: [
      [1, 10, 0, 0, 0, 0, RF_ALIVE, 2],
      [2, 110, 0, 0, 0, 0, RF_ALIVE, 2],
    ],
    ad: [[3, 60, 0, 70, 2, 1]],
  });
  for (let i = 0; i < 30; i++) {
    socket.message({ t: 'ev', e: [{ k: 'kill', by: 2, to: 1, w: 2, hs: 0, streak: 1 }] });
    socket.message({ t: 'chat', id: 2, text: String(i) });
  }
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.equal(state.you.hp, 75);
  assert.equal(state.you.mag, 15);
  assert.deepEqual(state.timeOfDay, { phase: 'day', next: 'afternoon', blend: 0 });
  assert.equal(state.others[0].distance, 100);
  assert.equal(state.others[0].bearingDeg, 90);
  assert.deepEqual(state.airdrops[0], { x: 60, z: 70, weapon: weaponDef(2).name, landed: true, distance: 86, bearingDeg: 144 });
  assert.equal(state.events.length, 20);
  assert.equal(state.events[0].byName, 'enemy');
  assert.equal(state.chat.length, 10);
  assert.equal(JSON.parse(JSON.stringify(session.getState())).events.length, 0);
  for (const fn of jobs.values()) fn();
  const packet = JSON.parse(socket.sent.at(-1)!);
  assert.equal(packet.t, 'in');
  assert.equal(packet.c.length, 2);
  socket.close();
  assert.equal(
    (
      await createTools(session)
        .find((t) => t.name === 'get_state')!
        .call({})
    ).isError,
    true,
  );
  assert.equal(jobs.size, 0);
});
test('session surfaces rejection verbatim and permits retry', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message({ t: 'reject', reason: 'wrong code' });
  await assert.rejects(joined, { message: 'wrong code' });
  assert.equal(
    (
      await createTools(session)
        .find((t) => t.name === 'say')!
        .call({ text: 'hi' })
    ).isError,
    true,
  );
});
test('tool arguments are strict', async () => {
  const { session } = setup();
  const tools = createTools(session);
  for (const [name, args] of [
    ['join', { name: '12345678901234567' }],
    ['join', { color: 12 }],
    ['join', { primary: 'hammer' }],
    ['wait', { ms: Infinity }],
    ['move_to', { x: NaN, z: 0 }],
    ['stop', { extra: true }],
    ['say', { text: '' }],
    ['vote', { option: 1.1 }],
  ] as const) {
    assert.equal((await tools.find((t) => t.name === name)!.call(args)).isError, true, name);
  }
});

test('state exposes podium voting and results only during podium', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const results = [{ id: 1, name: 'agent', color: 0, kills: 3, deaths: 1, hs: 1, best: 3, team: 0, bot: 0 }];
  socket.message({
    t: 'match',
    match: {
      ...welcome.match,
      phase: 'podium',
      results,
      winner: 0,
      next: { map: 0, mode: 'ffa' },
      vote: { options: [{ map: 0, mode: 'ffa' }], counts: [2] },
    },
  });
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.deepEqual(state.results, results);
  assert.equal(state.winner, 0);
  assert.partialDeepStrictEqual(state.vote, { options: [{ index: 0, mode: 'ffa' }], counts: [2] });
  assert.equal(typeof state.vote.options[0].map, 'string');
  socket.message({ t: 'match', match: welcome.match });
  assert.equal(Object.hasOwn(session.getState(), 'vote'), false);
  session.close();
});

test('state reports ended attacks and emits an intent event only once', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const snap = {
    t: 'snap',
    time: 200,
    me: packState(createPlayerState()),
    ps: [[2, 100, 0, 0, 0, 0, RF_ALIVE, 2]],
    ad: [],
  };
  socket.message(snap);
  session.setIntent({ kind: 'attack', targetId: 2 });
  socket.message({ ...snap, ps: [] });
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.deepEqual(state.you.intent, { kind: 'attack', targetId: 2, ended: true });
  assert.equal(state.events.filter((e: { k: string }) => e.k === 'intent').length, 1);
  socket.message({ ...snap, ps: [] });
  assert.deepEqual(JSON.parse(JSON.stringify(session.getState())).events, []);
  session.close();
});

test('an attack on a target nobody can hurt ends with an intent event once the brain gives up', async () => {
  const { session, socket, advance } = setup(true);
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const self = createPlayerState();
  Object.assign(self, { x: -300, y: 0, z: 0, health: 100, dropping: false });
  const snap = (time: number) => socket.message({
    t: 'snap', time, me: packState(self), ps: [[2, 300, 0, 0, 0, 0, RF_ALIVE | RF_PROTECT, 2]], ad: [],
  });
  snap(200);
  session.setIntent({ kind: 'attack', targetId: 2 });
  advance(50);
  snap(300);
  assert.equal(JSON.parse(JSON.stringify(session.getState())).you.intent.ended, undefined, 'the grace has not run out');
  for (let i = 0; i < 200; i++) advance(50);
  snap(400);
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.deepEqual(state.you.intent, { kind: 'attack', targetId: 2, ended: true });
  const events = state.events.filter((e: { k: string }) => e.k === 'intent');
  assert.equal(events.length, 1);
  assert.match(events[0].reason, /cannot be hurt/);
  session.close();
});

test('fair session hides enemies, exposes memory and ends attacks when perception is lost', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const self = createPlayerState();
  Object.assign(self, { x: -300, y: 0, z: -600, health: 100, dropping: false });
  const snap = (time: number, z: number) => {
    self.z = z;
    socket.message({
      t: 'snap', time, me: packState(self),
      ps: [[2, 300, 0, z, 0, 0, RF_ALIVE, 2]], ad: [],
    });
  };
  snap(200, -600);
  session.setIntent({ kind: 'attack', targetId: 2 });
  snap(300, 0);
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.equal(state.perception, 'line-of-sight');
  assert.deepEqual(state.others, []);
  assert.deepEqual(state.lastSeen, [{ id: 2, name: 'enemy', pos: [300, 0, -600], secondsAgo: 0.1 }]);
  assert.ok(state.you.intent.ended);
  assert.equal(state.events[0].reason, 'Target out of sight');
  const attack = createTools(session).find((tool) => tool.name === 'attack')!;
  const response = await attack.call({ target_id: 2 });
  assert.equal(response.isError, true);
  assert.match(response.content[0].text, /lastSeen.*move_to/);
  session.close();
});

test('omniscient session exposes enemies behind walls and labels the mode', async () => {
  const { session, socket } = setup(true);
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const self = createPlayerState();
  Object.assign(self, { x: -300, y: 0, z: 0, health: 100, dropping: false });
  socket.message({
    t: 'snap', time: 200, me: packState(self),
    ps: [[2, 300, 0, 0, 0, 0, RF_ALIVE, 2]], ad: [],
  });
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.equal(state.perception, 'omniscient');
  assert.equal(state.others[0].id, 2);
  session.setIntent({ kind: 'attack', targetId: 2 });
  session.close();
});

async function playing(weapon: WeaponId = WEAPON.SNIPER, onGround = true) {
  const ctx = setup();
  const joined = ctx.session.join(args);
  ctx.socket.message(welcome);
  await joined;
  const live = (w: WeaponId = weapon, ground = onGround, dropping = false, state: Partial<ReturnType<typeof createPlayerState>> = {}, ack = 0) => {
    const s = createPlayerState();
    s.dropping = dropping;
    s.health = 100;
    s.weapon = w;
    s.onGround = ground;
    Object.assign(s, state);
    ctx.socket.message({ t: 'snap', time: 200, ack, me: packState(s), ps: [[1, 0, 0, 0, 0, 0, RF_ALIVE, w]], ad: [] });
  };
  live();
  const call = (name: string, a: object = {}) => createTools(ctx.session).find((t) => t.name === name)!.call(a);
  const tickButtons = () => {
    for (const fn of ctx.jobs.values()) fn();
    return (JSON.parse(ctx.socket.sent.at(-1)!).c as number[][]).map((c) => c[1]);
  };
  return { ...ctx, live, call, tickButtons };
}

test('crouch latches DUCK on every cmd while idle and can be released', async () => {
  const { call, tickButtons, session } = await playing();
  assert.equal((await call('crouch', { on: true })).isError, undefined);
  assert.ok(tickButtons().every((b) => b & BTN.DUCK));
  assert.ok(tickButtons().every((b) => b & BTN.DUCK));
  await call('crouch', { on: false });
  assert.ok(tickButtons().every((b) => !(b & (BTN.DUCK | BTN.WALK))));
  session.close();
});

test('jump sends exactly one JUMP on the ground and errors in the air', async () => {
  const ground = await playing(WEAPON.RIFLE, true);
  assert.equal((await ground.call('jump')).isError, undefined);
  assert.equal(ground.tickButtons().filter((b) => b & BTN.JUMP).length, 1);
  assert.equal(ground.tickButtons().filter((b) => b & BTN.JUMP).length, 0);
  ground.session.close();
  const air = await playing(WEAPON.RIFLE, false);
  const res = await air.call('jump');
  assert.equal(res.isError, true);
  assert.match(JSON.stringify(res), /Not on the ground/);
  assert.equal(air.tickButtons().filter((b) => b & BTN.JUMP).length, 0);
  air.session.close();
});

test('zoom scopes the AWP with one ATTACK2 and rejects weapons without a scope or bad levels', async () => {
  const awp = await playing(WEAPON.SNIPER);
  assert.equal((await awp.call('zoom', { level: 1 })).isError, undefined);
  assert.equal(awp.tickButtons().filter((b) => b & BTN.ATTACK2).length, 1);
  assert.equal((await awp.call('zoom', { level: 3 })).isError, true);
  awp.session.close();
  const hammer = await playing(WEAPON.HAMMER);
  const res = await hammer.call('zoom', { level: 1 });
  assert.equal(res.isError, true);
  assert.match(JSON.stringify(res), /Weapon has no scope/);
  hammer.session.close();
});

test('a server weapon swap clamps the Scout scope request to the AUG, which has one level, and does not cycle', async (t) => {
  const { session, socket } = await playing(WEAPON.ULLR);
  t.after(() => session.close());
  const overlay = session['actions'];
  const world = new CollisionWorld(getMap(0));
  const self = createPlayerState();
  giveWeapon(self, WEAPON.ULLR);
  self.deploy = 0;

  let seq = 0;
  const snapshot = () => socket.message({
    t: 'snap', time: 200 + seq * TICK_MS, ack: seq, me: packState(self), ps: [], ad: [],
  });
  const step = () => {
    const input = { seq: ++seq, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: 0 };
    applyCmd(world, self, overlay.apply(input, self), 1, NO_JAMS);
    if (seq % 2 === 0) snapshot();
  };

  snapshot();
  session.setZoom(2);
  for (let i = 0; i < 4; i++) step();
  assert.equal(self.zoom, 2);

  giveWeapon(self, WEAPON.VIDAR);
  self.deploy = 0;
  snapshot();
  const levels: number[] = [];
  for (let i = 0; i < 4; i++) {
    step();
    levels.push(self.zoom);
  }
  assert.deepEqual(levels, [1, 1, 1, 1]);
  assert.equal(JSON.parse(JSON.stringify(session.getState())).you.actions.zoom, 1);
});

test('crouch, walk and zoom reset when the player dies, even if no tick ran in between', async () => {
  const { call, live, socket, tickButtons, session } = await playing();
  await call('crouch', { on: true });
  await call('walk', { on: true });
  await call('zoom', { level: 1 });
  socket.message({ t: 'snap', time: 300, me: null, ps: [], ad: [] });
  live();
  assert.ok(tickButtons().every((b) => !(b & (BTN.DUCK | BTN.WALK))));
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.deepEqual(state.you.actions, noActions);
  session.close();
});

test('crouch, walk and zoom reset on a respawn of a player who never died (match start)', async () => {
  const { call, live, tickButtons, session } = await playing();
  await call('crouch', { on: true });
  await call('walk', { on: true });
  await call('zoom', { level: 1 });
  live(WEAPON.SNIPER, false, true); // spawn(): alive again, skydiving
  assert.ok(tickButtons().every((b) => !(b & (BTN.DUCK | BTN.WALK))));
  assert.deepEqual(JSON.parse(JSON.stringify(session.getState())).you.actions, noActions);
  session.close();
});

test('latched actions and pending requests reset when the map changes', async () => {
  const { call, socket, tickButtons, session } = await playing();
  await call('crouch', { on: true });
  await call('walk', { on: true });
  await call('zoom', { level: 1 });
  await call('jump');
  await call('reload');
  await call('switch_weapon', { slot: 'hammer' });
  socket.message({ t: 'match', match: { ...welcome.match, map: 1 } });
  assert.deepEqual(JSON.parse(JSON.stringify(session.getState())).you.actions, noActions);
  const buttons = tickButtons();
  assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [0, 0]);
  assert.ok(buttons.every((b) => !(b & (BTN.DUCK | BTN.WALK | BTN.JUMP | BTN.ATTACK2 | BTN.RELOAD))));
  session.close();
});

test('zoom 0 also rejects the hammer without setting a request', async () => {
  const { call, session } = await playing(WEAPON.HAMMER);
  assert.equal((await call('zoom', { level: 0 })).isError, true);
  assert.equal(JSON.parse(JSON.stringify(session.getState())).you.actions.zoom, null);
  session.close();
});

test('ADS zoom reports effective snapshot aim separately from its held request', async () => {
  const { call, live, session, tickButtons } = await playing(WEAPON.RIFLE);
  const you = () => JSON.parse(JSON.stringify(session.getState())).you;
  assert.equal((await call('zoom', { level: 2 })).isError, true);
  assert.equal((await call('zoom', { level: 1 })).isError, undefined);
  const sprint = await call('sprint', { on: true });
  assert.deepEqual(JSON.parse(sprint.content[0].text).blockedBy, ['zoom']);
  assert.partialDeepStrictEqual(you(), { aiming: false, zoom: 0, maxZoom: 1 });
  assert.equal(you().actions.zoom, 1);
  assert.ok(tickButtons().every((b) => b & BTN.ATTACK2));
  live(WEAPON.RIFLE, true, false, { aiming: true });
  assert.partialDeepStrictEqual(you(), { aiming: true, zoom: 1, maxZoom: 1 });
  live(WEAPON.RIFLE, true, false, { reload: 5 });
  assert.partialDeepStrictEqual(you(), { aiming: false, zoom: 0, maxZoom: 1 });
  assert.equal(you().actions.zoom, 1);
  assert.ok(tickButtons().every((b) => b & BTN.ATTACK2));
  await call('zoom', { level: 0 });
  assert.ok(tickButtons().every((b) => !(b & BTN.ATTACK2)));
  session.close();
});

test('an authoritative weapon change clears ADS and preserves the AWP manual level', async () => {
  const { call, live, session, tickButtons } = await playing();
  const requestedZoom = () => JSON.parse(JSON.stringify(session.getState())).you.actions.zoom;
  await call('zoom', { level: 1 });
  live(WEAPON.PISTOL);
  assert.equal(requestedZoom(), null);
  assert.ok(tickButtons().every((b) => !(b & BTN.ATTACK2)));
  await call('zoom', { level: 1 });
  live(WEAPON.LMG);
  assert.equal(requestedZoom(), null);
  assert.ok(tickButtons().every((b) => !(b & BTN.ATTACK2)));
  live(WEAPON.SNIPER);
  assert.equal(requestedZoom(), 1);
  session.close();
});

test('ADS clears on death, on a living respawn and on leave', async () => {
  const { call, live, socket, tickButtons, session } = await playing(WEAPON.RIFLE);
  await call('zoom', { level: 1 });
  socket.message({ t: 'snap', time: 300, me: null, ps: [], ad: [] });
  live();
  assert.ok(tickButtons().every((b) => !(b & BTN.ATTACK2)));
  await call('zoom', { level: 1 });
  live(WEAPON.RIFLE, false, true);
  live();
  assert.ok(tickButtons().every((b) => !(b & BTN.ATTACK2)));
  await call('zoom', { level: 1 });
  session.close();
  const joined = session.join(args);
  socket.readyState = 1;
  socket.message(welcome);
  await joined;
  live();
  assert.ok(tickButtons().every((b) => !(b & BTN.ATTACK2)));
  session.close();
});

test('zoom waits for the server ack of its scope press before pressing again', async () => {
  const { call, socket, tickButtons, session } = await playing(WEAPON.SNIPER);
  await call('zoom', { level: 1 });
  assert.equal(tickButtons().filter((b) => b & BTN.ATTACK2).length, 1);
  for (let i = 0; i < 20; i++) assert.equal(tickButtons().filter((b) => b & BTN.ATTACK2).length, 0);
  const s = createPlayerState();
  s.health = 100;
  s.weapon = WEAPON.SNIPER;
  s.onGround = true;
  // ack 2: the two cmds of the first tick were processed, so the press is reflected
  socket.message({ t: 'snap', time: 400, ack: 2, me: packState(s), ps: [[1, 0, 0, 0, 0, 0, RF_ALIVE, WEAPON.SNIPER]], ad: [] });
  assert.equal(tickButtons().filter((b) => b & BTN.ATTACK2).length, 1);
  session.close();
});

test('actions need a living player snapshot', async () => {
  const { session, socket, call } = await playing();
  socket.message({ t: 'snap', time: 300, me: null, ps: [], ad: [] });
  for (const [name, a] of [
    ['jump', {}], ['crouch', { on: true }], ['zoom', { level: 1 }],
    ['walk', { on: true }], ['reload', {}], ['switch_weapon', { slot: 'pistol' }],
  ] as const) {
    assert.equal((await call(name, a)).isError, true, name);
  }
  session.close();
});

test('get_state reports ducked, onGround, zoom, maxZoom and the requested actions', async () => {
  const awp = await playing(WEAPON.SNIPER);
  await awp.call('crouch', { on: true });
  await awp.call('walk', { on: true });
  await awp.call('zoom', { level: 2 });
  const you = JSON.parse(JSON.stringify(awp.session.getState())).you;
  assert.partialDeepStrictEqual(you, {
    onGround: true, ducked: false, stance: 'stand', sprinting: false, sliding: false, stamina: 1, lean: 0, zoom: 0, maxZoom: 2,
    actions: { ...noActions, crouch: true, walk: true, zoom: 2 },
    slots: {
      primary: weaponDef(WEAPON.RIFLE).name,
      secondary: weaponDef(WEAPON.PISTOL).name,
      pistol: weaponDef(WEAPON.PISTOL).name,
      hammer: weaponDef(WEAPON.HAMMER).name,
      last: weaponDef(createPlayerState().lastWeapon).name,
    },
  });
  awp.session.close();
  const rifle = await playing(WEAPON.RIFLE);
  assert.equal(JSON.parse(JSON.stringify(rifle.session.getState())).you.maxZoom, 1);
  rifle.session.close();
});

test('auto-vote votes once per podium and permits manual changes', async () => {
  const { session, socket, jobs } = setup(false, true);
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const vote = { options: [{ map: 0, mode: 'ffa' }, { map: 1, mode: 'tdm' }, { map: 1, mode: 'ffa' }], counts: [0, 0, 0] };
  const votes = () => socket.sent.map((raw) => JSON.parse(raw)).filter((m) => m.t === 'vote');
  socket.message({ t: 'match', match: { ...welcome.match, vote } });
  assert.deepEqual(votes(), []);
  const podium = { ...welcome.match, phase: 'podium', vote };
  socket.message({ t: 'match', match: podium });
  for (const fn of jobs.values()) fn();
  assert.deepEqual(votes(), [{ t: 'vote', option: 1 }]);
  socket.message({ t: 'match', match: podium });
  assert.deepEqual(votes(), [{ t: 'vote', option: 1 }]);
  const response = await createTools(session).find((tool) => tool.name === 'vote')!.call({ option: 0 });
  assert.equal(response.isError, undefined);
  assert.deepEqual(votes(), [{ t: 'vote', option: 1 }, { t: 'vote', option: 0 }]);
  socket.message({ t: 'match', match: welcome.match });
  socket.message({ t: 'match', match: podium });
  assert.equal(votes().length, 3);
  assert.deepEqual(votes().at(-1), { t: 'vote', option: 1 });
  session.close();
});

test('every vote the agent casts is logged, automatic or by the tool', async () => {
  const lines: string[] = [];
  const { session, socket, jobs } = setup(false, true, (...a) => lines.push(a.join(' ')));
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const vote = { options: [{ map: 0, mode: 'ffa' }, { map: 1, mode: 'tdm' }, { map: 1, mode: 'ffa' }], counts: [0, 0, 0] };
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'podium', vote } });
  for (const fn of jobs.values()) fn();
  await createTools(session).find((tool) => tool.name === 'vote')!.call({ option: 0 });
  assert.deepEqual(lines.filter((line) => line.startsWith('vote')), ['vote option=1 map=1 mode=tdm', 'vote option=0 map=0 mode=ffa']);
  session.close();
});

test('auto-vote is off by default', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'podium', vote: { options: [{ map: 0, mode: 'ffa' }], counts: [0] } } });
  assert.deepEqual(socket.sent.map((raw) => JSON.parse(raw)).filter((m) => m.t === 'vote'), []);
  session.close();
});

test('auto-vote skips podiums without vote options', async () => {
  const { session, socket } = setup(false, true);
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'podium' } });
  socket.message({ t: 'match', match: welcome.match });
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'podium', vote: { options: [], counts: [] } } });
  assert.deepEqual(socket.sent.map((raw) => JSON.parse(raw)).filter((m) => m.t === 'vote'), []);
  session.close();
});

test('walk latches WALK on both commands while idle and releases on off', async () => {
  const { call, tickButtons, session } = await playing();
  assert.equal((await call('walk', { on: true })).isError, undefined);
  assert.ok(tickButtons().every((b) => b & BTN.WALK));
  assert.ok(tickButtons().every((b) => b & BTN.WALK));
  await call('walk', { on: false });
  assert.ok(tickButtons().every((b) => !(b & BTN.WALK)));
  assert.equal((await call('walk', { on: 'true' })).isError, true);
  assert.equal((await call('walk')).isError, true);
  session.close();
});

test('sprint latches SPRINT on both commands while idle, releases, echoes blockedBy and is strict', async () => {
  const { call, tickButtons, session } = await playing();
  const on = await call('sprint', { on: true });
  assert.equal(on.isError, undefined);
  assert.partialDeepStrictEqual(JSON.parse(on.content[0].text), { sprint: true, blockedBy: [] });
  assert.ok(tickButtons().every((b) => b & BTN.SPRINT));
  assert.ok(tickButtons().every((b) => b & BTN.SPRINT));
  await call('walk', { on: true });
  assert.deepEqual(JSON.parse((await call('sprint', { on: true })).content[0].text).blockedBy, ['walk']);
  await call('walk', { on: false });
  await call('sprint', { on: false });
  assert.ok(tickButtons().every((b) => !(b & BTN.SPRINT)));
  assert.equal((await call('sprint', { on: 'true' })).isError, true);
  assert.equal((await call('sprint')).isError, true);
  assert.equal((await call('sprint', { on: true, extra: 1 })).isError, true);
  session.close();
});

test('lean latches the chosen side on both commands and rejects anything else', async () => {
  const { call, tickButtons, session } = await playing();
  for (const [side, bit] of [['left', BTN.LEAN_LEFT], ['right', BTN.LEAN_RIGHT]] as const) {
    assert.equal((await call('lean', { side })).isError, undefined, side);
    assert.ok(tickButtons().every((b) => (b & (BTN.LEAN_LEFT | BTN.LEAN_RIGHT)) === bit), side);
  }
  assert.equal(JSON.parse((await call('lean', { side: 'off' })).content[0].text).lean, 'off');
  assert.ok(tickButtons().every((b) => !(b & (BTN.LEAN_LEFT | BTN.LEAN_RIGHT))));
  for (const bad of [{ side: 'up' }, { side: 'Left' }, { side: 1 }, { side: null }, {}, { side: 'left', on: true }]) {
    assert.equal((await call('lean', bad)).isError, true, JSON.stringify(bad));
  }
  session.close();
});

test('prone latches PRONE, refuses a jump while lying and resets with the rest', async () => {
  const { call, live, tickButtons, session, socket } = await playing(WEAPON.RIFLE);
  assert.equal((await call('prone', { on: true })).isError, undefined);
  assert.ok(tickButtons().every((b) => b & BTN.PRONE));
  assert.equal((await call('prone', { on: 1 })).isError, true);
  const lying = createPlayerState();
  Object.assign(lying, { health: 100, weapon: WEAPON.RIFLE, onGround: true, stance: STANCE.PRONE });
  socket.message({ t: 'snap', time: 300, ack: 0, me: packState(lying), ps: [[1, 0, 0, 0, 0, 0, RF_ALIVE, WEAPON.RIFLE]], ad: [] });
  const jump = await call('jump');
  assert.equal(jump.isError, true);
  assert.match(JSON.stringify(jump), /prone/);
  await call('sprint', { on: true });
  await call('lean', { side: 'right' });
  socket.message({ t: 'snap', time: 400, me: null, ps: [], ad: [] });
  live();
  assert.ok(tickButtons().every((b) => !(b & (BTN.PRONE | BTN.SPRINT | BTN.LEAN_RIGHT))));
  assert.deepEqual(JSON.parse(JSON.stringify(session.getState())).you.actions, noActions);
  session.close();
});

/** A snapshot of the agent sprinting (or not), as the server would send it. */
function sprintSnapshot(ctx: Awaited<ReturnType<typeof playing>>, patch: Partial<ReturnType<typeof createPlayerState>> = {}) {
  const s = createPlayerState();
  Object.assign(s, { health: 100, weapon: WEAPON.RIFLE, onGround: true, sprinting: true, vx: SLIDE_MIN_SPEED + 60, stamina: STAMINA_MAX }, patch);
  ctx.socket.message({ t: 'snap', time: 300, ack: 0, me: packState(s), ps: [[1, 0, 0, 0, 0, 0, RF_ALIVE, WEAPON.RIFLE]], ad: [] });
}
const slideResult = async (ctx: Awaited<ReturnType<typeof playing>>) => JSON.parse((await ctx.call('slide')).content[0].text);
const duckPresses = (ctx: Awaited<ReturnType<typeof playing>>) => ctx.tickButtons().filter((b) => b & BTN.DUCK).length;

test('slide presses DUCK for one command when the snapshot shows a sprint, and says so', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  sprintSnapshot(ctx);
  const res = await slideResult(ctx);
  assert.partialDeepStrictEqual(res, { requested: true, sprinting: true, speed: SLIDE_MIN_SPEED + 60, stamina: 1 });
  assert.equal(duckPresses(ctx), 1);
  assert.equal(duckPresses(ctx), 0);
  ctx.session.close();
});

test('slide reports why it cannot start and presses nothing', async () => {
  const cases: [string, Partial<ReturnType<typeof createPlayerState>>, RegExp][] = [
    ['not sprinting', { sprinting: false }, /Not sprinting/],
    ['too slow', { vx: SLIDE_MIN_SPEED - 40 }, /Too slow/],
    ['tired', { stamina: SLIDE_STAMINA_COST - 1 }, /Not enough stamina/],
    ['airborne', { onGround: false }, /Not on the ground/],
    ['already sliding', { slide: 10 }, /Already sliding/],
  ];
  for (const [name, patch, reason] of cases) {
    const ctx = await playing(WEAPON.RIFLE);
    sprintSnapshot(ctx, patch);
    const res = await slideResult(ctx);
    assert.equal(res.requested, false, name);
    assert.match(res.reason, reason, name);
    assert.equal(duckPresses(ctx), 0, name);
    ctx.session.close();
  }
});

test('a latched crouch hides the slide press, so slide says to release it first', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  sprintSnapshot(ctx);
  await ctx.call('crouch', { on: true });
  const res = await slideResult(ctx);
  assert.equal(res.requested, false);
  assert.match(res.reason, /crouch\(false\)/);
  await ctx.call('crouch', { on: false });
  assert.equal((await slideResult(ctx)).requested, true);
  ctx.session.close();
});

test('a slide request is dropped when the next snapshot shows the sprint ended, and needs a living player', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  sprintSnapshot(ctx);
  assert.equal((await slideResult(ctx)).requested, true);
  sprintSnapshot(ctx, { sprinting: false });
  assert.equal(duckPresses(ctx), 0);
  ctx.socket.message({ t: 'snap', time: 500, me: null, ps: [], ad: [] });
  assert.equal((await ctx.call('slide')).isError, true);
  for (const [name, a] of [['sprint', { on: true }], ['lean', { side: 'left' }], ['prone', { on: true }]] as const) {
    assert.equal((await ctx.call(name, a)).isError, true, name);
  }
  ctx.session.close();
});

test('get_state reports winded and the sprint, lean and prone requests', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  await ctx.call('sprint', { on: true });
  await ctx.call('lean', { side: 'left' });
  sprintSnapshot(ctx, { winded: true, stamina: 0, lean: -0.5 });
  const you = JSON.parse(JSON.stringify(ctx.session.getState())).you;
  assert.partialDeepStrictEqual(you, {
    sprinting: true, winded: true, stamina: 0, lean: -0.5,
    actions: { ...noActions, sprint: true, lean: 'left' },
  });
  ctx.session.close();
});

test('reload pulses exactly once across a tick and rejects the hammer', async () => {
  const rifle = await playing(WEAPON.RIFLE);
  assert.equal((await rifle.call('reload')).isError, undefined);
  assert.equal(rifle.tickButtons().filter((b) => b & BTN.RELOAD).length, 1);
  assert.equal(rifle.tickButtons().filter((b) => b & BTN.RELOAD).length, 0);
  rifle.session.close();
  const hammer = await playing(WEAPON.HAMMER);
  const response = await hammer.call('reload');
  assert.equal(response.isError, true);
  assert.match(JSON.stringify(response), /Weapon cannot reload/);
  assert.ok(hammer.tickButtons().every((b) => !(b & BTN.RELOAD)));
  hammer.session.close();
});

test('switch_weapon maps every slot to one command and returns its weapon name', async () => {
  for (const [slot, request, target] of [
    ['primary', 1, WEAPON.RIFLE],
    ['pistol', 2, WEAPON.PISTOL],
    ['secondary', 2, WEAPON.PISTOL],
    ['hammer', 3, WEAPON.HAMMER],
    ['last', 4, createPlayerState().lastWeapon],
  ] as const) {
    const { call, tickButtons, socket, session } = await playing(WEAPON.SNIPER);
    const response = await call('switch_weapon', { slot });
    assert.equal(response.isError, undefined, slot);
    assert.partialDeepStrictEqual(JSON.parse(response.content[0].text), {
      ...noActions, weapon: weaponDef(target).name,
    });
    tickButtons();
    assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [request, 0], slot);
    tickButtons();
    assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [0, 0], slot);
    session.close();
  }
});

test('switch_weapon queues held slots and rejects unknown slots', async () => {
  for (const [slot, weapon] of [
    ['primary', WEAPON.RIFLE], ['pistol', WEAPON.PISTOL], ['hammer', WEAPON.HAMMER],
  ] as const) {
    const { call, tickButtons, socket, session } = await playing(weapon);
    assert.equal((await call('switch_weapon', { slot })).isError, undefined);
    tickButtons();
    assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [{ primary: 1, pistol: 2, hammer: 3 }[slot], 0]);
    const response = await call('switch_weapon', { slot: 'unknown' });
    assert.equal(response.isError, true);
    assert.match(JSON.stringify(response), /Invalid slot/);
    assert.equal((await call('switch_weapon', { slot: 'toString' })).isError, true);
    assert.equal((await call('switch_weapon')).isError, true);
    session.close();
  }
});

test('death clears pending reload and weapon requests before the next tick', async () => {
  const { call, live, socket, tickButtons, session } = await playing();
  await call('reload');
  await call('switch_weapon', { slot: 'hammer' });
  const dead = createPlayerState();
  dead.health = 0;
  socket.message({ t: 'snap', time: 300, me: packState(dead), ps: [], ad: [] });
  assert.equal((await call('reload')).isError, true);
  assert.equal((await call('switch_weapon', { slot: 'hammer' })).isError, true);
  live();
  assert.ok(tickButtons().every((b) => !(b & BTN.RELOAD)));
  assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [0, 0]);
  session.close();
});


test('weapon slots report and request the primary and last weapons from the snapshot', async () => {
  const { call, socket, tickButtons, session } = await playing();
  const self = createPlayerState();
  Object.assign(self, { health: 100, weapon: WEAPON.HAMMER, primary: WEAPON.SNIPER, lastWeapon: WEAPON.PISTOL });
  socket.message({ t: 'snap', time: 300, ack: 0, me: packState(self), ps: [], ad: [] });
  assert.partialDeepStrictEqual(session.getState(), {
    you: { slots: { primary: weaponDef(WEAPON.SNIPER).name, last: weaponDef(WEAPON.PISTOL).name } },
  });
  for (const [slot, request, target] of [['primary', 1, WEAPON.SNIPER], ['last', 4, WEAPON.PISTOL]] as const) {
    const response = await call('switch_weapon', { slot });
    assert.equal(response.isError, undefined);
    assert.partialDeepStrictEqual(JSON.parse(response.content[0].text), { weapon: weaponDef(target).name });
    tickButtons();
    assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [request, 0]);
  }
  session.close();
});

test('switch_weapon queues primary after pistol before a new snapshot', async () => {
  const { call, socket, tickButtons, session } = await playing(WEAPON.RIFLE);
  await call('switch_weapon', { slot: 'pistol' });
  tickButtons();
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!).c.map((c: number[]) => c[4]), [2, 0]);
  await call('switch_weapon', { slot: 'primary' });
  tickButtons();
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!).c.map((c: number[]) => c[4]), [1, 0]);
  session.close();
});

test('switch_weapon rejects a replaced primary as last and reports null', async () => {
  const { call, socket, session } = await playing();
  const self = createPlayerState();
  Object.assign(self, { weapon: WEAPON.SNIPER, primary: WEAPON.SNIPER, lastWeapon: WEAPON.RIFLE });
  socket.message({ t: 'snap', time: 300, ack: 0, me: packState(self), ps: [], ad: [] });
  const response = await call('switch_weapon', { slot: 'last' });
  assert.equal(response.isError, true);
  assert.match(response.content[0].text, /No previous weapon/);
  assert.partialDeepStrictEqual(session.getState(), { you: { slots: { last: null } } });
  session.close();
});

test('CTF view reports flags, capture totals and named flag events', async () => {
  const { session, socket } = setup();
  const joining = session.join(args);
  socket.emit('open', {});
  socket.message({ ...welcome, match: { ...welcome.match, mode: 'ctf', teams: [2, 1] } });
  await joining;
  const self = createPlayerState();
  socket.message({ t: 'snap', time: 300, ack: 0, me: packState(self), ps: [], ad: [], fl: [[0, -1, 0, 0, -100, 0], [1, 1, 0, 0, 0, 0]] });
  socket.message({ t: 'ev', e: [{ k: 'flag', what: 'take', team: 1, by: 1 }] });
  const view = session.getState() as { score: { teams: number[] }; flags: unknown[]; events: unknown[] };
  assert.deepEqual(view.score.teams, [2, 1]);
  assert.deepEqual(view.flags[0], { team: 0, state: 'at_base', carrierId: null, carrierName: null, pos: [0, 0, -100], floor: null, distance: 100, bearingDeg: -0 });
  assert.partialDeepStrictEqual(view.flags[1], { state: 'carried', carrierId: 1, carrierName: 'agent', distance: 0 });
  assert.partialDeepStrictEqual(view.events, [{ k: 'flag', what: 'take', team: 1, by: 1, byName: 'agent' }]);
  socket.message({ t: 'snap', time: 400, ack: 0, me: packState(self), ps: [], ad: [], fl: [[2, -1, 100, 0, 0, 5000], [0, -1, 0, 0, 100, 0]] });
  const dropped = session.getState() as { flags: unknown[]; events: unknown[] };
  assert.partialDeepStrictEqual(dropped.flags[0], { state: 'dropped', carrierId: null, carrierName: null, distance: 100, bearingDeg: 90 });
  assert.deepEqual(dropped.events, []);
  session.close();
});

test('CTF snapshots and delivery events report the current destination and its floor', async () => {
  const { session, socket } = setup();
  const joining = session.join(args);
  socket.emit('open', {});
  const match = { ...welcome.match, phase: 'live', map: 2, mode: 'ctf', teams: [0, 0] };
  socket.message({ ...welcome, match });
  await joining;
  const map = getMap(match.map);
  const first = map.deliveries.findIndex(spot => spot.y === 384);
  const second = map.deliveries.findIndex(spot => spot.y === 0);
  socket.message({ t: 'snap', time: 300, ack: 0, me: null, ps: [], ad: [], fl: [], dl: first });
  assert.partialDeepStrictEqual(session.getState(), { ctf: { delivery: { ...map.deliveries[first], floor: 'Mirante' } } });
  socket.message({ t: 'ev', e: [{ k: 'delivery', index: second }] });
  assert.partialDeepStrictEqual(session.getState(), { ctf: { delivery: { ...map.deliveries[second], floor: 'térreo' } } });
  socket.message({ t: 'match', match: { ...match, mode: 'tdm' } });
  assert.partialDeepStrictEqual(session.getState(), { ctf: null });
  session.close();
});

test('CTF flags name the floor they rest on, so a backpack on the Mirante reads as the Mirante', async () => {
  const { session, socket } = setup();
  const joining = session.join(args);
  socket.emit('open', {});
  socket.message({ ...welcome, match: { ...welcome.match, map: 2, mode: 'ctf', teams: [0, 0] } });
  await joining;
  const self = createPlayerState();
  socket.message({ t: 'snap', time: 300, ack: 0, me: packState(self), ps: [], ad: [], fl: [[0, -1, -1090, 384, -1020, 0], [2, -1, 1000, 0, 480, 5000]] });
  const view = session.getState() as { flags: { floor: string | null }[] };
  assert.equal(view.flags[0].floor, 'Mirante');
  assert.equal(view.flags[1].floor, 'térreo');
  session.close();
});

test('sprays decode names, cap oldest, persist across respawns and clear with a new match/map', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.emit('open', {});
  socket.message(welcome);
  await joined;
  const state = () => session.requirePlaying().view;
  const spray = (id = 2, x = 0) => socket.message({ t: 'ev', e: [{ k: 'spray', id, p: [x, 64, -100], n: [0, 0, 1], r: 0 }] });
  assert.equal(JSON.parse(JSON.stringify(session.getState())).scene, null);
  spray();
  assert.deepEqual(state().sprays, [{ id: 2, by: 'enemy', x: 0, y: 64, z: -100, nx: 0, ny: 0, nz: 1 }]);
  const self = createPlayerState();
  self.dropping = false;
  socket.message({ t: 'snap', time: 200, ack: 0, me: packState(self), ps: [], ad: [] });
  assert.deepEqual(JSON.parse(JSON.stringify(session.getState())).scene.sprays,
    [{ by: 'enemy', pos: [0, 64, -100], normal: [0, 0, 1], distance: 100, bearingDeg: 0 }]);
  socket.message({ t: 'snap', time: 300, ack: 0, me: null, ps: [], ad: [] });
  self.dropping = true;
  socket.message({ t: 'snap', time: 400, ack: 0, me: packState(self), ps: [], ad: [] });
  assert.equal(state().sprays.length, 1);
  for (let i = 1; i <= 65; i++) spray(99, i);
  assert.equal(state().sprays.length, 64);
  assert.equal(state().sprays[0].x, 2);
  assert.equal(state().sprays.at(-1)?.by, '99');
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'podium' } });
  assert.equal(state().sprays.length, 64);
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'warmup' } });
  assert.deepEqual(state().sprays, []);
  spray();
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'warmup', map: 1 } });
  assert.deepEqual(state().sprays, []);
  spray();
  socket.message({ t: 'match', match: { ...welcome.match, phase: 'live', map: 1 } });
  assert.deepEqual(state().sprays, []);
  session.close();
});

test('a rainbow spray is marked rainbow for agents, a plain one is not', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.emit('open', {});
  socket.message(welcome);
  await joined;
  const state = () => session.requirePlaying().view;
  socket.message({ t: 'ev', e: [{ k: 'spray', id: 2, p: [0, 64, -100], n: [0, 0, 1], r: 0, left: 9, rb: 1 }] });
  socket.message({ t: 'ev', e: [{ k: 'spray', id: 3, p: [4, 64, -100], n: [0, 0, 1], r: 0, left: 8 }] });
  assert.equal(state().sprays[0].rainbow, true);
  assert.equal(Object.hasOwn(state().sprays[1], 'rainbow'), false);
  const self = createPlayerState();
  self.dropping = false;
  socket.message({ t: 'snap', time: 200, ack: 0, me: packState(self), ps: [], ad: [] });
  const scene = JSON.parse(JSON.stringify(session.getState())).scene;
  assert.equal(scene.sprays.find((s: { pos: number[] }) => s.pos[0] === 0).rainbow, true);
  assert.equal(Object.hasOwn(scene.sprays.find((s: { pos: number[] }) => s.pos[0] === 4), 'rainbow'), false);
  session.close();
});

async function defusion(map = welcome.match.map) {
  const ctx = setup();
  const joined = ctx.session.join(args);
  ctx.socket.message({ ...welcome, match: { ...welcome.match, mode: 'defuse', map } });
  await joined;
  const self = createPlayerState();
  const snap = (bomb: number[], time = 200) => ctx.socket.message({
    t: 'snap', time, ack: 0, me: packState(self), ps: [], ad: [], bm: bomb,
  });
  return { ...ctx, self, snap };
}

test('bomb perception exposes roles, names, progress, positions and all named events', async () => {
  const { session, socket, snap } = await defusion();
  snap([4, 2, 110, 0, 0, 10200, 5200, 1, 0, 0, 1, 0, 1]);
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.partialDeepStrictEqual(state.bomb, {
    state: 'planted', siteLabel: 'B', defuserName: 'enemy', role: 'attacker',
    attackersTeam: 0, blackFriday: true, fuseSeconds: 15, secondsToExplosion: 10, distance: 110, bearingDeg: 90,
    stand: { kind: 'desk', solid: true, size: [BOMB_DESK_SIZE_UNITS, BOMB_DESK_HEIGHT_UNITS, BOMB_DESK_SIZE_UNITS] },
  });
  assert.deepEqual(state.bomb.sites.map((site: { label: string }) => site.label), ['A', 'B']);
  assert.partialDeepStrictEqual(state.bomb.sites[1], { x: -480, y: 0, z: 540, radius: 160, distance: 722 });
  assert.ok(state.bomb.defuseProgress >= 0);
  for (const what of ['take', 'drop', 'plant', 'defuse', 'defused', 'exploded', 'return'])
    socket.message({ t: 'ev', e: [{ k: 'bomb', what, team: 0, by: 2 }] });
  const events = JSON.parse(JSON.stringify(session.getState())).events;
  assert.equal(events.length, 7);
  assert.ok(events.every((e: { byName: string }) => e.byName === 'enemy'));
  snap([]);
  assert.equal(JSON.parse(JSON.stringify(session.getState())).bomb, null);
  session.close();
});

test('Shopping bomb perception swaps the Mirante home and the defending team\'s ground-floor sites', async () => {
  const map = getMap(2);
  assert.ok(map.defuseBases);
  assert.ok(map.defuseSites);
  const { session, snap } = await defusion(2);
  for (const attackers of [0, 1]) {
    const home = map.defuseBases[attackers];
    snap([0, -1, home.x, home.y, home.z, 0, 0, 0, attackers]);
    assert.partialDeepStrictEqual(session.getState(), {
      bomb: {
        pos: [home.x, home.y, home.z],
        home: { pos: [home.x, home.y, home.z], floor: 'Mirante' },
        sites: map.defuseSites[1 - attackers].map(({ label, x, y, z, radius }) => ({ label, x, y, z, radius, floor: 'térreo' })),
        heightToleranceUnits: 24,
      },
    });
  }
  session.close();
});

test('bomb snapshots install and clear solid stands for move_to', async () => {
  const { session, snap, self } = await defusion();
  const { x, z } = getMap(welcome.match.map).flagBases[0];
  Object.assign(self, { x, y: 0, z: z + 100 });
  const target = { kind: 'moveTo', x, z } as const;
  snap([]);
  assert.doesNotThrow(() => session.setIntent(target));
  snap([0, -1, x, 0, z, 0, 0, 0, 0, 0, 0]);
  assert.partialDeepStrictEqual(session.getState(), {
    bomb: { blackFriday: false, fuseSeconds: 30, stand: {
      kind: 'crate', solid: true, size: [BOMB_CRATE_SIZE_UNITS, BOMB_CRATE_HEIGHT_UNITS, BOMB_CRATE_SIZE_UNITS],
    } },
  });
  // the crate is solid, so the target is moved off it, with the note and the offset
  const offTheStand = (size: number) => {
    const reply = session.setIntent(target) as { note: string; snapped: { to: { x: number; z: number; y: number }; offsetUnits: number } };
    assert.match(reply.note, /inside solid geometry/);
    const { to, offsetUnits } = reply.snapped;
    assert.ok(Math.max(Math.abs(to.x - x), Math.abs(to.z - z)) > size / 2, `snapped ${to.x},${to.z} is still on the stand at ${x},${z} (${size})`);
    assert.ok(offsetUnits <= MOVE_TO_SNAP_RADIUS_UNITS && Math.abs(Math.hypot(to.x - x, to.z - z) - offsetUnits) <= 1);
    const map = getMap(welcome.match.map);
    const world = new CollisionWorld(map);
    assert.ok(!world.withDoorsOpen(() => world.hullOverlaps(to.x, to.y + 0.1, to.z, STAND_HEIGHT)), 'snapped into map geometry');
  };
  offTheStand(BOMB_CRATE_SIZE_UNITS);
  snap([1, 1, self.x, self.y, self.z, 0, 0, 0, 0, 0, 0]);
  assert.partialDeepStrictEqual(session.getState(), { bomb: { stand: null } });
  assert.doesNotThrow(() => session.setIntent(target));
  snap([4, -1, x, 0, z, 20200, 0, 0, 0, 0, 1]);
  offTheStand(BOMB_DESK_SIZE_UNITS);
  snap([]);
  assert.doesNotThrow(() => session.setIntent(target));
  session.close();
});

test('manual use completes on plant, releases keys and reports death interruption', async () => {
  const { session, socket, jobs, snap, self } = await defusion();
  snap([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const planted = session.use();
  for (const fn of [...jobs.values()]) fn();
  const commands = JSON.parse(socket.sent.at(-1)!).c;
  assert.ok(commands.every((c: number[]) => (c[1] & BTN.USE) !== 0));
  socket.message({ t: 'ev', e: [{ k: 'bomb', what: 'plant', team: 0, by: 1 }] });
  assert.partialDeepStrictEqual(await planted, { outcome: 'planted' });
  for (const fn of [...jobs.values()]) fn();
  assert.ok(JSON.parse(socket.sent.at(-1)!).c.every((c: number[]) => !(c[1] & BTN.USE)));
  const died = session.use();
  self.health = 0;
  snap([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.partialDeepStrictEqual(await died, { outcome: 'interrupted', reason: 'Player died' });
  session.close();
});

test('manual use reports defused, respawn, competing completion and disconnect', async () => {
  for (const reason of ['defused', 'respawn', 'other', 'disconnect']) {
    const { session, socket, snap, self, jobs } = await defusion();
    snap([4, -1, 0, 0, 0, 50000, 0, 0, 1, 0, 0]);
    const using = session.use();
    if (reason === 'defused') socket.message({ t: 'ev', e: [{ k: 'bomb', what: 'defused', team: 0, by: 1 }] });
    if (reason === 'other') socket.message({ t: 'ev', e: [{ k: 'bomb', what: 'defused', team: 0, by: 2 }] });
    if (reason === 'respawn') {
      self.dropping = true;
      snap([4, -1, 0, 0, 0, 50000, 0, 0, 1, 0, 0]);
    }
    if (reason === 'disconnect') session.close();
    assert.partialDeepStrictEqual(await using, { outcome: reason === 'defused' ? 'defused' : 'interrupted' });
    session.close();
    assert.equal(jobs.size, 0);
  }
});

test('manual use duration is bounded and releases on timeout', async () => {
  const { session, snap, advance } = await defusion();
  snap([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.throws(() => session.use(10001), /Invalid ms/);
  const using = session.use(100);
  advance(99);
  advance(1);
  assert.deepEqual(await using, { outcome: 'interrupted', reason: 'Duration elapsed' });
  session.close();
});

async function lunchRound(attackers = 0) {
  const ctx = setup();
  const joined = ctx.session.join(args);
  ctx.socket.message({ ...welcome, match: { ...welcome.match, mode: 'almoco', map: 2 } });
  await joined;
  const self = createPlayerState();
  const hold = getMap(2).flagBases[1];
  Object.assign(self, { x: hold.x + 50, y: 0, z: hold.z });
  const rows = [[0, -1, hold.x, 0, hold.z, 0], [1, 2, hold.x, 0, hold.z - 300, 0], [2, -1, 0, 192, -990, 0]];
  const snap = (colleagues = rows, time = 200) => ctx.socket.message({
    t: 'snap', time, ack: 0, me: packState(self), ps: [], ad: [], lu: [attackers, 30_200], lc: colleagues,
  });
  return { ...ctx, self, snap, hold };
}

test('lunch perception names the colleagues, their leader and reach, and the nearest restaurant first', async () => {
  const { session, socket, snap } = await lunchRound();
  snap();
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.partialDeepStrictEqual(state.lunch, {
    role: 'attacker', attackersTeam: 0, secondsLeft: 30, seated: 1, total: 3,
    colleagues: [
      { name: 'Estagiário', state: 'waiting', leaderName: null, distance: 50, inUseReach: true },
      { name: 'PO', state: 'following', leaderId: 2, leaderName: 'enemy', inUseReach: false },
      { name: 'Tech lead', state: 'seated', inUseReach: false },
    ],
  });
  assert.match(state.lunch.rules, /call use/);
  const distances = state.lunch.restaurants.map((r: { distance: number }) => r.distance);
  assert.deepEqual(distances, distances.toSorted((a: number, b: number) => a - b));
  socket.message({ t: 'ev', e: [{ k: 'lunch', what: 'seated', team: 0, by: 2, who: 1 }] });
  assert.partialDeepStrictEqual(session.getState(), { events: [{ k: 'lunch', what: 'seated', byName: 'enemy', colleague: 'PO' }] });
  socket.message({ t: 'match', match: { ...welcome.match, mode: 'tdm', map: 2 } });
  assert.equal(JSON.parse(JSON.stringify(session.getState())).lunch, null);
  session.close();
});

test('lunch use calls the colleagues in reach and reports who now follows', async () => {
  const { session, socket, jobs, snap, self, hold } = await lunchRound();
  snap();
  const calling = session.use();
  for (const fn of [...jobs.values()]) fn();
  assert.ok(JSON.parse(socket.sent.at(-1)!).c.every((c: number[]) => (c[1] & BTN.USE) !== 0));
  socket.message({ t: 'ev', e: [
    { k: 'lunch', what: 'follow', team: 0, by: 1, who: 0 },
    { k: 'lunch', what: 'follow', team: 0, by: 1, who: 2 },
  ] });
  assert.deepEqual(await calling, { outcome: 'following', reason: 'Estagiário, Tech lead now follow you' });
  const ended = session.use();
  socket.message({ t: 'ev', e: [{ k: 'lunch', what: 'full', team: 1, by: -1, who: -1 }] });
  assert.deepEqual(await ended, { outcome: 'interrupted', reason: 'Round ended' });
  Object.assign(self, { x: hold.x + 500 });
  snap();
  assert.throws(() => session.use(), /No waiting colleague within 80 units/);
  session.close();
});

test('lunch use ends on the round turnover, an ally taking the colleague, or a snapshot that shows them following', async () => {
  const { session, socket, snap, hold } = await lunchRound();
  snap();
  const turnover = session.use();
  socket.message({ t: 'ev', e: [
    { k: 'lunch', what: 'follow', team: 0, by: 1, who: 0 },
    { k: 'lunch', what: 'full', team: 1, by: -1, who: -1 },
  ] });
  assert.deepEqual(await turnover, { outcome: 'interrupted', reason: 'Round ended' });
  snap();
  const ally = session.use();
  snap([[1, 2, hold.x, 0, hold.z, 0]]);
  assert.deepEqual(await ally, { outcome: 'interrupted', reason: 'No waiting colleague left in reach' });
  snap();
  const mine = session.use();
  snap([[1, 1, hold.x, 0, hold.z, 0], [2, -1, 0, 192, -990, 0]]);
  assert.deepEqual(await mine, { outcome: 'following', reason: 'Estagiário now follows you' });
  session.close();
});

test('lunch perception goes quiet on the podium, where no round runs', async () => {
  const { session, socket, snap } = await lunchRound();
  socket.message({ t: 'match', match: { ...welcome.match, mode: 'almoco', map: 2, phase: 'podium' } });
  snap();
  assert.equal(JSON.parse(JSON.stringify(session.getState())).lunch, null);
  session.close();
});

test('lunch use is for attackers only, and other modes have no objective to use', async () => {
  const defending = await lunchRound(1);
  defending.snap();
  assert.throws(() => defending.session.use(), /Only the attacking team/);
  defending.socket.message({ t: 'match', match: { ...welcome.match, mode: 'tdm', map: 2 } });
  assert.throws(() => defending.session.use(), /No live debug defusion or hora de almoçar objective/);
  defending.session.close();
});

test('radio tool sends the line id from a menu and slot, and rejects unknown menus and slots', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const radio = createTools(session).find((t) => t.name === 'radio')!;
  assert.equal((await radio.call({ menu: 'comandos', line: 1 })).isError, undefined);
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!), { t: 'radio', line: radioLineAt('comandos', 1)!.id });
  assert.equal((await radio.call({ menu: 'calindra', line: 5 })).isError, undefined);
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!), { t: 'radio', line: radioLineAt('calindra', 5)!.id });
  const sent = socket.sent.length;
  const pastCalindra = radioMenuById('calindra')!.lines.length + 1;
  for (const bad of [{ menu: 'calindra', line: pastCalindra }, { menu: 'nope', line: 1 }, { menu: 'comandos', line: 0 }, { menu: 'comandos', line: 1.5 }, { menu: 'comandos' }, { line: 1 }]) {
    assert.equal((await radio.call(bad)).isError, true, JSON.stringify(bad));
  }
  assert.equal(socket.sent.length, sent, 'a rejected call sends nothing');
  session.close();
});

test('a kick tells the agent why it was removed and how to come back, a plain close keeps its reason', async () => {
  for (const [reason, expected] of [['idle', /inactivity.*join/], ['afk', /ready.*join/], ['podium', /match ended.*join/], ['mystery', /Kicked by the server.*join/]] as const) {
    const { session, socket } = setup();
    const joined = session.join(args);
    socket.message(welcome);
    await joined;
    socket.emit('close', { code: KICK_CLOSE_CODE, reason });
    await assert.rejects(async () => session.getState(), expected, reason);
  }
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  socket.emit('close', { code: 1006, reason: 'idle' });
  await assert.rejects(async () => session.getState(), { message: 'idle' }, 'only the kick code is translated');
});

test('the session confirms "pronto" again whenever the server asks, so an agent is never kicked between matches', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  const sent = socket.sent.length;
  socket.message({ t: 'readiness', ready: { kind: 'pending', kickAt: 20_000 } });
  assert.deepEqual(socket.sent.slice(sent).map((s) => JSON.parse(s)), [{ t: 'ready' }]);
  session.close();
});

test('received radio lines appear in chat with their text and a radio flag', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.message(welcome);
  await joined;
  socket.message({ t: 'radio', id: 2, line: radioLineAt('respostas', 2)!.id });
  socket.message({ t: 'radio', id: 2, line: 9999 });
  socket.message({ t: 'chat', id: 2, text: 'oi' });
  const { chat } = JSON.parse(JSON.stringify(session.getState()));
  assert.equal(chat.length, 2);
  assert.partialDeepStrictEqual(chat[0], { id: 2, text: 'Inimigo à vista!', radio: true });
  assert.equal(chat[1].radio, undefined);
  session.close();
});

const sentCmds = (ctx: { jobs: Map<unknown, () => void>; socket: { sent: string[] } }) => {
  for (const fn of ctx.jobs.values()) fn();
  return JSON.parse(ctx.socket.sent.at(-1)!).c as number[][];
};

test('aim holds the crosshair on a world point and reports what a shot would hit', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  const res = await ctx.call('aim', { x: 300, y: 0, z: -300 });
  assert.equal(res.isError, undefined);
  const aimed = JSON.parse((res.content[0] as { text: string }).text);
  assert.ok(aimed.pitchDeg < 0, 'a floor point is below the eye');
  assert.ok(Math.abs(aimed.yawDeg - (Math.atan2(-300, 300) * 180) / Math.PI) < 1e-6);
  assert.equal(typeof aimed.expect.mat, 'string');
  for (const cmd of sentCmds(ctx)) {
    assert.ok(Math.abs(cmd[2] - (aimed.yawDeg * Math.PI) / 180) < 1e-3);
    assert.ok(Math.abs(cmd[3] - (aimed.pitchDeg * Math.PI) / 180) < 1e-3);
  }
  ctx.session.close();
});

test('aim at an angle, and a stop gives the view back to the pilot', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  await ctx.call('aim', { yaw_deg: 90, pitch_deg: 120 });
  assert.ok(sentCmds(ctx).every((c) => Math.abs(c[2] - Math.PI / 2) < 1e-3 && Math.abs(c[3] - (89 * Math.PI) / 180) < 1e-3), 'pitch is clamped short of straight up');
  await ctx.call('stop');
  assert.ok(sentCmds(ctx).every((c) => c[2] === 0 && c[3] === 0));
  ctx.session.close();
});

test('aim needs a point or an angle, not both and not neither', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  for (const bad of [{}, { x: 1, y: 0 }, { x: 1, y: 0, z: 1, yaw_deg: 0 }, { yaw_deg: 10 }]) assert.equal((await ctx.call('aim', bad)).isError, true, JSON.stringify(bad));
  ctx.session.close();
});

test('fire holds the trigger for the time asked and then lets go', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  assert.equal((await ctx.call('fire', { ms: 150 })).isError, undefined);
  const pressed = Array.from({ length: 8 }, () => sentCmds(ctx)).flat().filter((c) => c[1] & BTN.ATTACK).length;
  assert.equal(pressed, Math.ceil(150 / TICK_MS));
  assert.equal((await ctx.call('fire', { ms: 10 })).isError, true, 'below the minimum press');
  ctx.session.close();
});

test('fire with heavy holds the right button on the hammer', async () => {
  const ctx = await playing(WEAPON.HAMMER);
  const res = await ctx.call('fire', { heavy: true, ms: 150 });
  assert.equal(res.isError, undefined);
  assert.partialDeepStrictEqual(JSON.parse(res.content[0].text), { heavy: true });
  const cmds = Array.from({ length: 8 }, () => sentCmds(ctx)).flat();
  assert.equal(cmds.filter((c) => c[1] & BTN.ATTACK2).length, Math.ceil(150 / TICK_MS));
  assert.equal(cmds.filter((c) => c[1] & BTN.ATTACK).length, 0);
  ctx.session.close();
});

test('fire with heavy is rejected for a weapon without a heavy swing and for a non boolean', async () => {
  const rifle = await playing(WEAPON.RIFLE);
  const res = await rifle.call('fire', { heavy: true });
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /hammer/);
  assert.equal((await rifle.call('fire', { heavy: 'yes' })).isError, true);
  rifle.session.close();
});

test('fire with heavy is rejected while a switch away from the hammer is in flight', async () => {
  const ctx = await playing(WEAPON.HAMMER);
  await ctx.call('switch_weapon', { slot: 'pistol' });
  assert.equal((await ctx.call('fire', { heavy: true })).isError, true);
  ctx.session.close();
});

const shotEvent = (over: object = {}) => ({ t: 'ev', e: [{ k: 'shot', id: 2, w: WEAPON.RIFLE, o: [0, 40, 0], e: [], h: 0, ...over }] });

test('a shot is heard with its distance, bearing and intensity, louder when closer', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  ctx.socket.message(shotEvent({ o: [0, 40, -100] }));
  ctx.socket.message(shotEvent({ o: [0, 40, -800] }));
  const heard = JSON.parse(JSON.stringify(ctx.session.getState())).sounds;
  assert.equal(heard.length, 2);
  assert.equal(heard[0].kind, 'shot');
  assert.equal(heard[0].intensity, 1, 'inside the reference distance is full volume');
  assert.ok(heard[1].intensity < heard[0].intensity && heard[1].intensity > 0.08);
  assert.equal(heard[0].loudness, 'loud');
  assert.partialDeepStrictEqual(heard[0], { by: 'enemy', weapon: weaponDef(WEAPON.RIFLE).name, own: false });
  assert.ok(Math.abs(heard[0].bearingDeg) < 1, 'straight ahead');
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.session.getState())).sounds, [], 'reading drains them');
  ctx.session.close();
});

test('a shot too far away to hear is not reported, and the dead hear nothing', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  ctx.socket.message(shotEvent({ o: [0, 40, -9000] }));
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.session.getState())).sounds, []);
  ctx.socket.message({ t: 'snap', time: 300, ack: 0, me: null, ps: [], ad: [] });
  ctx.socket.message(shotEvent({ o: [0, 40, -100] }));
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.session.getState())).sounds, []);
  ctx.session.close();
});

test('an impact is heard with the material and surface it landed on, and a hit on us as hurt', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  const world = new CollisionWorld(getMap(0));
  const spot = Array.from({ length: 169 }, (_, i) => ({ x: -600 + (i % 13) * 100, z: -600 + Math.floor(i / 13) * 100 })).find((p) => (world.trace(p.x, 40, p.z, 0, -1, 0, 500)?.t ?? 0) > 30);
  assert.ok(spot, 'the map has open floor near the centre');
  const down = world.trace(spot.x, 40, spot.z, 0, -1, 0, 500)!;
  ctx.socket.message(shotEvent({ id: 1, o: [spot.x, 40, spot.z], e: [spot.x, 40 - down.t, spot.z] }));
  ctx.socket.message({ t: 'ev', e: [{ k: 'hit', by: 2, to: 1, dmg: 20, zone: 0, hp: 80, from: [0, 40, -300] }] });
  const heard = JSON.parse(JSON.stringify(ctx.session.getState())).sounds;
  const impact = heard.find((s: { kind: string }) => s.kind === 'impact');
  assert.equal(impact.material, down.mat);
  assert.equal(impact.surface, surfaceOf(down.mat));
  assert.ok(heard.some((s: { kind: string }) => s.kind === 'hurt'));
  assert.equal(heard.find((s: { kind: string }) => s.kind === 'shot').own, true);
  ctx.session.close();
});

test('the agent hears its own shots from the magazine dropping, with the impact where it aims', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  const world = new CollisionWorld(getMap(0));
  const spot = Array.from({ length: 169 }, (_, i) => ({ x: -600 + (i % 13) * 100, z: -600 + Math.floor(i / 13) * 100 })).find((p) => (world.trace(p.x, 40, p.z, 0, -1, 0, 500)?.t ?? 0) > 30)!;
  const snap = (mag: number, time: number) => {
    const s = createPlayerState();
    Object.assign(s, { x: spot.x, z: spot.z, y: 0, health: 100, weapon: WEAPON.RIFLE, onGround: true });
    s.mag[WEAPON.RIFLE] = mag;
    ctx.socket.message({ t: 'snap', time, ack: 0, me: packState(s), ps: [[1, spot.x, 0, spot.z, 0, -Math.PI / 2 + 0.01, RF_ALIVE, WEAPON.RIFLE]], ad: [] });
  };
  snap(30, 300);
  snap(29, 316);
  const heard = JSON.parse(JSON.stringify(ctx.session.getState())).sounds;
  assert.deepEqual(heard.map((s: { kind: string }) => s.kind).sort(), ['impact', 'shot']);
  assert.equal(heard.find((s: { kind: string }) => s.kind === 'shot').own, true);
  const aimed = dirFromAngles(0, -Math.PI / 2 + 0.01);
  const expected = world.trace(spot.x, eyeHeight({ stance: STANCE.STAND }), spot.z, aimed.x, aimed.y, aimed.z, weaponDef(WEAPON.RIFLE).range)!;
  assert.equal(heard.find((s: { kind: string }) => s.kind === 'impact').material, expected.mat);
  snap(29, 332);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.session.getState())).sounds, [], 'no shot when the magazine did not drop');
  snap(30, 348);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.session.getState())).sounds, [], 'a reload is not a shot');
  ctx.session.close();
});

const shoppingWelcome = { ...welcome, match: { ...welcome.match, map: 2 } };

async function playOnShopping(at: { x: number; y: number; z: number }, health: number, su: number[] = [0, 0], dropping = false) {
  const harness = setup();
  const joined = harness.session.join(args);
  harness.socket.emit('open', {});
  harness.socket.message(shoppingWelcome);
  await joined;
  const s = createPlayerState();
  Object.assign(s, at, { health, onGround: !dropping, dropping });
  harness.socket.message({
    t: 'snap', time: 200, me: packState(s), ps: [[1, at.x, at.y, at.z, 0, 0, RF_ALIVE, 2]], ad: [], fl: [], bm: [], lu: [], lc: [], su,
  });
  return harness;
}

test('get_state names the floor, lists the glass lifts and the supply stands, and reports a restock', async () => {
  const { session, socket } = await playOnShopping({ x: 10, y: 384, z: -870 }, 75, [0, 120_000]);
  socket.message({ t: 'ev', e: [{ k: 'supply', id: 2, at: 0, bf: 1 }] });
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.deepEqual(state.you.floor, { index: 2, name: 'Mirante', y: 384 });
  assert.equal(state.lifts.length, 2);
  assert.equal(state.lifts[0].riding, false);
  assert.deepEqual(state.lifts[0].floors, [{ y: 0, name: 'térreo' }, { y: 192, name: 'praça de alimentação' }, { y: 384, name: 'Mirante' }]);
  assert.match(state.lifts[0].rules, /no buttons/);
  assert.equal(state.supplies.length, 2);
  assert.partialDeepStrictEqual(state.supplies[0], { floor: 'Mirante', ready: true, secondsLeft: 0, inReach: true, youNeedIt: true });
  assert.partialDeepStrictEqual(state.supplies[1], { ready: false, inReach: false });
  assert.ok(state.supplies[1].secondsLeft > 119);
  assert.deepEqual(state.events.map((e: { k: string; name?: string }) => [e.k, e.name]), [['supply', 'enemy']]);
  assert.equal(state.events[0].bf, 1, 'the Black Friday box is flagged');
  assert.equal(typeof state.supplies[0].blackFriday, 'boolean');
});

test('get_state names no floor while the player is still skydiving', async () => {
  const { session } = await playOnShopping({ x: 0, y: 1100, z: -300 }, 100, [0, 0], true);
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.equal(state.you.floor, null);
});

test('get_state says when the player rides a lift and how long to the top', async () => {
  const { session } = await playOnShopping({ x: 8, y: 100, z: -616 }, 100);
  const lift = JSON.parse(JSON.stringify(session.getState())).lifts[0];
  assert.equal(lift.riding, true);
  assert.ok(lift.secondsToTop > 1 && lift.secondsToTop < 15, 'secondsToTop ' + lift.secondsToTop);
});

test('move_to takes a floor height and sends the pilot to the top floor, and refuses a floor that is not there', async () => {
  const { session } = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const up = JSON.parse(JSON.stringify(session.setIntent({ kind: 'moveTo', x: 0, z: -880, y: 384 }))) as { intent: { y: number }; distance: number };
  assert.ok(Math.abs(up.intent.y - 384) <= 16, 'resolved to the floor height ' + up.intent.y);
  assert.throws(() => session.setIntent({ kind: 'moveTo', x: 0, z: -880, y: 1000 }), /No floor near y=1000/);
  const ground = JSON.parse(JSON.stringify(session.setIntent({ kind: 'moveTo', x: 0, z: -300 }))) as { intent: { y?: number } };
  assert.equal(ground.intent.y, undefined);
});

test('move_to resolves a height near a floor to the height the pilot will actually stand at', async () => {
  const { session } = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const { intent } = JSON.parse(JSON.stringify(session.setIntent({ kind: 'moveTo', x: 0, z: 800, y: 232 }))) as { intent: { y: number } };
  assert.equal(intent.y, 192);
});

type Moved = { intent: { x: number; z: number; y?: number }; note?: string };
const jsonOf = <T>(value: object): T => JSON.parse(JSON.stringify(value)) as T;

// Both shafts of Shopping Valhalla (lifts[0] north, z -616; lifts[1] south, z 616; -z is north), the pilot starting on the atrium side of each.
for (const [index, side] of [[0, -1], [1, 1]] as const) {
  const name = side < 0 ? 'north' : 'south';
  test(`move_to inside the ${name} lift shaft is moved to the floor doorway, with a note, with or without y`, async () => {
    const { session } = await playOnShopping({ x: 0, y: 0, z: side * 450 }, 100);
    const shaft = getMap(2)!.lifts[index];
    const inside = (x: number, z: number) => x > shaft.minX && x < shaft.maxX && z > shaft.minZ && z < shaft.maxZ;
    const target = side * 590;
    for (const y of [192, 384]) {
      const moved = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 0, z: target, y }));
      assert.ok(!inside(moved.intent.x, moved.intent.z), `still in the shaft at ${moved.intent.x},${moved.intent.z}`);
      assert.equal(moved.intent.y, y);
      assert.match(moved.note ?? '', new RegExp(`^target \\(0, ${target}\\) is inside the lift shaft, where the cab carries you away: moved to the exit of floor y=`));
    }
    const noY = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 0, z: target }));
    assert.ok(!inside(noY.intent.x, noY.intent.z));
    assert.match(noY.note ?? '', /inside the lift shaft/);
    // outside the footprint, but the nearest walkable spot is in the shaft: the note must not say the target is inside
    const edgeZ = side * 648;
    assert.ok(!inside(-68, edgeZ));
    const edge = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: -68, z: edgeZ }));
    assert.ok(!inside(edge.intent.x, edge.intent.z));
    assert.match(edge.note ?? '', new RegExp(`^target \\(-68, ${edgeZ}\\) has its nearest walkable spot inside the lift shaft`));
    assert.doesNotMatch(edge.note ?? '', /is inside the lift shaft/);
    const outside = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 0, z: side * 300 }));
    assert.deepEqual([outside.intent.x, outside.intent.z, outside.note], [0, side * 300, undefined]);
  });
}

test('move_to inside the lift shaft: the doorway alone, and the doorway then the snap when a bug desk stands on it', async () => {
  const { session, snap, self } = await defusion(2);
  const shafts = getMap(2).lifts;
  const inShaft = (x: number, z: number) => shafts.some((l) => inFootprint(l, x, z));
  Object.assign(self, { x: 0, y: 0, z: -450, onGround: true, dropping: false });
  snap([]);
  const shaftNote = (x: number, z: number) => `target (0, -590) is inside the lift shaft, where the cab carries you away: moved to the exit of floor y=192, (${x}, ${z})`;
  const plain = move(session, { x: 0, z: -590, y: 192 });
  assert.ok(!inShaft(plain.intent.x, plain.intent.z), 'the doorway is outside the shaft');
  assert.equal(plain.intent.y, 192);
  assert.equal(plain.note, shaftNote(plain.intent.x, plain.intent.z), 'only the shaft note');
  assert.equal(plain.snapped, undefined);
  const exit = { x: plain.intent.x, z: plain.intent.z };

  // a desk on the doorway exit: the target is first moved to the doorway, then off the desk
  snap([4, -1, exit.x, 192, exit.z, 20200, 0, 0, 0, 0, 1]);
  const reply = move(session, { x: 0, z: -590, y: 192 });
  const shaftPart = shaftNote(exit.x, exit.z);
  assert.ok(reply.snapped, 'the desk is solid: the doorway is moved off it');
  assert.match(
    reply.note ?? '',
    new RegExp(`^${shaftPart.replace(/[()]/g, '\\$&')}; target \\(${exit.x}, ${exit.z}\\) is inside solid geometry at y=192: moved to the nearest reachable standable spot, \\(-?\\d+, -?\\d+\\) at y=192, \\d+ units away$`),
  );
  const { from, to, offsetUnits } = reply.snapped;
  assert.deepEqual(from, { x: exit.x, z: exit.z, y: 192 }, 'the snap is measured from the doorway, not from the asked point');
  assert.ok(!inShaft(to.x, to.z), 'the snapped spot is outside every lift footprint');
  assert.ok(Math.hypot(to.x - exit.x, to.z - exit.z) <= MOVE_TO_SNAP_RADIUS_UNITS);
  assert.equal(offsetUnits, Math.round(Math.hypot(to.x - exit.x, to.z - exit.z)));
  assert.ok(Math.max(Math.abs(to.x - exit.x), Math.abs(to.z - exit.z)) > BOMB_DESK_SIZE_UNITS / 2, 'off the desk');
  assert.deepEqual([reply.intent.x, reply.intent.z, reply.intent.y], [to.x, to.z, to.y]);
  const shown = jsonOf<{ you: { intent: { note?: string } } }>(session.getState()).you.intent;
  assert.equal(shown.note, reply.note, 'get_state shows the same note');
  session.close();
});

test('every floor floorsNear lists as walkable beside a lift shaft resolves to a doorway outside it and is accepted by move_to', async () => {
  let listed = 0;
  for (const id of ['shopping', 'shopping-natal']) {
    const index = getMaps().findIndex((m) => m.id === id);
    const map = getMaps()[index];
    const world = new CollisionWorld(map);
    const nav = new NavGrid(world, map);
    const start = nav.nearest(0, 0, -450)!;
    const { session } = await playOnMap(index, { x: 0, y: 0, z: -450 });
    for (const [x, z] of [[0, -616], [0, -590], [-68, -648], [0, 616]]) {
      const floors = [...floorsNear(nav, world, start, x, z).matchAll(/y=(-?\d+) walkable/g)].map((m) => Number(m[1]));
      for (const y of floors) {
        listed++;
        const verdict = judgeMoveTo(nav, world, start, x, z, y, y);
        assert.equal(verdict.kind, 'ok', `${id} ${x},${z} y=${y}`);
        if (verdict.kind !== 'ok') continue;
        assert.ok(!map.lifts.some((l) => inFootprint(l, verdict.end.x, verdict.end.z)), `${id} ${x},${z} y=${y}: end ${verdict.end.x},${verdict.end.z} is in a shaft`);
        const reply = move(session, { x, z, y });
        assert.ok(!map.lifts.some((l) => inFootprint(l, reply.intent.x, reply.intent.z)), `${id} ${x},${z} y=${y}: move_to left the intent in a shaft`);
      }
    }
    session.close();
  }
  assert.ok(listed >= 12, `only ${listed} listed floors checked`);
});

test('get_state keeps the move_to note on you.intent while that move_to is the intent, and drops it with the next intent', async () => {
  const { session } = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const moved = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 0, z: -590, y: 192 }));
  const shown = () => jsonOf<{ you: { intent: { kind: string; note?: string } } }>(session.getState()).you.intent;
  assert.equal(shown().kind, 'moveTo');
  assert.equal(shown().note, moved.note);
  // a move_to that needed no move has no note, so a stale one is not shown
  session.setIntent({ kind: 'moveTo', x: 0, z: -300 });
  assert.equal(shown().note, undefined);
  session.setIntent({ kind: 'moveTo', x: 0, z: -590, y: 192 });
  assert.ok(shown().note);
  session.setIntent({ kind: 'hunt' });
  assert.deepEqual(shown(), { kind: 'hunt' });
  session.setIntent({ kind: 'moveTo', x: 0, z: -590, y: 192 });
  session.setIntent({ kind: 'idle' });
  assert.deepEqual(shown(), { kind: 'idle' });
});

/**
 * Plays the server's part for the session: each time the session sends its two commands, runs them through the shared sim
 * on `world` (the session's own, so the pilot and the sim see one cab) and answers with the resulting snapshot.
 */
function drivePilot(
  harness: Awaited<ReturnType<typeof playOnShopping>>,
  player: ReturnType<typeof createPlayerState>,
  world: CollisionWorld,
  ticks: number,
  until: () => boolean,
) {
  let seen = harness.socket.sent.length;
  let time = 200;
  let liftTick = 0;
  const pending: number[][] = [];
  for (let tick = 1; tick <= ticks; tick++) {
    // the session sends its two commands every two ticks
    if (tick % 2 === 1) for (const fn of [...harness.jobs.values()]) fn();
    for (; seen < harness.socket.sent.length; seen++) {
      const packet = JSON.parse(harness.socket.sent[seen]) as { t: string; c?: number[][] };
      if (packet.t === 'in' && packet.c) pending.push(...packet.c);
    }
    // one command per tick and one cab tick per tick (the cab keeps moving with no command), as the server does
    world.liftTick = ++liftTick;
    const cmd = pending.shift();
    if (cmd) {
      const [cmdSeq, buttons, yaw, pitch, weapon, interp] = cmd;
      applyCmd(world, player, { seq: cmdSeq, buttons, yaw, pitch, weapon, interp }, 1, NO_JAMS);
    }
    time += TICK_MS;
    harness.socket.message({
      t: 'snap', time, me: packState(player), ps: [[1, player.x, player.y, player.z, 0, 0, RF_ALIVE, 2]], ad: [], fl: [], bm: [], lu: [], lc: [], su: [0, 0],
    });
    if (until()) return tick;
  }
  return -1;
}

test('move_to without y from mid-ride in the cab returns the exit floor height, not the cab height', async () => {
  const { session } = await playOnShopping({ x: 8, y: 100, z: -616 }, 100);
  const moved = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 8, z: -616 }));
  assert.ok(moved.note, 'a note says the target moved');
  assert.ok(moved.intent.y !== undefined, 'the intent carries the exit floor');
  assert.notEqual(moved.intent.y, 100, 'not the cab height at the time of the call');
  assert.ok([0, 192, 384].includes(moved.intent.y), 'a floor of the mall: ' + moved.intent.y);
});

test('a pilot that walks a move_to into the shaft ends at the doorway, arrives, and is not carried off when the cab comes', async () => {
  const harness = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const { session } = harness;
  assert.equal(session.state.phase, 'playing');
  if (session.state.phase !== 'playing') return;
  const { world } = session.state;
  const shaft = getMap(2)!.lifts[0];
  const player = createPlayerState();
  Object.assign(player, { x: 0, y: 0, z: -450, health: 100, onGround: true });
  const moved = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 0, z: -590, y: 192 }));
  assert.equal(moved.intent.y, 192);
  const arrived = () => jsonOf<{ you: { intent: { arrived?: boolean } } }>(session.getState()).you.intent.arrived === true;
  const arrivedAt = drivePilot(harness, player, world, 60 * 40, arrived);
  assert.ok(arrivedAt > 0, `never arrived, stopped at ${[player.x, player.y, player.z].map(Math.round)}`);
  assert.ok(Math.abs(player.y - 192) <= 20, 'on the food court floor: ' + player.y);
  assert.ok(!liftAt([shaft], player.x, player.y, player.z), 'outside the shaft');
  // the cab keeps passing: the pilot stays on the landing and keeps arriving
  let wasInside = false;
  drivePilot(harness, player, world, 60 * 30, () => {
    wasInside ||= liftAt([shaft], player.x, player.y, player.z) !== undefined;
    return false;
  });
  assert.ok(!wasInside, 'carried into the shaft');
  assert.ok(arrived(), 'still arrived');
});

test('the snap note stays on you.intent after the pilot arrived at the snapped spot, and the next intent drops it', async () => {
  const harness = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const { session } = harness;
  assert.equal(session.state.phase, 'playing');
  if (session.state.phase !== 'playing') return;
  const player = createPlayerState();
  Object.assign(player, { x: 0, y: 0, z: -450, health: 100, onGround: true });
  // the fountain's middle is inside its basin: moved to a spot beside it
  const reply = jsonOf<MoveReply>(session.setIntent({ kind: 'moveTo', x: 0, z: 0 }));
  assert.ok(reply.snapped && reply.note, 'the fountain target is a snap');
  const shown = () => jsonOf<{ you: { intent: { kind: string; note?: string; arrived?: boolean } } }>(session.getState()).you.intent;
  assert.equal(shown().arrived, false);
  const arrivedAt = drivePilot(harness, player, session.state.world, 60 * 40, () => shown().arrived === true);
  assert.ok(arrivedAt > 0, `never arrived, stopped at ${[player.x, player.y, player.z].map(Math.round)}`);
  assert.equal(shown().note, reply.note, 'the note is still there once arrived');
  session.setIntent({ kind: 'hunt' });
  assert.deepEqual(shown(), { kind: 'hunt' });
  session.setIntent({ kind: 'moveTo', x: 0, z: 0 });
  session.setIntent({ kind: 'idle' });
  assert.deepEqual(shown(), { kind: 'idle' });
  session.close();
});

test('move_to refuses with a clear error when the floor has no way out of the shaft, also while skydiving', async () => {
  const harness = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const { session } = harness;
  assert.equal(session.state.phase, 'playing');
  if (session.state.phase !== 'playing') return;
  // The real grid has a way out of every shaft floor (the synthetic walled-in shaft is in server/test/nav-lift-exit.test.ts);
  // only standTarget is replaced here, to prove the session turns the answer into the error and the skydive suffix.
  const real = session.state.nav;
  session.state.nav = Object.assign(Object.create(real) as typeof real, {
    standTarget: () => ({ node: null, trappedAtY: 192 }),
  });
  assert.throws(
    () => session.setIntent({ kind: 'moveTo', x: 0, z: -590, y: 192 }),
    /^Error: Target is inside the lift shaft and floor y=192 has no walkable way out of it$/,
  );
  assert.equal(session.intent.kind, 'idle', 'the failed move_to sets no intent');

  const dropping = await playOnShopping({ x: 0, y: 1100, z: -300 }, 100, [0, 0], true);
  assert.equal(dropping.session.state.phase, 'playing');
  if (dropping.session.state.phase !== 'playing') return;
  const realDropping = dropping.session.state.nav;
  dropping.session.state.nav = Object.assign(Object.create(realDropping) as typeof realDropping, {
    standTarget: () => ({ node: null, trappedAtY: 192 }),
  });
  const pending = assert.rejects(
    dropping.session.setIntentWhenReady({ kind: 'moveTo', x: 0, z: -590 }),
    /no walkable way out of it: checked while you were still skydiving, waited 8\.\d s without landing; retry after landing or give y$/,
  );
  for (let i = 0; i < 20; i++) dropping.advance(500);
  await pending;
});

test('cycle_weapon steps the wheel from the weapon in hand and returns the weapon it lands on', async () => {
  for (const [held, direction, request, target] of [
    [WEAPON.RIFLE, 'next', 2, WEAPON.PISTOL],
    [WEAPON.RIFLE, 'previous', 3, WEAPON.HAMMER],
    [WEAPON.PISTOL, 'next', 3, WEAPON.HAMMER],
    [WEAPON.HAMMER, 'next', 1, WEAPON.RIFLE],
    [WEAPON.HAMMER, 'previous', 2, WEAPON.PISTOL],
  ] as const) {
    const { call, tickButtons, socket, session } = await playing(held);
    const response = await call('cycle_weapon', { direction });
    assert.equal(response.isError, undefined, `${held} ${direction}`);
    assert.partialDeepStrictEqual(JSON.parse(response.content[0].text), { ...noActions, weapon: weaponDef(target).name });
    tickButtons();
    assert.deepEqual((JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[4]), [request, 0], `${held} ${direction}`);
    session.close();
  }
});

test('cycle_weapon rejects an unknown direction and a dead player', async () => {
  const { call, socket, session } = await playing(WEAPON.RIFLE);
  for (const a of [{ direction: 'sideways' }, { direction: 'toString' }, {}]) {
    assert.equal((await call('cycle_weapon', a)).isError, true, JSON.stringify(a));
  }
  const dead = createPlayerState();
  dead.health = 0;
  socket.message({ t: 'snap', time: 300, me: packState(dead), ps: [], ad: [] });
  assert.equal((await call('cycle_weapon', { direction: 'next' })).isError, true);
  session.close();
});

test('spray sends the spray message once per call and refuses when dead', async () => {
  const { call, socket, session } = await playing(WEAPON.RIFLE);
  const sprays = () => socket.sent.filter((m) => m === JSON.stringify({ t: 'spray' })).length;
  assert.equal(sprays(), 0);
  const response = await call('spray');
  assert.equal(response.isError, undefined);
  assert.equal(JSON.parse(response.content[0].text).requested, true);
  assert.equal(sprays(), 1);
  await call('spray');
  assert.equal(sprays(), 2);
  const dead = createPlayerState();
  dead.health = 0;
  socket.message({ t: 'snap', time: 300, me: packState(dead), ps: [], ad: [] });
  assert.equal((await call('spray')).isError, true);
  assert.equal(sprays(), 2);
  session.close();
});

test('spray refuses while dropping', async () => {
  const { call, live, socket, session } = await playing(WEAPON.RIFLE);
  live(WEAPON.RIFLE, false, true);
  const response = await call('spray');
  assert.equal(response.isError, true);
  assert.match(JSON.stringify(response), /dropping/);
  assert.equal(socket.sent.filter((m) => m === JSON.stringify({ t: 'spray' })).length, 0);
  session.close();
});

async function carrapetaMatch(omniscient = false) {
  const ctx = setup(omniscient);
  const joined = ctx.session.join(args);
  const match = { ...welcome.match, mode: 'carrapeta' };
  ctx.socket.message({ ...welcome, match, roster: [...welcome.roster, [3, 'challenger', 2, 1, 0]] });
  await joined;
  const self = createPlayerState();
  const snap = (ca?: CarrapetaSnapshot, time = 1000) => ctx.socket.message({
    t: 'snap', time, ack: 0, me: packState(self),
    ps: [[2, 100, 0, 0, 0, 0, RF_ALIVE, WEAPON.RIFLE], [3, -3000, 0, 0, 0, 0, RF_ALIVE, WEAPON.RIFLE]],
    ad: [], ca,
  });
  return { ...ctx, self, snap, match };
}

test('Carrapeta state follows the snapshot and treats everyone as an enemy while nobody holds it', async (t) => {
  const { session, socket, self, snap, match } = await carrapetaMatch();
  t.after(() => session.close());
  socket.message({ t: 'score', s: [[1, 2, 1, 0, 0, 0, 17]], ts: [] });
  snap({ kind: 'held', holder: 2, sinceMs: 500, frenzyUntilMs: 9000 });
  const hunting = session.getState();
  assert.deepEqual(hunting.carrapeta, {
    state: 'held', holderId: 2, holderName: 'enemy', youHoldIt: false, holdSecondsLeft: 44.5, dropped: null,
    frenzy: true, frenzySecondsLeft: 8, points: 17,
  });
  assert.deepEqual(hunting.others.map(peer => [peer.id, peer.enemy]), [[2, true]]);

  self.primary = self.weapon = WEAPON.MGL;
  self.infiniteMgl = self.halvedAmmo = true;
  snap({ kind: 'held', holder: 1, sinceMs: 1100, frenzyUntilMs: 9000 }, 1200);
  const holding = session.getState();
  assert.equal(holding.carrapeta?.youHoldIt, true);
  assert.partialDeepStrictEqual(holding.you, { weapon: 'Azeitadora Fafnir MGL', magCapacity: 3, infiniteReserve: true, halvedAmmo: true });

  const at = { x: 120, y: 0, z: 0 };
  self.infiniteMgl = self.halvedAmmo = false;
  snap({ kind: 'dropped', ...at, rerollAtMs: 22_000, frenzyUntilMs: 9000 }, 2000);
  socket.message({ t: 'ev', e: [
    { k: 'carrapeta', what: 'lose', by: 1, at },
    { k: 'frenzy', what: 'off' },
    { k: 'blast', by: 1, w: WEAPON.MGL, at },
  ] });
  const dropped = session.getState();
  assert.equal(dropped.carrapeta?.holdSecondsLeft, null);
  assert.deepEqual(dropped.carrapeta?.dropped, { pos: [120, 0, 0], distance: 120, bearingDeg: 90, rerollSeconds: 20 });
  assert.deepEqual(dropped.others.map(peer => [peer.id, peer.enemy]), [[2, true]]);
  assert.ok(dropped.others.every(peer => peer.via !== 'team'));
  assert.equal(dropped.you.infiniteReserve, false);
  assert.equal(dropped.you.magCapacity, 6);
  assert.deepEqual(dropped.events.map(event => event.k), ['carrapeta', 'frenzy', 'blast']);

  snap({ kind: 'dropped', ...at, rerollAtMs: 22_000, frenzyUntilMs: 9000 }, 22_100);
  assert.equal(session.getState().carrapeta?.frenzy, false);
  assert.equal(session.getState().carrapeta?.dropped?.rerollSeconds, 0);
  snap({ kind: 'held', holder: 2, sinceMs: 22_200, frenzyUntilMs: 0 }, 70_000);
  assert.equal(session.getState().carrapeta?.holdSecondsLeft, 0);
  snap({ kind: 'none', frenzyUntilMs: 0 }, 70_100);
  assert.equal(session.getState().carrapeta?.holdSecondsLeft, null);
  socket.message({ t: 'match', match: { ...match, mode: 'ffa' } });
  assert.equal(session.getState().carrapeta, null);
});

test('hunt glides toward the dropped Carrapeta and reloads an empty infinite Azeitadora', async (t) => {
  const { session, socket, self, snap, advance } = await carrapetaMatch();
  t.after(() => session.close());
  self.dropping = true;
  self.y = 1000;
  snap({ kind: 'dropped', x: 0, y: 0, z: -800, rerollAtMs: 21000, frenzyUntilMs: 9000 });
  session.setIntent({ kind: 'hunt' });
  advance(34);
  const glide = JSON.parse(socket.sent.at(-1) ?? '{}');
  assert.ok(glide.c.every((cmd: number[]) => cmd[1] & BTN.FWD));

  self.dropping = false;
  Object.assign(self, getMap(0).flagBases[0], { y: 0 });
  self.primary = self.weapon = WEAPON.MGL;
  self.infiniteMgl = self.halvedAmmo = true;
  self.mag[WEAPON.MGL] = self.reserve[WEAPON.MGL] = 0;
  snap({ kind: 'held', holder: 1, sinceMs: 1000, frenzyUntilMs: 9000 }, 1100);
  session.setIntent({ kind: 'moveTo', x: self.x, y: self.y, z: self.z });
  advance(34);
  const reload = JSON.parse(socket.sent.at(-1) ?? '{}');
  assert.ok(reload.c.some((cmd: number[]) => cmd[1] & BTN.RELOAD));
  assert.ok(reload.c.every((cmd: number[]) => cmd[4] === 0));
});

test('hunt steers toward the perceived Carrapeta holder over a closer challenger', async (t) => {
  const { session, socket, self, snap, advance } = await carrapetaMatch(true);
  t.after(() => session.close());
  self.dropping = true;
  self.y = 1000;
  snap({ kind: 'held', holder: 3, sinceMs: 500, frenzyUntilMs: 0 });
  session.setIntent({ kind: 'hunt' });
  advance(34);
  const glide = JSON.parse(socket.sent.at(-1) ?? '{}');
  assert.ok(glide.c.every((cmd: number[]) => cmd[2] > 0));
});

test('the agent view ignores the spectator list and keeps its state', async () => {
  const { session, socket } = setup();
  const joined = session.join(args);
  socket.emit('open', {});
  socket.message(welcome);
  await joined;
  const s = createPlayerState();
  s.x = 10;
  s.health = 75;
  s.mag[s.weapon] = 15;
  socket.message({ t: 'snap', time: 200, me: packState(s), ps: [[1, 10, 0, 0, 0, 0, RF_ALIVE, 2], [2, 110, 0, 0, 0, 0, RF_ALIVE, 2]], ad: [] });
  const before = JSON.stringify(session.getState());
  socket.message({ t: 'spectators', spectators: [[7, 'Ana', 0], [8, 'Bia', -1]] });
  assert.equal(JSON.stringify(session.getState()), before);
  assert.equal(socket.readyState, 1);
});

/** A joined session in a mode with the ZupoCoin economy, or in deathmatch when `economy` is false. */
function joinedFor(economy: boolean) {
  const ctx = setup();
  const joined = ctx.session.join(args);
  ctx.socket.emit('open', {});
  ctx.socket.message(economy ? { ...welcome, match: { ...welcome.match, mode: 'ctf', economy: { buyWindowMs: 30000, balanceStepMs: 5000 } } } : welcome);
  return joined.then(() => ctx);
}
const callTool = (session: GameSession, name: string, a: object = {}) => createTools(session).find((t) => t.name === name)!.call(a);

test('get_state.economy carries the wallet, the quote and the prices of the buy menu', async () => {
  const { session, socket } = await joinedFor(true);
  let economy = JSON.parse((await callTool(session, 'get_state')).content[0].text).economy;
  assert.equal(economy.balance, null, 'no wallet event yet');
  assert.equal(economy.buyWindowSecondsLeft, 0);
  const time = 4000;
  socket.message({ t: 'pong', s: time });
  socket.message({ t: 'ev', e: [{ k: 'wallet', zpc: 1600 }, { k: 'buyopen', until: time + 11_001 }] });
  economy = JSON.parse((await callTool(session, 'get_state')).content[0].text).economy;
  assert.equal(economy.enabled, true);
  assert.equal(economy.balanceStepMs, 5000);
  assert.equal(economy.quoteFactor, quoteFactor(time, 5000));
  assert.equal(economy.balance, effectiveBalance(1600, quoteFactor(time, 5000)));
  assert.equal(economy.secondsToNextBalanceUpdate, 1, 'time 4000 ms is one second before the 5000 ms window edge');
  assert.equal(economy.buyWindowSecondsLeft, 12);
  assert.equal(economy.buyWindowMs, 30000);
  assert.ok(Number.isInteger(economy.quote) && economy.quote >= 100000 && economy.quote <= 999999, `quote ${economy.quote}`);
  assert.deepEqual(economy.weapons, [
    { weapon: 'rifle', price: 2700, goldPrice: 5400, affordable: false, goldAffordable: false },
    { weapon: 'smg', price: 1500, goldPrice: 3000, affordable: true, goldAffordable: false },
    { weapon: 'shotgun', price: 1700, goldPrice: 3400, affordable: false, goldAffordable: false },
    { weapon: 'sniper', price: 4750, goldPrice: 9500, affordable: false, goldAffordable: false },
    { weapon: 'lmg', price: 5750, goldPrice: 11500, affordable: false, goldAffordable: false },
    { weapon: 'mgl', price: 4200, goldPrice: null, affordable: false, goldAffordable: false },
    { weapon: 'skuld', price: 400, goldPrice: null, affordable: true, goldAffordable: false },
    { weapon: 'sindri', price: 600, goldPrice: null, affordable: true, goldAffordable: false },
    { weapon: 'gungnir', price: 650, goldPrice: null, affordable: true, goldAffordable: false },
    { weapon: 'huginn', price: 750, goldPrice: null, affordable: true, goldAffordable: false },
    { weapon: 'corvos', price: 800, goldPrice: null, affordable: true, goldAffordable: false },
    { weapon: 'tempestade', price: 3000, goldPrice: 6000, affordable: false, goldAffordable: false },
    { weapon: 'loki', price: 1400, goldPrice: 2800, affordable: true, goldAffordable: false },
    { weapon: 'hel', price: 1250, goldPrice: 2500, affordable: true, goldAffordable: false },
    { weapon: 'valquiria', price: 1700, goldPrice: 3400, affordable: false, goldAffordable: false },
    { weapon: 'skadi', price: 2350, goldPrice: 4700, affordable: false, goldAffordable: false },
    { weapon: 'berserker', price: 2500, goldPrice: 5000, affordable: false, goldAffordable: false },
    { weapon: 'heimdall', price: 3100, goldPrice: 6200, affordable: false, goldAffordable: false },
    { weapon: 'tyr', price: 2000, goldPrice: 4000, affordable: false, goldAffordable: false },
    { weapon: 'freyr', price: 2250, goldPrice: 4500, affordable: false, goldAffordable: false },
    { weapon: 'vidar', price: 3500, goldPrice: 7000, affordable: false, goldAffordable: false },
    { weapon: 'odin', price: 3500, goldPrice: 7000, affordable: false, goldAffordable: false },
    { weapon: 'ullr', price: 2750, goldPrice: 5500, affordable: false, goldAffordable: false },
    { weapon: 'fenrir', price: 5000, goldPrice: 10000, affordable: false, goldAffordable: false },
    { weapon: 'surtr', price: 4200, goldPrice: 8400, affordable: false, goldAffordable: false },
    { weapon: 'shield', price: 1800, goldPrice: null, affordable: false, goldAffordable: false },
    { weapon: 'draupnir', price: 700, goldPrice: null, affordable: true, goldAffordable: false },
    { weapon: 'sleipnir', price: 2300, goldPrice: 4600, affordable: false, goldAffordable: false },
  ]);
  assert.deepEqual(economy.items, [{ item: 'armor', price: ZPC_ARMOR_PRICE, needed: true, affordable: true }]);
  const full = createPlayerState();
  full.armor = MAX_ARMOR;
  socket.message({ t: 'snap', time, me: packState(full), ps: [], ad: [] });
  assert.equal(JSON.parse((await callTool(session, 'get_state')).content[0].text).economy.items[0].needed, false);
  socket.message({ t: 'pong', s: time + 11_001 });
  assert.equal(session.getState().economy?.buyWindowSecondsLeft, 0);
  socket.message({ t: 'ev', e: [{ k: 'buyopen', until: time + 30_000 }, { k: 'kill', by: 2, to: welcome.id, w: WEAPON.SMG, hs: 0, streak: 1 }] });
  assert.equal(session.getState().economy?.buyWindowSecondsLeft, 0);
  session.close();
});

test('a match without the economy has no economy field and refuses buy, and its wallet events are ignored', async () => {
  const { session, socket } = await joinedFor(false);
  socket.message({ t: 'ev', e: [{ k: 'wallet', zpc: 9000 }] });
  assert.equal(JSON.parse((await callTool(session, 'get_state')).content[0].text).economy, null);
  const refused = await callTool(session, 'buy', { weapon: 'smg' });
  assert.equal(refused.isError, true);
  assert.equal(refused.content[0].text, 'No buy menu in this match');
  assert.ok(!socket.sent.some((m) => m.includes('"buy"')));
  session.close();
});

test('buy sends the purchase and answers with the server reply, or no-answer after a second', async () => {
  const { session, socket, advance } = await joinedFor(true);
  socket.message({ t: 'ev', e: [{ k: 'wallet', zpc: 5000 }] });
  const bought = callTool(session, 'buy', { weapon: 'smg' });
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!), { t: 'buy', weapon: WEAPON.SMG });
  socket.message({ t: 'ev', e: [{ k: 'buy', w: WEAPON.RIFLE, ok: 1 }] });
  socket.message({ t: 'ev', e: [{ k: 'buy', w: WEAPON.SMG, ok: 1 }] });
  assert.deepEqual(JSON.parse((await bought).content[0].text), { weapon: 'smg', bought: true });

  const golden = callTool(session, 'buy', { weapon: 'smg', gold: true });
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!), { t: 'buy', weapon: WEAPON.SMG, gold: true });
  socket.message({ t: 'ev', e: [{ k: 'buy', w: WEAPON.SMG, ok: 1, g: 1 }] });
  assert.deepEqual(JSON.parse((await golden).content[0].text), { weapon: 'smg', bought: true, gold: true });

  const self = createPlayerState();
  self.gold = true;
  self.weapon = WEAPON.PISTOL;
  socket.message({ t: 'snap', time: 200, me: packState(self), ps: [], ad: [] });
  assert.equal(JSON.parse((await callTool(session, 'get_state')).content[0].text).you.gold, true);
  assert.equal((await callTool(session, 'buy', { weapon: 'smg', gold: 1 })).isError, true);

  const refused = callTool(session, 'buy', { weapon: 'lmg' });
  socket.message({ t: 'ev', e: [{ k: 'buy', w: WEAPON.LMG, ok: 0, why: 'late' }] });
  assert.deepEqual(JSON.parse((await refused).content[0].text), { weapon: 'lmg', bought: false, why: 'late' });

  const silent = callTool(session, 'buy', { weapon: 'sniper' });
  advance(1000);
  assert.deepEqual(JSON.parse((await silent).content[0].text), { weapon: 'sniper', bought: false, why: 'no-answer' });
  session.close();
});

test('buy with item armor sends the item request and answers with the server reply', async () => {
  const { session, socket, advance } = await joinedFor(true);
  const bought = callTool(session, 'buy', { item: 'armor' });
  assert.deepEqual(JSON.parse(socket.sent.at(-1)!), { t: 'buy', item: 'armor' });
  socket.message({ t: 'ev', e: [{ k: 'buy', w: WEAPON.SMG, ok: 1 }] });
  socket.message({ t: 'ev', e: [{ k: 'buy', item: 'armor', ok: 1 }] });
  assert.deepEqual(JSON.parse((await bought).content[0].text), { item: 'armor', bought: true });

  const full = callTool(session, 'buy', { item: 'armor' });
  socket.message({ t: 'ev', e: [{ k: 'buy', item: 'armor', ok: 0, why: 'armor-full' }] });
  assert.deepEqual(JSON.parse((await full).content[0].text), { item: 'armor', bought: false, why: 'armor-full' });

  const silent = callTool(session, 'buy', { item: 'armor' });
  advance(1000);
  assert.deepEqual(JSON.parse((await silent).content[0].text), { item: 'armor', bought: false, why: 'no-answer' });

  for (const args of [{}, { item: 'helmet' }, { item: 'armor', weapon: 'smg' }, { item: 'armor', gold: true }]) {
    assert.equal((await callTool(session, 'buy', args)).isError, true, JSON.stringify(args));
  }
  assert.equal(socket.sent.filter((m) => m.includes('"buy"')).length, 3);
  const buy = toolDefinitions.find((tool) => tool.name === 'buy');
  assert.deepEqual(buy?.properties.item, { type: 'string', enum: ['armor'] });
  assert.deepEqual(buy?.required, []);
  session.close();
});

test('the agent buy names are the buy menu weapons, in the same set', () => {
  assert.deepEqual(Array.from(BUY_AGENT_WEAPONS), BUY_MENU_WEAPONS.map((id) => [weaponDef(id).key, id]));
});

test('buy refuses a second purchase while one waits, an unknown weapon, and leaving ends a waiting buy', async () => {
  const { session } = await joinedFor(true);
  const first = callTool(session, 'buy', { weapon: 'rifle' });
  assert.equal((await callTool(session, 'buy', { weapon: 'rifle' })).isError, true);
  assert.equal((await callTool(session, 'buy', { weapon: 'not-a-weapon' })).isError, true);
  session.close();
  assert.deepEqual(JSON.parse((await first).content[0].text), { weapon: 'rifle', bought: false, why: 'no-answer' });
});

async function lootRound(mode: 'lms' | 'gincana' | 'tdm' | 'ctf' | 'defuse' = 'lms') {
  const ctx = setup();
  const joined = ctx.session.join(args);
  ctx.socket.message({ ...welcome, match: { ...welcome.match, mode, map: 2 } });
  await joined;
  const self = createPlayerState();
  self.onGround = true;
  const snap = (lb: unknown[][] = [[7, 30, 0, 0, WEAPON.RIFLE]], time = 200) => ctx.socket.message({
    t: 'snap', time, ack: 0, me: packState(self), ps: [], ad: [], lb, lu: [], lc: [],
  });
  return { ...ctx, self, snap };
}

test('loot perception lists the bags on your floor within 600 units, nearest first, with reach', async () => {
  const { session, snap } = await lootRound();
  snap([[7, 30, 0, 0, WEAPON.RIFLE], [8, 300, 0, 0, WEAPON.SMG], [9, 900, 0, 0, WEAPON.SNIPER], [10, 40, 0, 0, WEAPON.SMG]]);
  const state = JSON.parse(JSON.stringify(session.getState()));
  assert.deepEqual(state.loot.map((b: { id: number }) => b.id), [7, 10, 8]);
  assert.partialDeepStrictEqual(state.loot[0], { id: 7, weapon: weaponDef(WEAPON.RIFLE).name, reachable: true, distance: 30 });
  assert.equal(state.loot[2].reachable, false);
  session.close();
});

test('loot perception is empty without a bag', async () => {
  const { session, snap } = await lootRound('lms');
  snap([]);
  assert.deepEqual(JSON.parse(JSON.stringify(session.getState())).loot, []);
  session.close();
});

test('use takes a bag in reach with one press, and ends on the take the server sends this player', async () => {
  const { session, socket, jobs, snap } = await lootRound();
  snap();
  const taking = session.use();
  for (const fn of [...jobs.values()]) fn();
  const sent = JSON.parse(socket.sent.at(-1)!);
  assert.ok(sent.c.some((c: number[]) => (c[1] & BTN.USE) !== 0));
  socket.message({ t: 'ev', e: [{ k: 'take', id: welcome.id, bag: 7, w: WEAPON.RIFLE, swap: 0 }] });
  assert.deepEqual(await taking, { outcome: 'took', reason: `Took ${weaponDef(WEAPON.RIFLE).name} rounds` });
  assert.partialDeepStrictEqual(session.getState(), { events: [{ k: 'take', id: welcome.id, bag: 7, w: WEAPON.RIFLE, swap: 0 }] });
  session.close();
});

test('use reports a swap by the gun the taker now holds', async () => {
  const { session, socket, snap } = await lootRound();
  snap([[7, 30, 0, 0, WEAPON.SMG]]);
  const taking = session.use();
  socket.message({ t: 'ev', e: [{ k: 'take', id: welcome.id, bag: 7, w: WEAPON.SMG, swap: 1 }] });
  assert.deepEqual(await taking, { outcome: 'took', reason: `Swapped for ${weaponDef(WEAPON.SMG).name}` });
  session.close();
});

test('use gives up after the short window when nothing is taken', async () => {
  const { session, snap, advance } = await lootRound();
  snap();
  const using = session.use();
  advance(LOOT_USE_WINDOW_MS);
  assert.deepEqual(await using, { outcome: 'interrupted', reason: 'No loot taken from the bag in reach' });
  session.close();
});

test('use needs a bag within reach, not just one listed', async () => {
  const { session, snap } = await lootRound();
  snap([]);
  assert.throws(() => session.use(), /No loot bag within reach; move_to one first/);
  snap([[7, 500, 0, 0, WEAPON.RIFLE]]);
  assert.throws(() => session.use(), /No loot bag within reach/);
  session.close();
});

test('use takes a bag in reach in the ZupoCoin modes, before the bomb', async () => {
  for (const mode of ['ctf', 'defuse'] as const) {
    const { session, socket, snap } = await lootRound(mode);
    snap();
    const taking = session.use();
    socket.message({ t: 'ev', e: [{ k: 'take', id: welcome.id, bag: 7, w: WEAPON.RIFLE, swap: 0 }] });
    assert.deepEqual(await taking, { outcome: 'took', reason: `Took ${weaponDef(WEAPON.RIFLE).name} rounds` });
    session.close();
  }
});

test('MCP kill events report a no-scope kill as noScope', async () => {
  const { session, socket } = setup();
  const joining = session.join(args);
  socket.emit('open', {});
  socket.message(welcome);
  await joining;
  socket.message({ t: 'ev', e: [{ k: 'kill', by: 2, to: 1, w: WEAPON.SNIPER, hs: 0, streak: 1, ns: 1 }, { k: 'kill', by: 1, to: 2, w: WEAPON.SNIPER, hs: 0, streak: 1 }] });
  const view = session.getState() as { events: { noScope?: true }[] };
  assert.deepEqual(view.events.map((e) => e.noScope), [true, undefined]);
  session.close();
});

test('MCP kill events report the round first blood as firstBlood', async () => {
  const { session, socket } = setup();
  const joining = session.join(args);
  socket.emit('open', {});
  socket.message(welcome);
  await joining;
  socket.message({ t: 'ev', e: [{ k: 'kill', by: 2, to: 1, w: WEAPON.RIFLE, hs: 0, streak: 1, fb: 1 }, { k: 'kill', by: 1, to: 2, w: WEAPON.RIFLE, hs: 0, streak: 1 }] });
  const view = session.getState() as { events: unknown[] };
  assert.partialDeepStrictEqual(view.events, [
    { k: 'kill', by: 2, to: 1, byName: 'enemy', toName: 'agent', firstBlood: true },
    { k: 'kill', by: 1, to: 2, byName: 'agent', toName: 'enemy' },
  ]);
  assert.equal('firstBlood' in (view.events[1] as object), false);
  session.close();
});

test('choose_loadout is refused in an economy match and sends nothing, and still sends the loadout elsewhere', async () => {
  const economy = await joinedFor(true);
  const refused = await callTool(economy.session, 'choose_loadout', { primary: 'smg' });
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /Loadout is locked in this match/);
  assert.match(refused.content[0].text, /buy/);
  assert.ok(!economy.socket.sent.some((m) => m.includes('"loadout"')));
  economy.session.close();

  const deathmatch = await joinedFor(false);
  await callTool(deathmatch.session, 'choose_loadout', { primary: 'smg' });
  assert.deepEqual(JSON.parse(deathmatch.socket.sent.at(-1)!), { t: 'loadout', primary: WEAPON.SMG });
  deathmatch.session.close();
});

test('MCP advertises table keys for joining, loadout and purchases', () => {
  const loadoutKeys = PRIMARY_CHOICES.map((id) => weaponDef(id).key);
  const buyKeys = BUY_MENU_WEAPONS.map((id) => weaponDef(id).key);
  for (const name of ['join', 'choose_loadout']) {
    assert.deepEqual(toolDefinitions.find((tool) => tool.name === name)?.properties.primary, { type: 'string', enum: loadoutKeys });
  }
  assert.deepEqual(toolDefinitions.find((tool) => tool.name === 'buy')?.properties.weapon, { type: 'string', enum: buyKeys });
});

test('suppressed shots use the same hearing curve at reduced gain', async () => {
  const ctx = await playing(WEAPON.RIFLE);
  ctx.socket.message(shotEvent({ w: WEAPON.HEL, o: [0, 40, -100] }));
  ctx.socket.message(shotEvent({ w: WEAPON.HEIMDALL, o: [0, 40, -100] }));
  ctx.socket.message(shotEvent({ w: WEAPON.HEL, o: [0, 40, -1500] }));
  ctx.socket.message(shotEvent({ w: WEAPON.RIFLE, o: [0, 40, -1500] }));
  const heard = JSON.parse(JSON.stringify(ctx.session.getState())).sounds;
  assert.deepEqual(heard.map(({ weapon, intensity }: { weapon: string; intensity: number }) => [weapon, intensity]), [
    [weaponDef(WEAPON.HEL).name, 0.35],
    [weaponDef(WEAPON.HEIMDALL).name, 0.35],
    [weaponDef(WEAPON.RIFLE).name, 0.16],
  ]);
  assert.ok(heard.every((sound: object) => !('gain' in sound)));
  ctx.session.close();
});

test('get_state.you reports the shield while it is the carried primary', async () => {
  const { session, socket } = await joinedFor(false);
  const state = createPlayerState();
  giveWeapon(state, WEAPON.SHIELD);
  socket.message({ t: 'snap', time: 200, me: packState(state), ps: [[1, 0, 0, 0, 0, 0, RF_ALIVE, 2]], ad: [] });
  assert.equal(JSON.parse(JSON.stringify(session.getState())).you.shield.carried, true);
  giveWeapon(state, WEAPON.RIFLE);
  socket.message({ t: 'snap', time: 300, me: packState(state), ps: [[1, 0, 0, 0, 0, 0, RF_ALIVE, 2]], ad: [] });
  assert.equal(JSON.parse(JSON.stringify(session.getState())).you.shield.carried, false);
});

test('zoom pulses the right button to set the shield pose with a pistol in hand', async (t) => {
  const { call, live, session, socket, tickButtons } = await playing(WEAPON.PISTOL);
  t.after(() => session.close());
  const you = () => JSON.parse(JSON.stringify(session.getState())).you;
  const primary = WEAPON.SHIELD;
  const commands = (): number[][] => JSON.parse(socket.sent.at(-1)!).c;
  const lastCommand = () => commands().at(-1)!;
  const presses = () => commands().filter((command) => command[1] & BTN.ATTACK2);
  live(WEAPON.PISTOL, true, false, { primary });
  assert.equal((await call('zoom', { level: 1 })).isError, undefined);
  tickButtons();
  assert.equal(presses().length, 1);
  const upSeq = presses()[0][0];
  tickButtons();
  const releaseSeq = lastCommand()[0];
  assert.equal(lastCommand()[1] & BTN.ATTACK2, 0);
  assert.deepEqual(you().shield, { carried: true, raised: false });
  live(WEAPON.PISTOL, true, false, { primary, shieldUp: true, attack2Held: true }, upSeq);
  assert.deepEqual(you().shield, { carried: true, raised: true });
  await call('zoom', { level: 0 });
  tickButtons();
  assert.equal(lastCommand()[1] & BTN.ATTACK2, 0);
  live(WEAPON.PISTOL, true, false, { primary, shieldUp: true }, releaseSeq);
  tickButtons();
  assert.equal(presses().length, 1);
  live(WEAPON.PISTOL, true, false, { primary }, lastCommand()[0]);
  assert.deepEqual(you().shield, { carried: true, raised: false });
  assert.equal(you().aiming, false);
  session.close();
});

const matchOn = (map: number, phase: string) => ({ ...welcome.match, map, phase });
const reachable = () => {
  const { x, z } = getMap(0).flagBases[0];
  return { spot: { x, y: 0, z: z + 100 }, target: { kind: 'moveTo', x, z } as const };
};
const livingSnap = (socket: Socket, state: Partial<ReturnType<typeof createPlayerState>> = {}, extra: number[][] = []) => {
  const s = createPlayerState();
  s.health = 100;
  Object.assign(s, state);
  socket.message({ t: 'snap', time: 200, ack: 0, me: packState(s), ps: [[1, s.x, s.y, s.z, 0, 0, RF_ALIVE, s.weapon], ...extra], ad: [] });
};
const deadSnap = (socket: Socket) => socket.message({ t: 'snap', time: 200, ack: 0, me: null, ps: [], ad: [] });
const joinedSession = async () => {
  const ctx = setup();
  const joined = ctx.session.join(args);
  ctx.socket.message(welcome);
  await joined;
  return ctx;
};
const intentOf = (session: GameSession) => (JSON.parse(JSON.stringify(session.getState())) as { you: { intent: { kind: string } } }).you.intent.kind;
const pending = (p: Promise<unknown>) => {
  const state = { settled: false };
  p.then(() => { state.settled = true; }, () => { state.settled = true; });
  return state;
};
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

test('an active hunt survives a map change and walks again once alive on the new map', async () => {
  const { session, socket, jobs } = await joinedSession();
  livingSnap(socket);
  session.setIntent({ kind: 'hunt' });
  socket.message({ t: 'match', match: matchOn(0, 'podium') });
  socket.message({ t: 'match', match: matchOn(1, 'live') });
  assert.equal(intentOf(session), 'hunt');
  deadSnap(socket);
  livingSnap(socket, { dropping: true, onGround: false });
  // A rival gives the hunt a goal; the Escritório has no supply stand to walk to any more.
  livingSnap(socket, { x: 0, y: 0, z: 0, dropping: false, onGround: true }, [[2, 100, 0, 0, 0, 0, RF_ALIVE, 2]]);
  for (let i = 0; i < 3; i++) for (const fn of jobs.values()) fn();
  const buttons = (JSON.parse(socket.sent.at(-1)!).c as number[][]).map((c) => c[1]);
  assert.ok(buttons.some((b) => b & BTN.FWD), 'the pilot walks on the new map, buttons ' + buttons);
  assert.equal(intentOf(session), 'hunt');
});

test('moveTo and attack still end on a map change', async () => {
  const { session, socket } = await joinedSession();
  const { spot, target } = reachable();
  livingSnap(socket, spot);
  session.setIntent(target);
  assert.equal(intentOf(session), 'moveTo');
  socket.message({ t: 'match', match: matchOn(1, 'live') });
  assert.equal(intentOf(session), 'idle');
  socket.message({ t: 'match', match: matchOn(0, 'live') });
  livingSnap(socket, {}, [[2, 100, 0, 0, 0, 0, RF_ALIVE, 2]]);
  session.setIntent({ kind: 'attack', targetId: 2 });
  assert.equal(intentOf(session), 'attack');
  socket.message({ t: 'match', match: matchOn(1, 'live') });
  assert.equal(intentOf(session), 'idle');
});

test('a move_to note does not survive a map change: the intent is idle with no note', async () => {
  const { session, socket } = await playOnShopping({ x: 0, y: 0, z: -450 }, 100);
  const shown = () => jsonOf<{ you: { intent: { kind: string; note?: string } } }>(session.getState()).you.intent;
  const reply = jsonOf<Moved>(session.setIntent({ kind: 'moveTo', x: 0, z: -590, y: 192 }));
  assert.ok(reply.note, 'the shaft note is there');
  assert.equal(shown().note, reply.note);
  socket.message({ t: 'match', match: matchOn(0, 'live') });
  assert.deepEqual(shown(), { kind: 'idle' });
  session.close();
});

test('move_to waits for the first living snapshot, then applies', async () => {
  const { session, socket } = await joinedSession();
  const call = session.setIntentWhenReady(reachable().target);
  const state = pending(call);
  await flush();
  assert.equal(state.settled, false);
  livingSnap(socket, reachable().spot);
  const result = (await call) as { intent: { kind: string } };
  assert.equal(result.intent.kind, 'moveTo');
  assert.equal(intentOf(session), 'moveTo');
});

test('move_to answers at once when a living snapshot is already there', async () => {
  const { session, socket } = await joinedSession();
  livingSnap(socket, reachable().spot);
  const result = (await session.setIntentWhenReady(reachable().target)) as { intent: { kind: string } };
  assert.equal(result.intent.kind, 'moveTo');
});

test('move_to with no snapshot at all fails after the timeout saying none was received', async () => {
  const { session, advance } = await joinedSession();
  const call = session.setIntentWhenReady(reachable().target);
  const rejected = assert.rejects(call, /Waited 8\.0 s.*no snapshot received yet/);
  advance(8000);
  await rejected;
});

test('move_to while dead says the player is waiting to respawn', async () => {
  const { session, socket, advance } = await joinedSession();
  livingSnap(socket);
  deadSnap(socket);
  const call = session.setIntentWhenReady(reachable().target);
  const rejected = assert.rejects(call, /dead and waiting to respawn/);
  advance(8000);
  await rejected;
});

test('move_to on the podium says the match is over', async () => {
  const { session, socket, advance } = await joinedSession();
  livingSnap(socket);
  socket.message({ t: 'match', match: matchOn(0, 'podium') });
  deadSnap(socket);
  const call = session.setIntentWhenReady(reachable().target);
  const rejected = assert.rejects(call, /on the podium/);
  advance(8000);
  await rejected;
});

test('move_to succeeds when the player respawns within the timeout', async () => {
  const { session, socket, advance } = await joinedSession();
  livingSnap(socket);
  deadSnap(socket);
  const call = session.setIntentWhenReady(reachable().target);
  advance(5000);
  livingSnap(socket, reachable().spot);
  assert.equal(((await call) as { intent: { kind: string } }).intent.kind, 'moveTo');
});

test('move_to rejects when the session closes while waiting, and a later hunt supersedes it', async () => {
  const first = await joinedSession();
  const closing = first.session.setIntentWhenReady(reachable().target);
  const closed = assert.rejects(closing, /Left game/);
  first.session.close();
  await closed;
  const second = await joinedSession();
  const waiting = second.session.setIntentWhenReady(reachable().target);
  const superseded = assert.rejects(waiting, /Superseded/);
  second.session.setIntent({ kind: 'hunt' });
  await superseded;
  assert.equal(intentOf(second.session), 'hunt');
});

// The playtester's first life on the Escritório (retest of 2026-12-07, /workspace/respawn-retest/samples.jsonl):
// spawn in the skydive at [357, 1000, 923], landed near [35, 0, 90]. The goal [-1064, 632] is a ground node that the
// check calls unreachable from the air (the goal floor is the player's height, so it snaps to a high ledge) and reachable
// once landed.
const escritorioSpawn = { x: 357, y: 1000, z: 923, dropping: true, onGround: false };
const escritorioLanded = { x: 35, y: 0, z: 90, dropping: false, onGround: true };
const escritorioGoal = { kind: 'moveTo', x: -1064, z: 632 } as const;
const onEscritorio = async () => {
  const ctx = await joinedSession();
  ctx.socket.message({ t: 'match', match: matchOn(1, 'live') });
  return ctx;
};

test('the synchronous move_to check fails in the skydive for a goal that works once landed (the retest case)', async () => {
  const { session, socket } = await onEscritorio();
  livingSnap(socket, escritorioSpawn);
  assert.throws(() => session.setIntent(escritorioGoal), /Target unreachable on navigation grid/);
  livingSnap(socket, escritorioLanded);
  assert.doesNotThrow(() => session.setIntent(escritorioGoal));
  session.close();
});

test('move_to in the skydive waits for the landing, then applies a goal that is reachable once landed', async () => {
  const { session, socket } = await onEscritorio();
  livingSnap(socket, escritorioSpawn);
  const call = session.setIntentWhenReady(escritorioGoal);
  const state = pending(call);
  await flush();
  assert.equal(state.settled, false, 'does not fail while skydiving');
  livingSnap(socket, { ...escritorioSpawn, y: 400 });
  await flush();
  assert.equal(state.settled, false, 'still skydiving');
  livingSnap(socket, escritorioLanded);
  assert.equal(((await call) as { intent: { kind: string } }).intent.kind, 'moveTo');
  assert.equal(intentOf(session), 'moveTo');
  session.close();
});

test('move_to with y in the skydive does not wait for the landing', async () => {
  const { session, socket } = await onEscritorio();
  livingSnap(socket, escritorioSpawn);
  const result = (await session.setIntentWhenReady({ ...escritorioGoal, y: 0 })) as { intent: { kind: string } };
  assert.equal(result.intent.kind, 'moveTo');
  session.close();
});

test('move_to still skydiving after the timeout says the check ran in the skydive', async () => {
  const { session, socket, advance } = await onEscritorio();
  livingSnap(socket, escritorioSpawn);
  const call = session.setIntentWhenReady(escritorioGoal);
  const rejected = assert.rejects(call, /Target unreachable on navigation grid: checked while you were still skydiving, waited 8\.0 s/);
  advance(8000);
  await rejected;
  session.close();
});

test('move_to still skydiving after the timeout also marks a "no standing spot" refusal as checked in the skydive', async () => {
  const { session, socket, advance } = await onEscritorio();
  livingSnap(socket, { x: 9000, y: 1000, z: 9000, dropping: true, onGround: false });
  const rejected = assert.rejects(session.setIntentWhenReady(escritorioGoal), /No standing spot found for you.*: checked while you were still skydiving, waited 8\.0 s/);
  advance(8000);
  await rejected;
  session.close();
});

/** A session standing at `at` on map index `map`, as the MCP pilot of a player who just landed. */
async function playOnMap(map: number, at: { x: number; y: number; z: number }, extra: Partial<ReturnType<typeof createPlayerState>> = {}) {
  const harness = setup();
  const joined = harness.session.join(args);
  harness.socket.emit('open', {});
  harness.socket.message({ ...welcome, match: { ...welcome.match, map } });
  await joined;
  livingSnap(harness.socket, { ...at, onGround: true, dropping: false, ...extra });
  return harness;
}
const refusal = (session: GameSession, goal: { x: number; z: number; y?: number }): string => {
  try {
    session.setIntent({ kind: 'moveTo', ...goal });
  } catch (e) {
    return (e as Error).message;
  }
  return '';
};
/** The floors a refusal lists, read from inside its brackets so the "at y=N" before them is not taken for a floor. */
const listedFloors = (message: string): { y: number; walkable: boolean }[] => {
  const after = message.split('Floors with ground near that x,z: ')[1] ?? '';
  const list = after.startsWith('[') ? after.slice(0, after.indexOf(']')) : after;
  return [...list.matchAll(/y=(-?\d+)\W+(walkable|not reachable)/g)].map((m) => ({ y: Number(m[1]), walkable: m[2] === 'walkable' }));
};
const floorLine = (floors: { y: number; walkable: boolean }[]) => floors.map((f) => `${f.y}:${f.walkable}`).join(',');

test('move_to still refuses, with the floors it can be asked for, where no standable spot is near enough', async () => {
  const forja = await playOnMap(0, { x: 900, y: 0, z: 300 });
  // Bigorna centre asked at the ground: the only spots within the radius are on the y=96 platform, which is another floor; its top is ground but is not reachable on foot
  const core = refusal(forja.session, { x: 0, z: 0, y: 0 });
  assert.match(core, /^Target intersects solid map geometry at y=0 \(/);
  assert.equal(floorLine(listedFloors(core)), '208:false');
  // the airdrop spot on the platform is accepted with y 96 (no snap: it is standable there)
  const accepted = forja.session.setIntent({ kind: 'moveTo', x: 0, z: -160, y: 96 }) as { intent: { y: number }; snapped?: unknown };
  assert.ok(Math.abs(accepted.intent.y - 96) <= 16);
  assert.equal(accepted.snapped, undefined);
  // Poleiro: a perch only a glider lands on; asked at its own floor the grid has no route
  assert.equal(
    refusal(forja.session, { x: 288, z: -1312, y: 232 }),
    'Target unreachable on navigation grid. Floors with ground near that x,z: [y=232 not reachable on foot from here; y=256 not reachable on foot from here]',
  );
  // a Contêiner roof is a floor of its own
  const accepted104 = forja.session.setIntent({ kind: 'moveTo', x: 1040, z: -512, y: 104 }) as { intent: { y: number } };
  assert.ok(Math.abs(accepted104.intent.y - 104) <= 16);
  // out of the map there is no ground at all, so the grid really is the reason
  assert.equal(refusal(forja.session, { x: 1900, z: 0, y: 0 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  forja.session.close();
});

test('judgeOtherFloors takes the reachable floor nearest the agent height first, ties to the lower, and none when no floor is ok', () => {
  const roof = node(0, 0, 216, 0);
  const ground = node(1, 0, 0, 0);
  const platform = node(2, 0, 96, 0);
  const far = judgeOtherFloors(stubGrid([roof, ground, platform], [ground, platform]), stubWorld(), roof, 0, 0, 216);
  assert.equal(far?.end.y, 96, 'the platform is nearer the roof than the ground');
  const low = node(3, 0, 80, 0);
  const high = node(4, 0, 120, 0);
  const tie = judgeOtherFloors(stubGrid([roof, low, high], [low, high]), stubWorld(), roof, 0, 0, 100);
  assert.equal(tie?.end.y, 80, 'equal distance from the agent: the lower floor');
  assert.equal(judgeOtherFloors(stubGrid([roof, ground], []), stubWorld(), roof, 0, 0, 216), undefined);
});

test('a roof start whose other floors the walk does not reach is still refused, with those floors listed', async () => {
  // the Bigorna roof (y 216): the core top at 208 is the only floor with ground near (0,0), and it is not on foot from the roof
  const { session } = await playOnMap(0, { x: 0, y: 216, z: -160 });
  assert.equal(refusal(session, { x: 0, z: 0 }), 'Target unreachable on navigation grid. Floors with ground near that x,z: [y=208 not reachable on foot from here]');
  assert.equal(refusal(session, { x: 1900, z: 0 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  session.close();
});

test('with y given, a roof start gets the refusal of the floor asked, as the ground does', async () => {
  const roof = await playOnMap(0, { x: 0, y: 216, z: -160 });
  assert.match(refusal(roof.session, { x: 0, z: 0, y: 0 }), /^Target intersects solid map geometry at y=0 \(/);
  roof.session.close();
});

type MoveReply = { intent: { x: number; z: number; y?: number; note?: string }; distance: number; note?: string; snapped?: { from: { x: number; z: number; y?: number }; to: { x: number; z: number; y: number }; offsetUnits: number } };
/** The texts move_to refuses with. */
const MOVE_TO_REFUSAL = /^(Target (intersects solid|unreachable)|No floor near|No standing spot)/;
/** Whether move_to moved the target to another spot; a refusal is not a move. */
const moved = (session: GameSession, goal: { x: number; z: number; y?: number }): boolean => {
  try {
    return !!move(session, goal).snapped;
  } catch (e) {
    // a refusal is "not moved"; any other failure is a bug and must not hide here
    if (e instanceof Error && MOVE_TO_REFUSAL.test(e.message)) return false;
    throw e;
  }
};
const move = (session: GameSession, goal: { x: number; z: number; y?: number }) => session.setIntent({ kind: 'moveTo', ...goal }) as MoveReply;

test('moved() treats a known refusal as not moved and rethrows any other failure', () => {
  const failing = (error: Error) => ({ setIntent: () => { throw error; } }) as unknown as GameSession;
  for (const text of ['Target intersects solid map geometry at y=0 (a wall)', 'Target unreachable on navigation grid', 'No floor near y=192 at that x,z (the nearest is at y=0)'])
    assert.equal(moved(failing(new Error(text)), { x: 0, z: 0 }), false, text);
  const bug = new TypeError("Cannot read properties of undefined (reading 'x')");
  assert.throws(() => moved(failing(bug), { x: 0, z: 0 }), (e) => e === bug);
  assert.throws(() => moved(failing(new Error('Socket closed')), { x: 0, z: 0 }), /Socket closed/);
});

test('a landmark inside the Bigorna is moved to the platform step around it, with a note, the offset and the stored intent', async () => {
  const { session } = await playOnMap(0, { x: 900, y: 0, z: 300 });
  const reply = move(session, { x: 0, z: 0 });
  assert.equal(reply.intent.y, 96);
  assert.deepEqual(reply.snapped, { from: { x: 0, z: 0 }, to: { x: reply.intent.x, z: reply.intent.z, y: 96 }, offsetUnits: 76 });
  assert.match(reply.note ?? '', /^target \(0, 0\) is inside solid geometry at y=0: moved to the nearest reachable standable spot, \(-72, -24\) at y=96, 76 units away/);
  assert.equal(reply.intent.note, reply.note);
  assert.equal(reply.distance, Math.hypot(reply.intent.x - 900, reply.intent.z - 300));
  const state = session.getState() as { you: { intent: { note?: string; y?: number } } };
  assert.equal(state.you.intent.note, reply.note);
  assert.equal(state.you.intent.y, 96);
  session.close();
});

test('a Contêiner landmark inside the box goes to the ground beside it, not to the roof', async () => {
  const { session } = await playOnMap(0, { x: 900, y: 0, z: 300 });
  const reply = move(session, { x: 1040, z: -512 });
  assert.equal(reply.intent.y, 0);
  assert.equal(reply.snapped?.offsetUnits, 88);
  session.close();
});

test('a solid target with y asked only snaps to a spot on that floor, and refuses when none is near', async () => {
  const { session } = await playOnMap(0, { x: 900, y: 0, z: 300 });
  // y=96 is the platform: the spot at 76 units is on it
  assert.equal(move(session, { x: 0, z: 0, y: 96 }).intent.y, 96);
  // y=0: the platform steps near the Bigorna are not that floor
  assert.match(refusal(session, { x: 0, z: 0, y: 0 }), /^Target intersects solid map geometry at y=0 \(/);
  session.close();
});

test('a target deeper in a solid than the snap radius keeps the solid refusal byte for byte', async () => {
  const idx = getMaps().findIndex((m) => m.id === 'escritorio');
  const flag = getMaps()[idx].flagBases[0];
  const { session } = await playOnMap(idx, { x: flag.x, y: 0, z: flag.z });
  assert.equal(
    refusal(session, { x: -1500, z: -1276 }),
    "Target intersects solid map geometry at y=0 (a wall, a stair or escalator body, or a planted bug's desk); move about 45 units off",
  );
  assert.ok(MOVE_TO_SNAP_RADIUS_UNITS === 160);
  session.close();
});

test('wrong-floor, plain unreachable, outside-the-map and lava targets are refused and never snapped', async () => {
  const forja = await playOnMap(0, { x: 900, y: 0, z: 300 });
  // wrong floor: ground is at 0 there, y=100 is not
  assert.match(refusal(forja.session, { x: 900, z: -300, y: 400 }), /^No floor near y=400 at that x,z \(the nearest is at y=\d+\)$/);
  // no path: the perch is ground that only a glider reaches
  assert.match(refusal(forja.session, { x: 288, z: -1312, y: 232 }), /^Target unreachable on navigation grid/);
  // outside the map
  assert.equal(refusal(forja.session, { x: 1900, z: 0, y: 0 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  forja.session.close();
  const lava = getMaps().findIndex((m) => m.id === 'forja-vulcao');
  const volcano = await playOnMap(lava, { x: 900, y: 0, z: 300 });
  assert.equal(refusal(volcano.session, { x: 0, z: 0, y: 192 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  volcano.session.close();
});

const SNAP_NOTE = (from: string, to: string, offset: number) =>
  `target (${from}) is inside solid geometry at y=0: moved to the nearest reachable standable spot, (${to}) at y=0, ${offset} units away`;

test('a target outside the map that lies in the boundary wall is moved inside, with a note, snapped and the stored intent', async () => {
  const { session } = await playOnMap(0, { x: 900, y: 0, z: 300 });
  for (const y of [undefined, 0]) {
    const reply = move(session, { x: -1600, z: -1600, ...(y !== undefined && { y }) });
    assert.deepEqual(reply.snapped, { from: { x: -1600, z: -1600, ...(y !== undefined && { y }) }, to: { x: -1512, z: -1512, y: 0 }, offsetUnits: 124 });
    assert.equal(reply.intent.x, -1512);
    assert.equal(reply.intent.z, -1512);
    assert.equal(reply.intent.y, 0);
    assert.equal(reply.note, SNAP_NOTE('-1600, -1600', '-1512, -1512', 124));
    const state = session.getState() as { you: { intent: { note?: string } } };
    assert.equal(state.you.intent.note, reply.note);
  }
  session.close();
  const idx = getMaps().findIndex((m) => m.id === 'escritorio');
  const flag = getMaps()[idx].flagBases[0];
  const office = await playOnMap(idx, { x: flag.x, y: 0, z: flag.z });
  const reply = move(office.session, { x: 103, z: -1100 });
  assert.deepEqual(reply.snapped, { from: { x: 103, z: -1100 }, to: { x: 88, z: -1000, y: 0 }, offsetUnits: 101 });
  office.session.close();
});

test('an outside target is refused when the wall has no standable spot within the radius, or when there is no wall or ground at all', async () => {
  const { session } = await playOnMap(0, { x: 900, y: 0, z: 300 });
  // in the wall but farther than the radius from every reachable standable spot
  assert.match(refusal(session, { x: -1700, z: -1700 }), /^Target intersects solid map geometry at y=0 \(/);
  // beyond the outer face of the wall: not solid and no ground within 72 units
  assert.equal(refusal(session, { x: 1900, z: 0, y: 0 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  assert.equal(refusal(session, { x: 9000, z: 9000 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  session.close();
  const idx = getMaps().findIndex((m) => m.id === 'escritorio');
  const flag = getMaps()[idx].flagBases[0];
  const office = await playOnMap(idx, { x: flag.x, y: 0, z: flag.z });
  assert.equal(refusal(office.session, { x: -1600, z: -1600 }), 'Target unreachable on navigation grid (outside the map or in lava)');
  office.session.close();
});

test('every move_to target around and beyond the map is classified by the rules alone: snapped to a cheapest qualifying spot, refused as solid, or unreachable', async () => {
  // the radius the docs state, kept as its own literal so a change of the constant cannot move the oracle with it
  const DOCUMENTED_SNAP_RADIUS_UNITS = 160;
  const counts: Record<string, { snapped: number; solidRefused: number; unreachable: number }> = {};
  for (const [index, map] of getMaps().entries()) {
    const world = new CollisionWorld(map);
    const nav = new NavGrid(world, map);
    const reach = { x: Math.max(...nav.nodes.map((n) => Math.abs(n.x))) + 72, z: Math.max(...nav.nodes.map((n) => Math.abs(n.z))) + 72 };
    const flag = map.flagBases[0];
    const from = nav.nearest(flag.x, 0, flag.z)!;
    const walkable = new Set(nav.reachableFrom(from).map((n) => n.id));
    const { session } = await playOnMap(index, { x: flag.x, y: 0, z: flag.z });
    const seen = (counts[map.id] = { snapped: 0, solidRefused: 0, unreachable: 0 });
    // The seal around a map is 256 units thick: the sweep of the large base goes past it too, on a coarser grid to stay quick.
    const step = map.id === 'base' ? 80 : 40;
    const edge = { x: Math.max(2400, reach.x + 440), z: Math.max(2400, reach.z + 440) };
    for (let x = -edge.x; x <= edge.x; x += step) {
      for (let z = -edge.z; z <= edge.z; z += step) {
        // only targets with no grid node within 72 units, so a plain accept is impossible and any accept is a snap
        if (Math.abs(x) <= reach.x && Math.abs(z) <= reach.z) continue;
        const solid = world.withDoorsOpen(() => world.hullOverlaps(x, 0.1, z, STAND_HEIGHT));
        const qualifying = solid
          ? nav.nodes.filter(
              (n) =>
                walkable.has(n.id) &&
                Math.hypot(n.x - x, n.z - z) <= DOCUMENTED_SNAP_RADIUS_UNITS &&
                !map.lifts.some((l) => inFootprint(l, n.x, n.z)) &&
                !world.withDoorsOpen(() => world.hullOverlaps(n.x, n.y + 0.1, n.z, STAND_HEIGHT)),
            )
          : [];
        const cost = (n: NavNode) => Math.hypot(n.x - x, n.z - z) + Math.abs(n.y);
        let reply: MoveReply | null = null;
        let message = '';
        try {
          reply = move(session, { x, z });
        } catch (e) {
          message = (e as Error).message;
        }
        const where = `${map.id} ${x},${z}`;
        if (solid && qualifying.length > 0) {
          assert.ok(reply?.snapped && reply.note, `${where}: solid with ${qualifying.length} qualifying spot(s) must snap, got: ${message}`);
          const { to } = reply.snapped;
          const picked = qualifying.find((n) => n.x === to.x && n.y === to.y && n.z === to.z);
          assert.ok(picked, `${where}: snapped to ${JSON.stringify(to)}, which no rule allows`);
          assert.ok(cost(picked) <= Math.min(...qualifying.map(cost)) + 1e-9, `${where}: a cheaper spot exists`);
          seen.snapped++;
        } else if (solid) {
          assert.match(message, /^Target intersects solid map geometry at y=0 \(/, `${where}: solid with no spot must be refused as solid, got ${reply ? 'a snap' : message}`);
          seen.solidRefused++;
        } else {
          assert.equal(message, 'Target unreachable on navigation grid (outside the map or in lava)', `${where}: not solid, so unreachable${reply ? ' (it was accepted)' : ''}`);
          seen.unreachable++;
        }
      }
    }
    session.close();
  }
  // Measured on the 40-unit sweep: snapped 644, solidRefused 1396, unreachable 6360 on every map but the Escritório (440, 1302,
  // 9348) and the Base Militar (about 230, 550, 1000 on its 80-unit sweep, a quarter of 930, 2200, 4020). Each minimum is about half of that, so a rule that quietly stops snapping or refusing cannot pass on an empty sweep.
  const minimum = { snapped: 320, solidRefused: 690, unreachable: 3180 };
  const office = { snapped: 220, solidRefused: 650, unreachable: 4670 };
  const base = { snapped: 115, solidRefused: 275, unreachable: 500 };
  for (const [id, seen] of Object.entries(counts)) {
    const floor = id === 'escritorio' ? office : id === 'base' ? base : minimum;
    for (const key of ['snapped', 'solidRefused', 'unreachable'] as const) assert.ok(seen[key] >= floor[key], `${id}: ${key} ${seen[key]} < ${floor[key]}`);
  }
});

test('an out-of-map target with a ground node within 72 units but the y of another floor is refused as "No floor near", and one in the wall with no spot on that floor as solid', async () => {
  for (const id of ['shopping', 'shopping-natal']) {
    const index = getMaps().findIndex((m) => m.id === id);
    const { session } = await playOnMap(index, { x: 0, y: 0, z: -450 });
    // outside the walls, within 72 units of a ground node
    assert.equal(refusal(session, { x: 1518, z: -1504, y: 192 }), 'No floor near y=192 at that x,z (the nearest is at y=0)', id);
    // in the wall, the food court deck has no node within the snap radius
    assert.match(refusal(session, { x: -1800, z: -1800, y: 192 }), /^Target intersects solid map geometry at y=192 \(/, id);
    session.close();
  }
});

test('move_to without y while skydiving over a solid is not snapped', async () => {
  const { session, socket } = await onEscritorio();
  livingSnap(socket, escritorioSpawn);
  assert.equal(refusal(session, { x: 0, z: 0 }), 'Target unreachable on navigation grid');
  // beyond the walls the point is inside the roof's clip column at skydive height: still not called solid
  assert.equal(refusal(session, { x: -1500, z: -1300 }), 'Target unreachable on navigation grid');
  // landed, the same point is inside a solid and is moved
  livingSnap(socket, escritorioLanded);
  assert.ok(move(session, { x: 0, z: 0 }).snapped);
  session.close();
});

test('move_to without y while skydiving never hands the pilot a point inside a solid', async () => {
  for (const id of ['escritorio', 'forja', 'shopping']) {
    const idx = getMaps().findIndex((m) => m.id === id);
    const map = getMaps()[idx];
    const world = new CollisionWorld(map);
    const nav = new NavGrid(world, map);
    const { session } = await playOnMap(idx, { x: 0, y: 0, z: 0 }, { y: 1000, dropping: true, onGround: false });
    let accepted = 0;
    let refusedSolid = 0;
    for (let x = -1400; x <= 1400; x += 56) {
      for (let z = -1400; z <= 1400; z += 56) {
        let reply: MoveReply;
        try {
          reply = move(session, { x, z });
        } catch (e) {
          if (/intersects solid/.test((e as Error).message)) refusedSolid++;
          continue;
        }
        accepted++;
        assert.equal(reply.snapped, undefined, `${id} ${x},${z}: no snap in the air`);
        const end = nav.nearest(reply.intent.x, 1000, reply.intent.z)!;
        assert.ok(!world.withDoorsOpen(() => world.hullOverlaps(reply.intent.x, end.y + 0.1, reply.intent.z, STAND_HEIGHT)), `${id} ${x},${z}: accepted inside a solid at y=${end.y}`);
      }
    }
    assert.ok(accepted > 0, `${id}: nothing accepted`);
    session.close();
  }
});

test('a solid target beside a lift shaft is never moved into the shaft', async () => {
  const idx = getMaps().findIndex((m) => m.id === 'shopping');
  const map = getMaps()[idx];
  const { session } = await playOnMap(idx, { x: 0, y: 0, z: -450 });
  let snaps = 0;
  for (const x of [-70, -64, -58, -52, 52, 58, 64]) {
    for (const z of [-616, -565, -668]) {
      const reply = move(session, { x, z, y: 0 });
      if (!reply.snapped) continue;
      snaps++;
      assert.ok(!map.lifts.some((l) => inFootprint(l, reply.snapped!.to.x, reply.snapped!.to.z)), `${x},${z} snapped into a shaft: ${JSON.stringify(reply.snapped)}`);
    }
  }
  assert.ok(snaps >= 10, `only ${snaps} snaps`);
  session.close();
});

/** A grid and world of plain stubs, so the pure rules can be pinned without a map: nodes are listed, everything is reachable and open. */
const stubGrid = (nodes: NavNode[], reachable: NavNode[] = nodes) => {
  const nearest = (_x: number, y: number) => nodes.reduce((a, c) => (Math.abs(c.y - y) < Math.abs(a.y - y) ? c : a));
  // no lift shaft in a stub: a node within NAV_SNAP_UNITS of the point is the answer, as `NavGrid.standTarget` gives it
  const standTarget = (x: number, y: number, z: number) => {
    const node = nearest(x, y);
    return Math.hypot(node.x - x, node.z - z) > 72 ? null : { node, moved: false, requestedInShaft: false };
  };
  return { nodes, reachableFrom: () => reachable, nearest, standTarget, floorsAt: () => nodes.map((n) => n.y) } as unknown as NavGrid;
};
const stubWorld = (floors: number[] = []) =>
  ({ map: { lifts: [], floors: floors.map((y) => ({ y, name: `f${y}` })) }, withDoorsOpen: <T>(f: () => T) => f(), hullOverlaps: () => false }) as unknown as CollisionWorld;
const node = (id: number, x: number, y: number, z: number): NavNode => ({ id, x, y, z, edges: [] });

test('snapToStandable breaks equal costs by the smaller height gap, then the smaller id, whatever the scan order', () => {
  // cost 100 each: horizontal 100 + gap 0, and horizontal 60 + gap 40
  const flat = node(9, 100, 0, 0);
  const high = node(1, 60, 40, 0);
  const start = node(0, 500, 0, 500);
  for (const order of [[flat, high], [high, flat]]) {
    const hit = snapToStandable(stubGrid(order), stubWorld(), start, 0, 0, 0, undefined);
    assert.equal(hit?.node.id, 9, 'the smaller height gap wins over the smaller id');
  }
  const left = node(7, -100, 0, 0);
  const right = node(3, 100, 0, 0);
  for (const order of [[left, right], [right, left]]) {
    assert.equal(snapToStandable(stubGrid(order), stubWorld(), start, 0, 0, 0, undefined)?.node.id, 3, 'the lower id wins a full tie');
  }
  assert.equal(snapToStandable(stubGrid([node(1, 161, 0, 0)]), stubWorld(), start, 0, 0, 0, undefined), null, 'beyond the radius');
});

test('snapToStandable takes a node at the radius and refuses one just past it', () => {
  const start = node(0, 500, 0, 500);
  for (const distance of [159, 160]) {
    const hit = snapToStandable(stubGrid([node(1, 0, 0, distance)]), stubWorld(), start, 0, 0, 0, undefined);
    assert.equal(hit?.node.id, 1, `a node ${distance} units away is in reach`);
    assert.equal(hit?.offsetUnits, distance);
  }
  assert.equal(snapToStandable(stubGrid([node(1, 0, 0, 161)]), stubWorld(), start, 0, 0, 0, undefined), null, 'a node 161 units away is not');
  assert.equal(MOVE_TO_SNAP_RADIUS_UNITS, 160, 'the radius the docs state');
});

test('snapToStandable weighs the height gap against the horizontal distance', () => {
  const start = node(0, 500, 0, 500);
  const nearButHigh = node(1, 50, 200, 0); // cost 50 + 200
  const farButLevel = node(2, 100, 0, 0); // cost 100
  assert.equal(snapToStandable(stubGrid([nearButHigh, farButLevel]), stubWorld(), start, 0, 0, 0, undefined)?.node.id, 2);
  assert.equal(snapToStandable(stubGrid([nearButHigh, farButLevel]), stubWorld(), start, 0, 0, 200, undefined)?.node.id, 1);
});

test('every node of every map grid has room for a standing hull with the lift doors open, which the snap relies on', () => {
  for (const map of getMaps()) {
    const world = new CollisionWorld(map);
    const blocked = new NavGrid(world, map).nodes.filter((n) => world.withDoorsOpen(() => world.hullOverlaps(n.x, n.y + 0.1, n.z, STAND_HEIGHT)));
    assert.equal(blocked.length, 0, `${map.id}: ${blocked.length} nodes without room`);
  }
});

test('snapToStandable skips nodes the walker cannot reach and lift shafts', () => {
  const start = node(0, 500, 0, 500);
  const near = node(1, 10, 0, 0);
  const far = node(2, 120, 0, 0);
  assert.equal(snapToStandable(stubGrid([near, far], [far]), stubWorld(), start, 0, 0, 0, undefined)?.node.id, 2, 'unreachable');
  const shaft = { ...stubWorld(), map: { lifts: [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20, stops: [0], doors: [] }], floors: [] } } as unknown as CollisionWorld;
  assert.equal(snapToStandable(stubGrid([near, far]), shaft, start, 0, 0, 0, undefined)?.node.id, 2, 'lift shaft');
});

test('the move_to snap agrees with an independent oracle on every map, many starts and many targets', async () => {
  const samples = { snapped: 0, refusedSolid: 0, refusedOther: 0, withY: 0 };
  for (const [index, map] of getMaps().entries()) {
    const world = new CollisionWorld(map);
    const nav = new NavGrid(world, map);
    const flag = map.flagBases[0];
    const starts = [{ x: flag.x, y: 0, z: flag.z }, { x: -flag.x, y: 0, z: -flag.z }, ...(map.defuseBases ? [map.defuseBases[0]] : [])];
    for (const start of starts) {
      const { session } = await playOnMap(index, start);
      const from = nav.nearest(start.x, start.y, start.z)!;
      const reach = new Set(nav.reachableFrom(from).map((n) => n.id));
      /** Every node move_to may snap to, by the rules alone: reachable, in radius, on the asked floor, in the open, off lava and out of a shaft. */
      const qualifying = (x: number, z: number, y: number | undefined) =>
        nav.nodes.filter(
          (n) =>
            reach.has(n.id) &&
            Math.hypot(n.x - x, n.z - z) <= MOVE_TO_SNAP_RADIUS_UNITS &&
            (y === undefined || Math.abs(n.y - y) <= MOVE_TO_FLOOR_SLACK_UNITS) &&
            !map.lifts.some((l) => inFootprint(l, n.x, n.z)) &&
            !lavaAt(map, n.x, n.y, n.z) &&
            !world.withDoorsOpen(() => world.hullOverlaps(n.x, n.y + 0.1, n.z, STAND_HEIGHT)),
        );
      const cost = (n: NavNode, x: number, z: number, floorY: number) => Math.hypot(n.x - x, n.z - z) + Math.abs(n.y - floorY);
      const named = map.floors.map((f) => f.y);
      for (let x = -1400 + (index % 3) * 23; x <= 1400; x += 140) {
        for (let z = -1400 + (index % 2) * 31; z <= 1400; z += 140) {
          for (const y of [undefined, ...(x % 280 === 0 ? named : [])]) {
            const floorY = y ?? from.y;
            let reply: MoveReply | null = null;
            let message = '';
            try {
              reply = move(session, { x, z, ...(y === undefined ? {} : { y }) });
            } catch (e) {
              message = (e as Error).message;
            }
            const near = qualifying(x, z, y);
            if (reply?.snapped) {
              samples.snapped++;
              if (y !== undefined) samples.withY++;
              const to = reply.snapped.to;
              const picked = near.find((n) => n.x === to.x && n.y === to.y && n.z === to.z);
              assert.ok(picked, `${map.id} ${x},${z},${y}: snapped to ${JSON.stringify(to)} which no rule allows`);
              const best = Math.min(...near.map((n) => cost(n, x, z, floorY)));
              assert.ok(cost(picked, x, z, floorY) <= best + 1e-9, `${map.id} ${x},${z},${y}: a cheaper spot exists`);
              assert.equal(reply.snapped.offsetUnits, Math.round(Math.hypot(to.x - x, to.z - z)));
              assert.equal(reply.intent.y, to.y);
              // idempotent: asked for the snapped spot itself, nothing is moved
              const again = move(session, { x: to.x, z: to.z, y: to.y });
              assert.equal(again.note, undefined, `${map.id} ${x},${z}: the snapped spot is not accepted as it is`);
            } else if (/intersects solid/.test(message)) {
              samples.refusedSolid++;
              assert.equal(near.length, 0, `${map.id} ${x},${z},${y}: refused as solid but ${near.length} spot(s) qualify`);
            } else {
              // the only notes an unsnapped accept may carry are the lift shaft rule's and the other-floor rule's (no y asked)
              if (reply?.note !== undefined) {
                assert.match(reply.note, /the lift shaft, where the cab carries you away: moved to the exit of floor|is not reachable from your height y=\d+: using floor y=\d+, the nearest other floor the walk reaches/, `${map.id} ${x},${z},${y}: ${reply.note}`);
                assert.ok(!map.lifts.some((l) => inFootprint(l, reply.intent.x, reply.intent.z)), `${map.id} ${x},${z},${y}: left in the shaft`);
              }
              if (reply) {
                // accepted as it is: its spot really has room
                const standY = reply.intent.y ?? nav.standTarget(x, y ?? start.y, z)!.node!.y;
                assert.ok(!world.withDoorsOpen(() => world.hullOverlaps(reply.intent.x, standY + 0.1, reply.intent.z, STAND_HEIGHT)), `${map.id} ${x},${z},${y}: accepted inside a solid at y=${standY}`);
              } else if (!/No floor near/.test(message)) {
                // a refusal that is not the solid one must not hide a snappable solid target behind "unreachable"
                samples.refusedOther++;
                const solidThere = world.withDoorsOpen(() => world.hullOverlaps(x, (y ?? start.y) + 0.1, z, STAND_HEIGHT));
                assert.ok(!solidThere, `${map.id} ${x},${z},${y}: solid at its floor but refused as: ${message} (${near.length} spot(s) qualify)`);
              }
            }
          }
        }
      }
      session.close();
    }
  }
  assert.ok(samples.refusedOther > 100, JSON.stringify(samples));
  assert.ok(samples.snapped > 100 && samples.withY > 10 && samples.refusedSolid > 5, JSON.stringify(samples));
});

test('move_to to a snapped spot is accepted as it is, with no note', async () => {
  const { session } = await playOnMap(0, { x: 900, y: 0, z: 300 });
  const first = move(session, { x: 0, z: 0 });
  const second = move(session, { x: first.intent.x, z: first.intent.z, y: first.intent.y });
  assert.equal(second.note, undefined);
  assert.equal(second.snapped, undefined);
  session.close();
});

test('a player with no standing spot on the grid is told so, and the target is not blamed', async () => {
  const { session } = await playOnMap(0, { x: 5000, y: 900, z: 5000 });
  assert.equal(
    refusal(session, { x: 0, z: 0 }),
    'No standing spot found for you on the navigation grid (you are not on walkable ground yet); retry after landing',
  );
  assert.deepEqual(judgeMoveTo(stubGrid([node(1, 0, 0, 0)]), stubWorld(), null, 0, 0, 0, undefined), { kind: 'no-start' });
  session.close();
});

/** Twelve stacked floors at x,z = 0,0, one per 100 units; `walkable` of them (from the bottom) are reachable from the start. */
const stackedFloors = (walkable: number, named: number[]) => {
  const nodes = Array.from({ length: 12 }, (_, i) => node(i, 0, i * 100, 0));
  return { nav: stubGrid(nodes, nodes.slice(0, walkable)), world: stubWorld(named), start: node(99, 0, 0, 0) };
};
const floorsOf = (text: string) => [...text.matchAll(/y=(\d+) (walkable|not)/g)].map((m) => `${m[1]}:${m[2] === 'walkable'}`).join(',');

test('floorsNear caps the unreachable floors at the listing limit and never drops a walkable one', () => {
  const few = stackedFloors(3, []);
  assert.equal(floorsOf(floorsNear(few.nav, few.world, few.start, 0, 0)), '0:true,100:true,200:true,300:false,400:false,500:false,600:false,700:false');
  const many = stackedFloors(10, []);
  assert.equal(floorsOf(floorsNear(many.nav, many.world, many.start, 0, 0)), Array.from({ length: 10 }, (_, i) => `${i * 100}:true`).join(','), 'ten walkable floors all stay, no unreachable one is added');
});

test('floorsNear lists the named floors first among the unreachable ones, then sorts by height', () => {
  const { nav, world, start } = stackedFloors(3, [900, 1000]);
  assert.equal(floorsOf(floorsNear(nav, world, start, 0, 0)), '0:true,100:true,200:true,300:false,400:false,500:false,900:false,1000:false');
});
test('a landmark in the middle of an escalator is moved to the tread beside it with y, or to the ground without', async () => {
  const { session } = await playOnMap(2, { x: 0, y: 0, z: -450 });
  const treads = move(session, { x: -528, z: -520, y: 80 });
  assert.equal(treads.intent.y, 112);
  assert.equal(treads.snapped?.offsetUnits, 29);
  const ground = move(session, { x: -528, z: -520 });
  assert.equal(ground.intent.y, 0);
  assert.equal(ground.snapped?.offsetUnits, 74);
  session.close();
});

test('a planted bug moves move_to off its desk and says why', async () => {
  const { session, snap, self } = await defusion();
  const map = getMap(welcome.match.map);
  const { x, z } = map.flagBases[0];
  Object.assign(self, { x, y: 0, z: z + 100, onGround: true, dropping: false });
  snap([]);
  assert.equal(move(session, { x, z }).snapped, undefined, 'without the desk the spot is plain ground');
  snap([4, -1, x, 0, z, 20200, 0, 0, 0, 0, 1]);
  const reply = move(session, { x, z });
  assert.match(reply.note ?? '', /^target \(-?\d+, -?\d+\) is inside solid geometry at y=0: moved to the nearest reachable standable spot/);
  assert.ok(reply.snapped, 'the desk is a solid: the target is moved');
  const { to, offsetUnits } = reply.snapped;
  // off the desk: beyond its half size and the hull's radius, so a standing player does not overlap it
  assert.ok(Math.max(Math.abs(to.x - x), Math.abs(to.z - z)) > BOMB_DESK_SIZE_UNITS / 2 + PLAYER_RADIUS, `snapped ${to.x},${to.z} is on or against the desk`);
  assert.ok(offsetUnits <= MOVE_TO_SNAP_RADIUS_UNITS);
  const world = new CollisionWorld(map);
  assert.ok(!world.withDoorsOpen(() => world.hullOverlaps(to.x, to.y + 0.1, to.z, STAND_HEIGHT)), 'no room for a standing hull at the snapped spot');
  session.close();
});

test('every floor a refusal labels walkable is accepted when move_to is asked for it, on every map and from every start', async () => {
  const samples = { refused: 0, listed: 0, walkableWithY: 0 };
  for (const [index, map] of getMaps().entries()) {
    const flag = map.flagBases[0];
    // the ground, the opposite corner of it, and where the map authors an upper walking surface (the Mirante), so the walkable labels are checked from more than one place
    const starts = [{ x: flag.x, y: 0, z: flag.z }, { x: -flag.x, y: 0, z: -flag.z }, ...(map.defuseBases ? [map.defuseBases[0]] : [])];
    const named = map.floors.map((f) => f.y);
    for (const start of starts) {
      const { session } = await playOnMap(index, start);
      for (let x = -1500 + (index % 3) * 17; x <= 1500; x += 56) {
        for (let z = -1500 + (index % 2) * 29; z <= 1500; z += 56) {
          // with y, a floor the refusal lists walkable is accepted as it is
          for (const y of named) {
            for (const floor of listedFloors(refusal(session, { x, z, y })).filter((f) => f.walkable)) {
              samples.walkableWithY++;
              const retry = refusal(session, { x, z, y: floor.y });
              assert.equal(retry, '', `${map.id} from ${start.x},${start.y},${start.z} to ${x},${z}: listed y=${floor.y} walkable with y=${y} but the retry says: ${retry}`);
            }
          }
          const message = refusal(session, { x, z });
          if (!message) continue;
          samples.refused++;
          const floors = listedFloors(message);
          samples.listed += floors.length;
          // without y a walkable floor is never left as a label: the other floors are tried before the refusal
          assert.equal(floors.filter((f) => f.walkable).length, 0, `${map.id} ${x},${z}: refused with a walkable floor listed (${message})`);
          // a named floor move_to accepts here is never the one the cap dropped
          for (const y of named) {
            if (moved(session, { x, z, y })) continue;
            assert.notEqual(refusal(session, { x, z, y }), '', `${map.id} ${x},${z}: move_to accepts named floor y=${y} but the refusal does not list it (${message})`);
          }
        }
      }
      session.close();
    }
  }
  // Measured with the 56-unit grid: refused 2009, listed 310, walkableWithY 1200. The minimums keep about half, so a sweep that stops reaching a case fails.
  assert.ok(samples.refused > 1000, JSON.stringify(samples));
  assert.ok(samples.listed >= 150, JSON.stringify(samples));
  assert.ok(samples.walkableWithY >= 600, JSON.stringify(samples));
});

test('an accepted move_to without y on another floor says which floor it took, on a real map', async () => {
  // the ground start cannot walk to this point on its own floor, so the walk takes the floor it reaches (judgeOtherFloors)
  const shopping = getMaps().findIndex((m) => m.id === 'shopping');
  const { session } = await playOnMap(shopping, { x: -984, y: 0, z: -456 });
  const reply = move(session, { x: 572, z: 1356 });
  assert.equal(reply.intent.y, 56);
  assert.match(reply.note ?? '', /is not reachable from your height y=0: using floor y=56, the nearest other floor the walk reaches/);
  session.close();
});

test('wait ends at the volcano warning and reports the warning, not safe, to a player on the floor', async () => {
  const lava = getMaps().findIndex((m) => m.id === 'forja-vulcao');
  const { session, socket } = await playOnMap(lava, { x: 0, y: 0, z: -300 });
  const waiting = createTools(session).find((t) => t.name === 'wait')!.call({ ms: 5000 });
  await new Promise((resolve) => setTimeout(resolve, 0));
  socket.message({ t: 'ev', e: [{ k: 'eruption', phase: 'warning', until: 60_000 }] });
  const state = JSON.parse((await waiting).content[0].text);
  assert.equal(state.eruption.phase, 'warning');
  assert.equal(state.eruption.safe, false);
});
