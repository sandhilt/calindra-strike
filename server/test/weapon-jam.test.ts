import { it } from 'node:test';
import assert from 'node:assert/strict';
import { BTN, JAM_CHANCE_PER_SHOT, JAM_RAPS_TO_CLEAR, JAM_RAP_MIN_TICKS, RF_JAM, SNAPSHOT_EVERY_TICKS, WEAPON, jamRoll, type GameEvent, type MatchInfo, type ServerMsg } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';

/** Two rifle players in a team deathmatch; `p` is the one that jams, `q` watches. */
function setup(weaponJam: boolean) {
  const game = new Game({ maxPlayers: 8, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'tdm', random: () => 0.5, weaponJam });
  const pMsgs: ServerMsg[] = [];
  const qMsgs: ServerMsg[] = [];
  const p = game.join('P', 0, WEAPON.RIFLE, (d) => pMsgs.push(JSON.parse(d))) as ServerPlayer;
  const q = game.join('Q', 1, WEAPON.RIFLE, (d) => qMsgs.push(JSON.parse(d))) as ServerPlayer;
  game.update();
  Object.assign(p.state, { dropping: false, onGround: true, protect: 0, weapon: WEAPON.RIFLE, deploy: 0, reload: 0, nextFire: 0 });
  p.alive = true;
  return { game, p, q, pMsgs, qMsgs };
}

let seq = 0;

/** Queues one command for `p` and runs one server tick, so each command runs at its own tick. */
function send(game: ReturnType<typeof setup>['game'], p: ServerPlayer, buttons: number): void {
  p.queue.push({ seq: ++seq, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 });
  game.update();
}

/** The first tick after `after` whose pull rolls under the jam chance for this player. */
function firstJamTick(id: number, after: number): number {
  for (let t = after + 1; ; t++) if (jamRoll(id, t) < JAM_CHANCE_PER_SHOT) return t;
}

/** Sends idle commands until the next command would run at `tick`. */
function idleUntil(game: ReturnType<typeof setup>['game'], p: ServerPlayer, tick: number): void {
  while (p.state.tick < tick - 1) send(game, p, 0);
}

/** Holds the trigger for a jam: idles up to the jamming tick, then presses. Returns the tick of the press. */
function pullToJam(game: ReturnType<typeof setup>['game'], p: ServerPlayer): number {
  const tick = firstJamTick(p.id, p.state.tick);
  idleUntil(game, p, tick);
  send(game, p, BTN.ATTACK);
  assert.equal(p.state.tick, tick);
  assert.equal(p.state.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
  return tick;
}

function events(msgs: ServerMsg[]): GameEvent[] {
  return msgs.flatMap((m) => (m.t === 'ev' ? m.e : []));
}

function jamEvents(msgs: ServerMsg[]): GameEvent[] {
  return events(msgs).filter((e) => e.k === 'jam');
}

function latestSnapshot(game: ReturnType<typeof setup>['game'], msgs: ServerMsg[]) {
  for (let i = 0; i < SNAPSHOT_EVERY_TICKS; i++) game.update();
  const snap = msgs.findLast((m) => m.t === 'snap');
  assert.ok(snap?.t === 'snap');
  return snap;
}

it('a jamming pull fires nothing, and everybody hears the gun jam', () => {
  const { game, p, pMsgs, qMsgs } = setup(true);
  pullToJam(game, p);
  for (const msgs of [pMsgs, qMsgs]) {
    assert.deepEqual(jamEvents(msgs), [{ k: 'jam', id: p.id, on: 1 }]);
    assert.equal(events(msgs).filter((e) => e.k === 'shot').length, 0);
  }
});

it('the rap that clears the jam says so, the rap itself fires nothing, and the next press shoots', () => {
  const { game, p, qMsgs } = setup(true);
  pullToJam(game, p);
  const mag = p.state.mag[WEAPON.RIFLE];
  for (let r = 1; r <= JAM_RAPS_TO_CLEAR; r++) {
    for (let i = 0; i < JAM_RAP_MIN_TICKS - 1; i++) send(game, p, 0);
    send(game, p, BTN.ATTACK);
  }
  assert.equal(p.state.jam[WEAPON.RIFLE], 0);
  assert.deepEqual(jamEvents(qMsgs), [{ k: 'jam', id: p.id, on: 1 }, { k: 'jam', id: p.id, on: 0 }]);
  assert.equal(events(qMsgs).filter((e) => e.k === 'shot').length, 0, 'the raps shot nothing');
  assert.equal(p.state.mag[WEAPON.RIFLE], mag);
  send(game, p, 0);
  send(game, p, BTN.ATTACK);
  assert.equal(events(qMsgs).filter((e) => e.k === 'shot' && e.id === p.id).length, 1);
  assert.equal(p.state.mag[WEAPON.RIFLE], mag - 1);
});

it('a jammed row carries RF_JAM to the other players until it clears', () => {
  const { game, p, qMsgs } = setup(true);
  const flags = (): number => {
    const row = latestSnapshot(game, qMsgs).ps.find((r) => r[0] === p.id);
    assert.ok(row, 'the jamming player is in the snapshot');
    return row[6];
  };
  assert.equal(flags() & RF_JAM, 0);
  pullToJam(game, p);
  assert.notEqual(flags() & RF_JAM, 0);
  for (let r = 1; r <= JAM_RAPS_TO_CLEAR; r++) {
    for (let i = 0; i < JAM_RAP_MIN_TICKS - 1; i++) send(game, p, 0);
    send(game, p, BTN.ATTACK);
  }
  assert.equal(flags() & RF_JAM, 0);
});

it('with WEAPON_JAM off the same pull fires and nothing jams', () => {
  const { game, p, qMsgs } = setup(false);
  const tick = firstJamTick(p.id, p.state.tick);
  idleUntil(game, p, tick);
  send(game, p, BTN.ATTACK);
  assert.equal(events(qMsgs).filter((e) => e.k === 'shot' && e.id === p.id).length, 1);
  assert.deepEqual(jamEvents(qMsgs), []);
  assert.deepEqual(p.state.jam, new Array(p.state.jam.length).fill(0));
});

it('the match info says whether guns jam, so the client can predict the same rule', () => {
  const on = setup(true).game as unknown as { matchInfo(): MatchInfo };
  const off = setup(false).game as unknown as { matchInfo(): MatchInfo };
  assert.equal(on.matchInfo().weaponJam, true);
  assert.equal(off.matchInfo().weaponJam, false);
});
