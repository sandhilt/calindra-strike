import assert from 'node:assert/strict';
import { it } from 'node:test';
import { MAX_SPECTATORS, SPECTATOR_PICK_MS, TICK_MS, WEAPON, type ServerMsg, type SpectatorEntry } from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer, type Spectator } from '../src/game.ts';

function setup(opts: Partial<GameOptions> = {}) {
  const game = new Game({ maxPlayers: 16, warmupMinPlayers: 2, matchMs: 120_000, podiumMs: 5_000, modes: 'tdm', random: () => 0.2, ...opts });
  const inbox = (): { msgs: ServerMsg[]; send: (d: string) => void } => {
    const msgs: ServerMsg[] = [];
    return { msgs, send: (d: string) => msgs.push(JSON.parse(d)) };
  };
  const spectate = (name: string) => {
    const box = inbox();
    const s = game.spectate(name, box.send) as Spectator;
    return { s, box };
  };
  const join = () => {
    const box = inbox();
    const p = game.join('Player', 0, WEAPON.RIFLE, box.send) as ServerPlayer;
    return { p, box };
  };
  return { game, spectate, join };
}

/** The spectator list a client last received, from a welcome or a later spectators message. */
function listOf(msgs: ServerMsg[]): SpectatorEntry[] | undefined {
  const last = msgs.findLast((m) => m.t === 'spectators' || m.t === 'welcome');
  if (last?.t === 'spectators' || last?.t === 'welcome') return last.spectators;
  return undefined;
}

it('sends the spectator list in the welcome of a spectator and of a player', () => {
  const { game, spectate, join } = setup();
  const ana = spectate('Ana');
  assert.deepEqual(listOf(ana.box.msgs), [[ana.s.id, 'Ana', -1]]);
  const bia = join();
  assert.deepEqual(listOf(bia.box.msgs), [[ana.s.id, 'Ana', -1]]);
  assert.equal(game.spectators.size, 1);
});

it('broadcasts the list to everyone when a spectator joins, picks a side or leaves', () => {
  const { game, spectate, join } = setup();
  const player = join();
  const ana = spectate('Ana');
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', -1]]);
  const bia = spectate('Bia');
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', -1], [bia.s.id, 'Bia', -1]]);
  game.watch(bia.s, 1);
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', -1], [bia.s.id, 'Bia', 1]]);
  assert.deepEqual(listOf(ana.box.msgs), [[ana.s.id, 'Ana', -1], [bia.s.id, 'Bia', 1]]);
  game.leaveSpectator(ana.s.id);
  assert.deepEqual(listOf(player.box.msgs), [[bia.s.id, 'Bia', 1]]);
});

it('does not broadcast when a spectator that is not in the game leaves', () => {
  const { game, spectate, join } = setup();
  const player = join();
  const before = player.box.msgs.length;
  game.leaveSpectator(12345);
  assert.equal(player.box.msgs.length, before);
  spectate('Ana');
  assert.equal(game.spectators.size, 1);
});

it('moves a spectator watching a side to free watching when a match changes to free-for-all', () => {
  const { game, spectate, join } = setup();
  const player = join();
  const ana = spectate('Ana');
  game.watch(ana.s, 0);
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', 0]]);
  game.mode = 'ffa';
  game.startMatch();
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', -1]]);
});

it('lists an empty board after the last spectator leaves, and a player who joins later sees it empty', () => {
  const { game, spectate, join } = setup();
  const ana = spectate('Ana');
  game.leaveSpectator(ana.s.id);
  const player = join();
  assert.deepEqual(listOf(player.box.msgs), []);
});

it('keeps only id, name and side on the wire, one row per spectator, up to the spectator cap', () => {
  const { game, spectate, join } = setup();
  const player = join();
  for (let i = 0; i < MAX_SPECTATORS; i++) spectate(`Espectador ${i}`);
  const list = listOf(player.box.msgs) ?? [];
  assert.equal(list.length, MAX_SPECTATORS);
  for (const row of list) {
    assert.equal(row.length, 3);
    assert.equal(typeof row[0], 'number');
    assert.equal(typeof row[1], 'string');
    assert.equal(typeof row[2], 'number');
  }
  assert.equal(game.spectate('Excedente', () => {}), 'Sem vaga para espectadores');
});

it('moves a spectator whose pick times out to a side, and every player hears the side', () => {
  const { game, spectate, join } = setup();
  const player = join();
  const ana = spectate('Ana');
  game.tick = Math.ceil(SPECTATOR_PICK_MS / TICK_MS);
  game.update();
  const team = ana.s.view.kind === 'watching' ? ana.s.view.team : -2;
  assert.ok(team === 0 || team === 1);
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', team]]);
});

it('sends nothing for a side that does not exist or a side pick in free-for-all', () => {
  const team = setup();
  const player = team.join();
  const ana = team.spectate('Ana');
  const before = player.box.msgs.length;
  team.game.watch(ana.s, 2);
  team.game.watch(ana.s, -1);
  assert.equal(player.box.msgs.length, before);

  const ffa = setup({ modes: 'ffa' });
  const other = ffa.join();
  const bo = ffa.spectate('Bo');
  const beforeFfa = other.box.msgs.length;
  ffa.game.watch(bo.s, 0);
  assert.equal(other.box.msgs.length, beforeFfa);
});

it('follows the match mode through rotation: a side watched in team mode is free watching in free-for-all', () => {
  const { game, spectate, join } = setup({ modes: ['ffa', 'tdm'], warmupMinPlayers: 1, matchMs: 100, podiumMs: 100 });
  const player = join();
  const ana = spectate('Ana');
  const modeNow = (): string => game.mode;
  for (let n = 0; n < 200 && modeNow() !== 'tdm'; n++) game.update();
  assert.equal(modeNow(), 'tdm');
  game.watch(ana.s, 0);
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', 0]]);
  for (let n = 0; n < 200 && modeNow() !== 'ffa'; n++) game.update();
  assert.equal(modeNow(), 'ffa');
  assert.deepEqual(listOf(player.box.msgs), [[ana.s.id, 'Ana', -1]]);
});

it('a spectator who becomes a player leaves the list for everyone', () => {
  const { game, spectate, join } = setup();
  const player = join();
  const ana = spectate('Ana');
  game.leaveSpectator(ana.s.id);
  const bia = join();
  assert.deepEqual(listOf(player.box.msgs), []);
  assert.deepEqual(listOf(bia.box.msgs), []);
});

it('sends the spectator list as an essential message, so a slow client does not keep a stale list', () => {
  const { game, spectate } = setup();
  const sent: { t: string; essential: boolean | undefined }[] = [];
  game.join('Player', 0, WEAPON.RIFLE, (d, essential) => sent.push({ t: (JSON.parse(d) as ServerMsg).t, essential }));
  spectate('Ana');
  assert.deepEqual(sent.filter((m) => m.t === 'spectators').map((m) => m.essential), [true]);
});
