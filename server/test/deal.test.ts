import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BTN, DEAL_ROUND_MS, DEAL_SIGN_MS, DEAL_VIP_ARMOR, DEAL_WIN_ROUNDS, ELIMINATION_PAUSE_MS, SNAPSHOT_EVERY_TICKS,
  SPAWN_PROTECT_TICKS, TICK_MS, WEAPON, ZPC_OBJECTIVE_REWARD, getMaps, inNoLanding, mulberry32, roundReward,
  type DealEvent, type ServerMsg,
} from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer } from '../src/game.ts';

function setup(options: Partial<GameOptions> = {}) {
  const game = new Game({
    modes: 'negocio', maps: ['forja'], maxPlayers: 16, warmupMinPlayers: 4, matchMs: 900_000,
    podiumMs: 15_000, random: mulberry32(4), ...options,
  });
  const events: DealEvent[] = [];
  let snap: Extract<ServerMsg, { t: 'snap' }> | undefined;
  function join(name: string, token = '') {
    const player = game.join(name, 0, WEAPON.RIFLE, data => {
      const m: ServerMsg = JSON.parse(data);
      if (m.t === 'snap') snap = m;
      if (m.t === 'ev') for (const e of m.e) if (e.k === 'deal') events.push(e);
    }, token);
    assert.notEqual(typeof player, 'string');
    return player as ServerPlayer;
  }
  function run(ticks: number) {
    for (let i = 0; i < ticks; i++) game.update();
  }
  function round() {
    run(SNAPSHOT_EVERY_TICKS);
    assert.ok(snap?.dn);
    const [escort, id, exit] = snap.dn;
    const vip = game.players.get(id);
    assert.ok(vip);
    return { escort, vip, exit, room: game.map.deliveries[exit] };
  }
  for (const name of ['Ana', 'Bia', 'Caio', 'Dan']) join(name);
  return { game, events, join, run, round, snapshot: () => snap };
}

const pause = Math.ceil(ELIMINATION_PAUSE_MS / TICK_MS);

/** The VIP stands on the exit's floor until the signing hold has run out and the round has ended. */
function holdInRoom(game: Game, vip: ServerPlayer, room: { x: number; y: number; z: number }) {
  const limit = Math.ceil(DEAL_SIGN_MS / TICK_MS) + SNAPSHOT_EVERY_TICKS;
  for (let t = 0; t < limit && game['elimination'].kind === 'playing'; t++) {
    Object.assign(vip.state, room, { onGround: true, dropping: false });
    game.update();
  }
}

for (const ending of ['signed', 'lost', 'secured', 'late', 'void'] as const) {
  test(ending + ' through the podium, one event per player and the correct side each round', () => {
    const { game, events, join, round, run, snapshot } = setup();
    let previous: number | undefined;
    let escort = 0;
    const scores = [0, 0];
    for (let i = 0; i < 8; i++) {
      const r = round();
      assert.equal(r.escort, escort);
      assert.notEqual(r.exit, previous);
      previous = r.exit;
      const what = ending === 'void' && i > 0 ? 'signed' : ending;
      const before = r.vip.wallet;
      const count = game.players.size;
      events.length = 0;
      if (what === 'signed') holdInRoom(game, r.vip, r.room);
      if (what === 'lost') game['kill'](r.vip, r.vip, WEAPON.PISTOL, false, 'bounds');
      if (what === 'secured') for (const p of game.players.values()) {
        if (p.team !== escort) game['kill'](p, p, WEAPON.RIFLE, false, 'bounds');
      }
      if (what === 'void') game.leave(r.vip.id);
      if (what === 'late') game.tick += Math.floor(DEAL_ROUND_MS / TICK_MS) - SNAPSHOT_EVERY_TICKS;
      if (what !== 'signed') game.update();
      const winner = what === 'lost' || what === 'late' ? 1 - escort : escort;
      assert.equal(events.length, game.players.size);
      assert.deepEqual(events[0], { k: 'deal', what, team: winner, by: r.vip.id });
      if (what === 'void') {
        const back = join('back', r.vip.token);
        assert.equal(back.alive, false);
        assert.equal(back.wallet, before);
      } else {
        scores[winner]++;
        if (i === 0) assert.equal(r.vip.wallet, before + roundReward(escort === winner) + (what === 'signed' ? ZPC_OBJECTIVE_REWARD : 0));
        escort = 1 - escort;
      }
      assert.equal(game.players.size, count);
      assert.deepEqual(game.teamScores, scores);
      if (scores[winner] === DEAL_WIN_ROUNDS) break;
      run(SNAPSHOT_EVERY_TICKS);
      assert.equal(snapshot()?.el?.kind, 'pause');
      assert.equal(snapshot()?.dn?.[1], r.vip.id);
      run(pause);
    }
    run(SNAPSHOT_EVERY_TICKS);
    assert.equal(game.phase, 'podium');
    assert.equal(snapshot()?.dn, undefined);
    assert.equal(game.world.noLanding, undefined);
  });
}

