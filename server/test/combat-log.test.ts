import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { BTN, LAVA_BATCH_TICKS, SPAWN_PROTECT_TICKS, WEAPON } from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { CombatLog, classifyCommand } from '../src/combat-log.ts';
import { seededRandom } from './helpers.ts';

describe('classifyCommand', () => {
  it('sees a landing, and no end while protection runs', () => {
    const out = classifyCommand({ dropping: true, protect: 0 }, { dropping: false, protect: SPAWN_PROTECT_TICKS - 1 }, false);
    assert.deepEqual(out, { landed: true, protectEnd: null, cancelledProtect: false });
  });

  it('ends by expiry when the counter reaches zero with no shot', () => {
    const out = classifyCommand({ dropping: false, protect: 1 }, { dropping: false, protect: 0 }, false);
    assert.deepEqual(out, { landed: false, protectEnd: 'expired', cancelledProtect: false });
  });

  it('ends by the shot when a shot zeroes a running protection', () => {
    const out = classifyCommand({ dropping: false, protect: 40 }, { dropping: false, protect: 0 }, true);
    assert.deepEqual(out, { landed: false, protectEnd: 'shot', cancelledProtect: true });
  });

  it('counts a landing and a shot in one command as a protection the shot ended', () => {
    const out = classifyCommand({ dropping: true, protect: 0 }, { dropping: false, protect: 0 }, true);
    assert.deepEqual(out, { landed: true, protectEnd: 'shot', cancelledProtect: true });
  });

  it('ignores a shot with no protection to cancel', () => {
    const out = classifyCommand({ dropping: false, protect: 0 }, { dropping: false, protect: 0 }, true);
    assert.deepEqual(out, { landed: false, protectEnd: null, cancelledProtect: false });
  });
});

describe('CombatLog', () => {
  it('writes the shot target, or null when the shooter had none', () => {
    const lines: string[] = [];
    const log = new CombatLog((l) => lines.push(l), () => ({ tick: 1, mode: 'tdm', map: 'forja' }));
    const a = { id: 1, name: 'A', bot: true };
    log.spawn(a, [0, 0, 0]);
    const view = { dropping: false, protect: 0 };
    log.command(a, view, view, [0, 0, 0], 'RIFLE', { id: 2, protect: 30, inCab: false });
    log.command(a, view, view, [0, 0, 0], 'RIFLE');
    const shots = lines.map((l) => JSON.parse(l.slice('combat '.length))).filter((e) => e.ev === 'shot');
    assert.deepEqual(shots.map((e) => e.target), [{ id: 2, protect: 30, inCab: false }, null]);
  });

  it('writes `combat {json}` lines with tick, mode and map, and reports the snapshot the victim last had', () => {
    const lines: string[] = [];
    let tick = 5;
    const log = new CombatLog((l) => lines.push(l), () => ({ tick, mode: 'tdm', map: 'forja' }));
    const a = { id: 1, name: 'A', bot: true };
    const b = { id: 2, name: 'B', bot: false };
    log.spawn(b, [1.04, 2, 3]);
    tick = 10;
    log.command(b, { dropping: true, protect: 0 }, { dropping: false, protect: 89 }, [1, 2, 3], null);
    log.snapshotSent(2, true, false);
    tick = 20;
    log.hit({ by: a, to: b, dmg: 20, hp: 80, weapon: 'R7', victim: { protect: 79, inCab: false } });
    assert.ok(lines.every((l) => l.startsWith('combat {')));
    const hit = JSON.parse(lines[2].slice('combat '.length));
    assert.partialDeepStrictEqual(hit, {
      ev: 'hit', t: 20, mode: 'tdm', map: 'forja', by: { id: 1, bot: true }, to: { id: 2, name: 'B', bot: false },
      dmg: 20, hp: 80, weapon: 'R7', victimProtect: 79, victimInCab: false, victimSnapProtect: true,
      victimTicksSinceLand: 10, victimTicksSinceProtectEnd: null, victimProtectEndReason: null,
    });
  });
});

type Line = Record<string, any>;

