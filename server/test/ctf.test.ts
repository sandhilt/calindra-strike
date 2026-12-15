import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayerState, packState, unpackState, CollisionWorld, CTF_DELIVERY_RADIUS_UNITS, CTF_RETURN_TICKS, SNAPSHOT_EVERY_TICKS, TICK_MS, TICK_RATE, WEAPON, ctfBases, getMaps, type ServerMsg, type GameMode } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';

function setup(count = 2, mode: GameMode = 'ctf', ctfLimit = 1, matchMs = 120000) {
  const messages: ServerMsg[] = [];
  const game = new Game({ maxPlayers: 16, matchMs, podiumMs: 5000, warmupMinPlayers: 2, modes: mode, ctfLimit, random: () => 0.4 });
  const players: ServerPlayer[] = [];
  for (let i = 0; i < count; i++) {
    const p = game.join('P' + i, 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data)));
    assert.notEqual(typeof p, 'string');
    players.push(p as ServerPlayer);
  }
  return { game, players, messages };
}
function backpackBases(game: Game) {
  return ctfBases(game.map, (x, z) => game.world.groundBelow(x, game.map.dropHeight, z, 16));
}
function place(game: Game, p: ServerPlayer, base: number) {
  Object.assign(p.state, { ...backpackBases(game)[base], dropping: false, protect: 0 });
}
function snapshot(game: Game, messages: ServerMsg[]) {
  for (let i = 0; i < SNAPSHOT_EVERY_TICKS; i++) game.update();
  const snap = messages.findLast((m) => m.t === 'snap');
  assert.ok(snap?.t === 'snap');
  return snap;
}
function placeAtDelivery(game: Game, player: ServerPlayer, index: number | undefined) {
  assert.notEqual(index, undefined);
  const spot = index === undefined ? undefined : game.map.deliveries[index];
  assert.ok(spot);
  const { x, y, z } = spot;
  Object.assign(player.state, { x, y, z, dropping: false, protect: 0 });
}

it('captures, publishes global events and capture scores, and ends at the limit', () => {
  const { game, players, messages } = setup();
  const p = players[0];
  place(game, p, 1 - p.team);
  game.update();
  const before = snapshot(game, messages);
  assert.deepEqual(before.fl[1 - p.team].slice(0, 2), [1, p.id]);
  place(game, p, p.team);
  game.update();
  assert.equal(game.teamScores[p.team], 0);
  placeAtDelivery(game, p, before.dl);
  game.update();
  assert.equal(game.teamScores[p.team], 1);
  assert.equal(p.kills, 0);
  game.update();
  assert.equal(game.phase, 'podium');
  const match = messages.findLast((m) => m.t === 'match');
  assert.ok(match?.t === 'match');
  assert.equal(match.match.limit, 1);
  assert.equal(match.match.winner, p.team);
  assert.ok(messages.some((m) => m.t === 'ev' && m.e.some((e) => e.k === 'flag' && e.what === 'capture')));
  assert.ok(snapshot(game, messages).fl.every((row) => row[0] === 0));
});

it('publishes a different shared delivery destination after a capture during the match', () => {
  const { game, players: [p], messages } = setup(2, 'ctf', 0);
  place(game, p, 1 - p.team);
  const before = snapshot(game, messages);
  placeAtDelivery(game, p, before.dl);
  const after = snapshot(game, messages);
  assert.equal(game.teamScores[p.team], 1);
  assert.ok(after.dl !== undefined && game.map.deliveries[after.dl]);
  assert.notEqual(after.dl, before.dl);
  const draws = messages.flatMap(m => m.t === 'ev' ? m.e.filter(e => e.k === 'delivery').map(e => e.index) : []);
  assert.deepEqual([...new Set(draws)], [before.dl, after.dl]);
});
it('starts and ends two Express events only in Eu Entrego and publishes the active deadline to late spectators', () => {
  for (const mode of ['ctf', 'tdm'] as const) {
    const { game, messages } = setup(2, mode, 0, 320000);
    const start = game.tick;
    for (const seconds of [80 + 16, 160 + 16]) {
      const at = start + seconds * TICK_RATE;
      game.tick = at - 2;
      game.update();
      assert.equal(messages.some((m) => m.t === 'ev' && m.e.some((event) => event.k === 'express')), false);
      game.update();
      if (mode === 'ctf') {
        const until = Math.round((at + 40 * TICK_RATE) * TICK_MS);
        const late: ServerMsg[] = [];
        assert.notEqual(typeof game.spectate('viewer', (data) => late.push(JSON.parse(data))), 'string');
        assert.equal(snapshot(game, late).ex, until);
      } else assert.equal(snapshot(game, messages).ex, undefined);
      game.tick = at + 40 * TICK_RATE - 1;
      game.update();
      const events = messages.flatMap((m) => m.t === 'ev' ? m.e.filter((event) => event.k === 'express') : []);
      if (mode === 'ctf') {
        const until = Math.round((at + 40 * TICK_RATE) * TICK_MS);
        // Both players and any spectators receive the broadcast.
        assert.ok(events.some((event) => event.on === 1 && event.until === until));
        assert.ok(events.some((event) => event.on === 0));
        assert.equal(snapshot(game, messages).ex, 0);
      } else assert.deepEqual(events, []);
      messages.length = 0;
    }
  }
});