test('late joins never take over, a reconnect has no second life and keeps the VIP turn across token changes', () => {
  const { game, round, join, run } = setup();
  const first = round();
  const other = [...game.players.values()].find(p => p.team === first.escort && p !== first.vip)!;
  const late = join('Late');
  assert.ok(late.alive && late.state.dropping);
  assert.equal(round().vip, first.vip);
  game.leave(late.id);
  game.leave(first.vip.id);
  const back = join('Back', first.vip.token);
  assert.equal(back.alive, false);
  assert.equal(back.team, first.escort);
  game.update();
  run(pause);
  const next = round();
  assert.equal(next.escort, first.escort);
  assert.equal(next.vip, other);
  game.leave(next.vip.id);
  const again = join('Again', next.vip.token);
  run(pause + 1);
  assert.equal(round().vip, back);
  assert.ok(again.alive);
  game.tick += Math.ceil(31_000 / TICK_MS);
  assert.equal(join('Later').alive, false);
});

test('a match timeout preempts even a signing tick', () => {
  const { game, round, run, snapshot } = setup({ matchMs: 1000 });
  const { vip, room } = round();
  Object.assign(vip.state, room);
  game.tick = 59;
  run(SNAPSHOT_EVERY_TICKS);
  assert.equal(game.phase, 'podium');
  assert.deepEqual(game.teamScores, [0, 0]);
  assert.equal(snapshot()?.dn, undefined);
});

test('a lone VIP continues, cannot shop or take loot, and a stand heals without removing armour', () => {
  const { game, round } = setup({ maps: ['shopping'] });
  const { vip, escort } = round();
  assert.equal(vip.state.armor, DEAL_VIP_ARMOR);
  const guard = [...game.players.values()].find(p => p.team === escort && p !== vip)!;
  Object.assign(guard.state, { x: vip.state.x, y: vip.state.y, z: vip.state.z, dropping: false });
  game['kill'](guard, guard, WEAPON.RIFLE, false);
  vip.wallet = 10_000;
  const wallet = vip.wallet;
  vip.state.armor = 0;
  game.buyItem(vip, 'armor');
  game.buy(vip, WEAPON.RIFLE);
  assert.equal(vip.state.armor, 0);
  assert.equal(vip.wallet, wallet);
  assert.ok(vip.events.some(e => e.k === 'buy' && !e.ok && e.why === 'mode'));
  game.input(vip, [{ seq: 1, yaw: 0, pitch: 0, buttons: BTN.USE, interp: 0, weapon: 0 }]);
  game.update();
  assert.equal(game['elimination'].kind, 'playing');
  assert.equal(vip.state.primary, WEAPON.PISTOL);
  assert.equal(game['lootBags'].length, 1);
  const stand = game.map.supplies[0];
  Object.assign(vip.state, { ...stand, health: 25, armor: DEAL_VIP_ARMOR });
  game.update();
  assert.equal(vip.state.health, 100);
  assert.equal(vip.state.armor, DEAL_VIP_ARMOR);
});