function setup(combatLog: boolean) {
  const lines: string[] = [];
  const game = new Game({
    maxPlayers: 8, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'tdm', random: () => 0.5, weaponJam: false,
    combatLog: combatLog ? (l) => lines.push(l) : undefined,
  });
  const p = game.join('P', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
  const q = game.join('Q', 1, WEAPON.RIFLE, () => {}) as ServerPlayer;
  game.update();
  return { game, p, q, lines };
}

const parsed = (lines: string[], ev?: string): Line[] =>
  lines.map((l) => JSON.parse(l.slice('combat '.length)) as Line).filter((e) => ev === undefined || e.ev === ev);

/** The one place this file reaches into `Game`'s private state (the combat log, the round state, the bounds net). */
function internals(game: Game) {
  return game as unknown as { combat: CombatLog; elimination: { kind: string }; liveElimination(): boolean; keepInBounds(q: ServerPlayer): void };
}

let seq = 0;
function send(game: Game, p: ServerPlayer, buttons: number): void {
  p.queue.push({ seq: ++seq, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 });
  game.update();
}

/** Idles `p` until its glider touches down. */
function landP(game: Game, p: ServerPlayer): void {
  for (let i = 0; i < 2000 && p.state.dropping; i++) send(game, p, 0);
  assert.equal(p.state.dropping, false);
}

describe('combat log in Game', () => {
  it('prints nothing when the sink is unset', () => {
    const log = mock.method(console, 'log', () => {});
    try {
      const { game, p } = setup(false);
      landP(game, p);
      assert.equal(log.mock.callCount(), 0);
    } finally {
      log.mock.restore();
    }
  });

  it('logs the spawn, the landing and the expiry of protection after 89 more commands', () => {
    const { game, p, lines } = setup(true);
    assert.ok(parsed(lines, 'spawn').some((e) => e.id === p.id));
    landP(game, p);
    const land = parsed(lines, 'land').find((e) => e.id === p.id);
    assert.ok(land);
    assert.equal(land.protect, SPAWN_PROTECT_TICKS - 1);
    assert.equal(land.bot, false);
    assert.equal(land.map, game.map.id);
    for (let i = 0; i < SPAWN_PROTECT_TICKS - 2; i++) send(game, p, 0);
    assert.equal(parsed(lines, 'protectEnd').filter((e) => e.id === p.id).length, 0);
    send(game, p, 0);
    const ends = parsed(lines, 'protectEnd').filter((e) => e.id === p.id);
    assert.equal(ends.length, 1);
    assert.equal(ends[0].reason, 'expired');
    assert.equal(ends[0].sinceLand, SPAWN_PROTECT_TICKS - 1);
  });

  it('a shot during protection logs the shot and a protectEnd by the shot', () => {
    const { game, p, lines } = setup(true);
    landP(game, p);
    for (let i = 0; i < 10; i++) send(game, p, 0);
    send(game, p, BTN.ATTACK);
    const shot = parsed(lines, 'shot').find((e) => e.id === p.id);
    assert.ok(shot);
    assert.equal(shot.cancelledProtect, true);
    assert.ok(shot.protectBefore > 0);
    assert.equal(shot.sinceLand, 11);
    const end = parsed(lines, 'protectEnd').find((e) => e.id === p.id);
    assert.ok(end);
    assert.equal(end.reason, 'shot');
    assert.equal(end.sinceLand, 11);
    assert.equal(shot.target, null);
  });

  it('records the bot target on a shot line, and bots never shoot at an untouchable one', () => {
    const lines: string[] = [];
    const game = new Game({
      maxPlayers: 8, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'ffa', random: seededRandom(3), weaponJam: false,
      botFill: 6, combatLog: (l) => lines.push(l),
    });
    game.join('Watcher', 0, WEAPON.RIFLE, () => {});
    for (let i = 0; i < 2400; i++) game.update();
    const botShots = parsed(lines, 'shot').filter((e) => e.bot);
    assert.ok(botShots.length > 20, `bots fired ${botShots.length} times`);
    const aimed = botShots.filter((e) => e.target !== null);
    assert.ok(aimed.length > 0);
    for (const e of aimed) {
      const t = e.target as { id: number; protect: number; inCab: boolean };
      assert.equal(typeof t.id, 'number');
      assert.ok(t.protect === 0 && !t.inCab, `a bot shot at a protected target: ${JSON.stringify(e)}`);
    }
  });

  it('a kill carries the victim protection fields, the headshot flag and the cause', () => {
    const { game, p, q, lines } = setup(true);
    for (const x of [p, q]) Object.assign(x.state, { dropping: false, onGround: true, protect: 0, deploy: 0, reload: 0, nextFire: 0 });
    Object.assign(q.state, { x: p.state.x, y: p.state.y, z: p.state.z - 100, health: 1, armor: 0 });
    q.history.length = 0;
    q.histHead = 0;
    for (let i = 0; i < 4; i++) game.update(); // a snapshot goes out for q
    send(game, p, BTN.ATTACK);
    const kill = parsed(lines, 'kill')[0];
    assert.ok(kill, lines.join('\n'));
    assert.partialDeepStrictEqual(kill, {
      by: { id: p.id, name: 'P', bot: false }, to: { id: q.id, name: 'Q', bot: false }, hp: 0, cause: 'shot',
      victimProtect: 0, victimInCab: false, victimSnapProtect: false, victimSnapInCab: false,
    });
    assert.equal(typeof kill.headshot, 'boolean');
    assert.ok('victimTicksSinceLand' in kill && 'victimTicksSinceProtectEnd' in kill && 'victimProtectEndReason' in kill);
    assert.equal(parsed(lines, 'hit').length >= 1, true);
  });

  it('a death at the map limit in an elimination round is logged as `bounds`, not as a shot', () => {
    const { game, p, lines } = setup(true);
    Object.assign(p.state, { dropping: false, onGround: true, protect: 29 });
    const inner = internals(game);
    mock.method(inner, 'liveElimination', () => true);
    inner.elimination = { kind: 'playing' };
    p.state.y = -500;
    inner.keepInBounds(p);
    assert.equal(p.alive, false);
    const kill = parsed(lines, 'kill')[0];
    assert.partialDeepStrictEqual(kill, { by: null, cause: 'bounds', victimProtect: 29 });
    assert.equal(kill.dmg, 0);
    assert.equal(parsed(lines, 'hit').length, 0);
  });

  it('a death in lava has no killer: `by` is null, `cause` lava, nothing is logged as a hit', () => {
    const lines: string[] = [];
    const game = new Game({
      maxPlayers: 4, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 1, modes: 'ffa', maps: ['forja-vulcao'], random: seededRandom(5),
      weaponJam: false, combatLog: (l) => lines.push(l),
    });
    const p = game.join('P', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
    game.update();
    // the south-east pool, on the platform (see lava.test.ts)
    Object.assign(p.state, { x: 190, y: 96, z: 190, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0, deploy: 0, health: 1 });
    for (let i = 0; i < LAVA_BATCH_TICKS && p.alive; i++) {
      Object.assign(p.state, { x: 190, y: 96, z: 190, dropping: false, protect: 0 });
      game.update();
    }
    assert.equal(p.alive, false);
    const kill = parsed(lines, 'kill')[0];
    assert.partialDeepStrictEqual(kill, { by: null, to: { id: p.id }, cause: 'lava', dmg: 0 });
    assert.equal(parsed(lines, 'hit').length, 0);
  });

  it('a self-inflicted death that is not the world keeps `by` equal to `to` (a shooter, a real dmg)', () => {
    const lines: string[] = [];
    const log = new CombatLog((l) => lines.push(l), () => ({ tick: 1, mode: 'tdm', map: 'forja' }));
    const a = { id: 1, name: 'A', bot: false };
    log.spawn(a, [0, 0, 0]);
    const victim = { dropping: false, protect: 0, snapProtect: false, snapInCab: false, inCab: false, ticksSinceLand: 0, ticksSinceProtectEnd: 0, protectEndReason: null };
    log.kill({ by: a, to: a, dmg: 80, hp: 0, weapon: 'MGL', headshot: false, cause: 'explosion', victim } as never);
    assert.partialDeepStrictEqual(parsed(lines, 'kill')[0], { by: { id: 1 }, to: { id: 1 }, dmg: 80, cause: 'explosion' });
  });

  it('forgets a player who leaves', () => {
    const lines: string[] = [];
    const log = new CombatLog((l) => lines.push(l), () => ({ tick: 1, mode: 'tdm', map: 'forja' }));
    log.spawn({ id: 7, name: 'A', bot: false }, [0, 0, 0]);
    assert.equal(log.tracked, 1);
    log.forget(7);
    assert.equal(log.tracked, 0);
  });

  it('Game.leave drops the player from the log', () => {
    const { game, q } = setup(true);
    const log = internals(game).combat;
    const before = log.tracked;
    game.leave(q.id);
    assert.equal(log.tracked, before - 1);
  });
});
