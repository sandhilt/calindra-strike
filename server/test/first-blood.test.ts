import { ELIMINATION_PAUSE_MS, TICK_MS, WEAPON, type GameEvent, type GameMode } from '@calindra-strike/shared';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Game, type ServerPlayer } from '../src/game.ts';

const PAUSE_TICKS = Math.round(ELIMINATION_PAUSE_MS / TICK_MS);

function setup(mode: GameMode, warmupMinPlayers = 2, requireReady = false, map = 'forja') {
  const game = new Game({ maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers, modes: mode, maps: [map], requireReady });
  const box: any[] = [];
  const join = (name: string): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, (data) => {
      if (name === 'A') box.push(JSON.parse(data));
    });
    assert.ok(typeof p !== 'string');
    return p;
  };
  /** Runs the game one tick and returns the kill events it sent to player A since the last call. */
  const kills = (): GameEvent[] => {
    game.update();
    const out = box.filter((m) => m.t === 'ev').flatMap((m) => m.e).filter((e: GameEvent) => e.k === 'kill');
    box.length = 0;
    return out;
  };
  const firstBloods = (): boolean[] => kills().map((e) => (e as { fb?: 1 }).fb === 1);
  return { game, join, kills, firstBloods };
}

describe('first blood', () => {
  it('marks the first real kill of a live free-for-all match and no later one', () => {
    const { game, join, firstBloods } = setup('ffa');
    const a = join('A');
    const b = join('B');
    assert.equal(game.phase, 'live');
    game['kill'](b, a, WEAPON.RIFLE, false);
    game['kill'](a, b, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [true, false]);
  });

  it('keeps the match a single round, so a later kill in the same match is not first blood', () => {
    const { game, join, firstBloods } = setup('ffa');
    const a = join('A');
    const b = join('B');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [true]);
    for (let i = 0; i < 300; i++) game.update();
    game['kill'](a, b, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [false]);
  });

  it('skips a suicide, so the next real kill is the first blood', () => {
    const { game, join, firstBloods } = setup('ffa');
    const a = join('A');
    const b = join('B');
    game['kill'](a, a, WEAPON.RIFLE, false);
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [false, true]);
  });

  it('skips a teamkill, so the first enemy kill of the round is the first blood', () => {
    const { game, join, firstBloods } = setup('tdm');
    const players = [join('A'), join('B'), join('C')];
    const pair = players.flatMap((x, i) => players.slice(i + 1).map((y) => [x, y] as const));
    const [mate, other] = [pair.find(([x, y]) => game['sameTeam'](x, y)), pair.find(([x, y]) => !game['sameTeam'](x, y))];
    assert.ok(mate && other);
    game['kill'](mate[0], mate[1], WEAPON.RIFLE, false);
    game['kill'](other[0], other[1], WEAPON.RIFLE, false);
    game['kill'](other[1], other[0], WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [false, true, false]);
  });

  it('does not claim the flag during warmup, so the first live kill is still first blood', () => {
    const { game, join, firstBloods } = setup('ffa', 3);
    const a = join('A');
    const b = join('B');
    assert.equal(game.phase, 'warmup');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [false]);
    join('C');
    assert.equal(game.phase, 'live');
    game['kill'](a, b, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [true]);
  });

  it('resets in each LMS round, and the round kill counts even when the killer dies later', () => {
    const { game, join, kills } = setup('lms', 1, true);
    const a = join('A');
    const b = join('B');
    const c = join('C');
    game.ready(a);
    game.ready(b);
    game.ready(c);
    game.update();
    assert.equal(game['eliminationSnapshot']()?.kind, 'playing');

    game['kill'](b, a, WEAPON.RIFLE, false);
    game['kill'](c, a, WEAPON.RIFLE, false);
    assert.deepEqual(kills().map((e) => (e as { fb?: 1 }).fb), [1, undefined]);

    game.update();
    for (let i = 0; i < PAUSE_TICKS; i++) game.update();
    assert.equal(game['eliminationSnapshot']()?.kind, 'playing');
    assert.equal(game['eliminationSnapshot']()?.number, 2);

    game['kill'](c, b, WEAPON.RIFLE, false);
    assert.deepEqual(kills().map((e) => (e as { fb?: 1 }).fb), [1]);
  });

  it('is announced once per debug defusion match, not again when a round turns', () => {
    const { game, join, firstBloods } = setup('defuse');
    const a = join('A');
    const b = join('B');
    game['kill'](b, a, WEAPON.RIFLE, false);
    game['kill'](a, b, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [true, false]);
    game['startBombRound']();
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [false]);
  });

  it('is announced once per lunch match, not again when a round turns', () => {
    const { game, join, firstBloods } = setup('almoco', 2, false, 'shopping');
    const a = join('A');
    const b = join('B');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [true]);
    game['startLunchRound']();
    game['kill'](a, b, WEAPON.RIFLE, false);
    assert.deepEqual(firstBloods(), [false]);
  });
});