it('uses two capture points toward the early win limit during Express', () => {
  const { game, players, messages } = setup(2, 'ctf', 2, 320000);
  game.tick += 96 * TICK_RATE - 1;
  const p = players[0];
  place(game, p, 1 - p.team);
  game.update();
  placeAtDelivery(game, p, snapshot(game, messages).dl);
  game.update();
  assert.equal(game.teamScores[p.team], 2);
  game.update();
  assert.equal(game.phase, 'podium');
  assert.ok(messages.some((m) => m.t === 'ev' && m.e.some((event) => event.k === 'express' && event.on === 0)));
  assert.equal(snapshot(game, messages).ex, 0);
});

it('drops on death with a server-clock return deadline and keeps kills personal', () => {
  const { game, players, messages } = setup();
  const [p, enemy] = players;
  place(game, p, 1 - p.team);
  game.update();
  (game as any).kill(p, enemy, WEAPON.RIFLE, false);
  const snap = snapshot(game, messages);
  assert.deepEqual(snap.fl[1 - p.team], [2, -1, p.state.x, 0, p.state.z, Math.round((1 + CTF_RETURN_TICKS) * TICK_MS)]);
  assert.deepEqual(game.teamScores, [0, 0]);
  assert.equal(enemy.kills, 1);
});
it('settles a flag dropped mid-air on the floor so it can be picked up', () => {
  const { game, players, messages } = setup();
  const [p, enemy] = players;
  place(game, p, 1 - p.team);
  game.update();
  p.state.y = 300;
  (game as any).kill(p, enemy, WEAPON.RIFLE, false);
  assert.equal(snapshot(game, messages).fl[1 - p.team][3], 0);
});
it('drops on leaving and on a permitted team switch', () => {
  for (const leave of [true, false]) {
    const { game, players, messages } = setup(3);
    const p = players.find((p) => players.filter((q) => q.team === p.team).length === 2)!;
    const flagTeam = 1 - p.team;
    place(game, p, flagTeam);
    game.update();
    if (leave) game.leave(p.id);
    else game.switchTeam(p, flagTeam);
    assert.equal(snapshot(game, messages).fl[flagTeam][0], 2);
  }
});
it('publishes home positions and empty flags outside CTF', () => {
  for (const mode of ['ctf', 'tdm', 'ffa'] as const) {
    const { game, messages } = setup(2, mode);
    const { fl, dl } = snapshot(game, messages);
    assert.equal(dl !== undefined, mode === 'ctf');
    assert.deepEqual(fl, mode === 'ctf' ? backpackBases(game).map((b) => [0, -1, b.x, b.y, b.z, 0]) : []);
    if (mode === 'ctf') assert.deepEqual(game.publicStatus().teams, [0, 0]);
  }
});
it('uses team spawn halves and supports spectator team selection', () => {
  const { game, players } = setup();
  for (const p of players) assert.ok(p.team === 0 ? p.state.z <= -150 : p.state.z >= 150);
  const spectator = game.spectate('viewer', () => {});
  assert.ok(typeof spectator !== 'string');
  assert.equal(spectator.view.kind, 'choosing');
  game.watch(spectator, 1);
  assert.deepEqual(spectator.view, { kind: 'watching', team: 1 });
});
it('timer-only CTF ends with the capture winner or a draw', () => {
  for (const capture of [true, false]) {
    const { game, players, messages } = setup(2, 'ctf', 0);
    const p = players[0];
    if (capture) {
      place(game, p, 1 - p.team); game.update();
      placeAtDelivery(game, p, snapshot(game, messages).dl); game.update();
      game.update();
      assert.equal(game.phase, 'live');
    }
    game.phaseEnds = game.now();
    game.update();
    const match = messages.findLast((m) => m.t === 'match');
    assert.ok(match?.t === 'match');
    assert.equal(match.match.winner, capture ? p.team : -1);
  }
});
for (const map of getMaps()) it('bots can reach both flag bases and every delivery spot on ' + map.id, () => {
  const world = new CollisionWorld(map);
  const nav = new NavGrid(world, map);
  const bases = ctfBases(map, (x, z) => world.groundBelow(x, map.dropHeight, z, 16));
  const nodes = bases.map((b) => nav.nearest(b.x, b.y, b.z));
  const [north, south] = nodes;
  assert.ok(north && south);
  for (const [i, node] of nodes.entries()) {
    assert.ok(node);
    assert.ok(Math.hypot(node.x - bases[i].x, node.z - bases[i].z) <= 48);
    assert.equal(node.y, bases[i].y);
  }
  assert.ok(nav.findPath(north, south));
  assert.ok(nav.findPath(south, north));
  const fromNorth = new Set(nav.reachableFrom(north).map(node => node.id));
  const fromSouth = new Set(nav.reachableFrom(south).map(node => node.id));
  for (const spot of map.deliveries) {
    const node = nav.nearest(spot.x, spot.y, spot.z);
    assert.ok(node && node.y === spot.y && Math.hypot(node.x - spot.x, node.z - spot.z) <= CTF_DELIVERY_RADIUS_UNITS, spot.name);
    assert.ok(fromNorth.has(node.id) && fromSouth.has(node.id), spot.name);
  }
});

it('the backpack carrier is weighed down until the backpack leaves them', () => {
  const { game, players, messages } = setup(2, 'ctf', 3);
  const p = players[0];
  place(game, p, 1 - p.team);
  game.update();
  assert.equal(p.state.carrying, true, 'taking the enemy backpack');
  const other = players[1];
  assert.equal(other.state.carrying, false);
  const unpacked = createPlayerState();
  unpackState(packState(p.state), unpacked);
  assert.equal(unpacked.carrying, true, 'the owner snapshot carries it for prediction');
  placeAtDelivery(game, p, snapshot(game, messages).dl);
  game.update();
  assert.equal(p.state.carrying, false, 'the capture takes it off');
});