test('a server shot spends the VIP vest faster than the same hit on an escort', () => {
  const { game, round } = setup();
  const { vip, escort } = round();
  const attacker = [...game.players.values()].find(p => p.team !== escort)!;
  const guard = [...game.players.values()].find(p => p.team === escort && p !== vip)!;
  const { x, y, z } = vip.state;
  Object.assign(vip.state, { protect: 0, health: 100, armor: 200 });
  Object.assign(guard.state, { x, y, z, onGround: true, dropping: false, protect: 0, health: 100, armor: 200 });
  Object.assign(attacker.state, { x: x + 80, y, z, protect: 0 });
  vip.history.length = 0;
  guard.history.length = 0;
  const shot = { weapon: WEAPON.RIFLE, heavy: false, ox: x + 80, oy: y + 30, oz: z, dirs: [-1, 0, 0], tick: game.tick };
  game['handleShot'](attacker, shot, 0);
  const vipLoss = 200 - vip.state.armor;
  const vipHp = 100 - vip.state.health;
  Object.assign(vip.state, { x: x + 1000, z });
  game['handleShot'](attacker, shot, 0);
  assert.ok(vipLoss > 0);
  assert.ok(vipHp < 36 * 0.775);
  assert.ok(guard.state.health < vip.state.health);
  assert.ok(200 - guard.state.armor < vipLoss);
});

test('an economy-off airdrop cannot replace the client kit', () => {
  const { game, round } = setup({ zpc: { enabled: false, start: 0, cap: 1000, buyWindowMs: 0, balanceStepMs: 5000 } });
  const { vip } = round();
  const { x, y, z } = vip.state;
  game['airdrops'].push({ id: 1, x, y, z, landY: y, w: WEAPON.SNIPER, landed: true });
  game.update();
  assert.equal(game['airdrops'].length, 1);
  assert.equal(vip.state.primary, WEAPON.PISTOL);
});

test('ready sides rebalance before drawing the client, never during a round', () => {
  const { game, round, run, join } = setup();
  const { vip, room } = round();
  game.switchTeam(vip, 1 - vip.team);
  assert.equal(vip.team, 0);
  for (const name of ['E', 'F']) join(name);
  for (const p of game.players.values()) p.team = p.id === 6 ? 1 : 0;
  holdInRoom(game, vip, room);
  run(pause + 1);
  assert.equal(round().vip.team, 1);
  assert.equal([...game.players.values()].filter(p => p.team === 0).length, 3);
});

for (const map of getMaps()) test(map.id + ' puts only the protected VIP on foot and keeps drops out of the column', () => {
  const { game, round } = setup({ maps: [map.id] });
  const { vip, escort, room } = round();
  const base = game['ctfBases']()[escort];
  assert.partialDeepStrictEqual(vip.state, {
    ...base, onGround: true, dropping: false, health: 100, armor: DEAL_VIP_ARMOR, protect: SPAWN_PROTECT_TICKS,
    primary: WEAPON.PISTOL, secondary: WEAPON.PISTOL, weapon: WEAPON.PISTOL, yaw: Math.atan2(base.x, base.z),
  });
  assert.equal(game.world.noLanding, room);
  for (const p of game.players.values()) if (p !== vip) {
    assert.ok(p.state.dropping);
    assert.equal(inNoLanding(room, p.state.x, p.state.z), false);
  }
  assert.deepEqual(game['eruptionQueue'], []);
});

test('fillBots never removes the live VIP, even when the VIP is the only bot left to remove', () => {
  const { game, round, join } = setup({ botFill: 5 });
  round();
  const bot = [...game.players.values()].find(p => p.brain)!;
  game['deal']!.vip = bot.id;
  join('Late');
  assert.ok(game.players.has(bot.id));
  assert.equal(game['deal']?.vip, bot.id);
});

test('a server that empties and refills in the same match keeps the VIP turn count with the token', () => {
  const { game, round } = setup();
  const { vip } = round();
  for (const p of [...game.players.values()]) game.leave(p.id);
  assert.equal(game.players.size, 0);
  const back = game.join('Back', 0, WEAPON.RIFLE, () => {}, vip.token);
  assert.notEqual(typeof back, 'string');
  assert.equal(game['vipTurns'].get((back as ServerPlayer).token), 1);
});
