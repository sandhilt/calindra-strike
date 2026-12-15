import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, TICK_RATE, LOOT_BAG_CAP, LOOT_COOLDOWN_TICKS, SNAPSHOT_EVERY_TICKS, WEAPON, reserveCapacity, weaponDef,
  LOOT_BAG_LIFETIME_TICKS, isEliminationMode, giveWeapon, type Cmd, type GameEvent, type GameMode, type LootBag, type WeaponId,
} from '@calindra-strike/shared';
import { Game, type GameOptions, type ServerPlayer } from '../src/game.ts';

const RIFLE_RESERVE = reserveCapacity(weaponDef(WEAPON.RIFLE), false);

interface Round {
  game: Game;
  a: ServerPlayer;
  b: ServerPlayer;
  run(ticks: number): void;
  press(p: ServerPlayer, buttons: number): void;
  bags(): LootBag[];
  takes(p: ServerPlayer): GameEvent[];
  lastSnap(p: ServerPlayer): { lb: unknown[][] } | undefined;
}

/**
 * A playing round in an elimination mode, or a live match in any other mode, with A and B on the ground, and C and D as survivors so that a kill of B
 * or A does not end the round. A holds `aPrimary`, the others a rifle. Placed by hand; physics settles them.
 */
function playingRound(mode: GameMode, aPrimary: WeaponId = WEAPON.RIFLE, options: Partial<GameOptions> = {}): Round {
  const game = new Game({
    maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers: 2, maps: [mode === 'almoco' ? 'shopping' : 'forja'], modes: mode, requireReady: false, ...options,
  });
  const inbox = new Map<number, Record<string, unknown>[]>();
  const join = (name: string, primary: WeaponId): ServerPlayer => {
    const box: Record<string, unknown>[] = [];
    const p = game.join(name, 0, primary, (d) => box.push(JSON.parse(d))) as ServerPlayer;
    inbox.set(p.id, box);
    return p;
  };
  const run = (ticks: number): void => {
    for (let i = 0; i < ticks; i++) game.update();
  };
  const stand = (p: ServerPlayer, x: number, z: number): void => {
    const y = game['groundY'](x, game['map'].dropHeight, z) as number;
    Object.assign(p.state, { x, y, z, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0, deploy: 0 });
    p.alive = true;
  };
  const a = join('A', aPrimary);
  const b = join('B', WEAPON.RIFLE);
  const c = join('C', WEAPON.RIFLE);
  const d = join('D', WEAPON.RIFLE);
  run(1);
  if (isEliminationMode(mode)) assert.equal(game['elimination'].kind, 'playing');
  else assert.equal(game.phase, 'live');
  stand(a, 20, 0);
  stand(b, 0, 0);
  stand(c, 200, 0);
  stand(d, 220, 0);
  return {
    game,
    a,
    b,
    run,
    press: (p, buttons) => {
      const cmd: Cmd = { seq: p.lastSeq + 1, buttons, yaw: p.state.yaw, pitch: p.state.pitch, weapon: 0, interp: game.now() };
      p.queue.push(cmd);
    },
    bags: () => game['lootBags'] as LootBag[],
    takes: (p) => (inbox.get(p.id) ?? [])
      .filter((m) => m.t === 'ev')
      .flatMap((m) => m.e as GameEvent[])
      .filter((e) => e.k === 'take'),
    lastSnap: (p) => (inbox.get(p.id) ?? []).findLast((m) => m.t === 'snap') as { lb: unknown[][] } | undefined,
  };
}

describe('loot bags: where they appear', () => {
  it('leaves a fallen LMS player\'s primary and pistol rounds where they fell', () => {
    const { game, a, b, bags } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.equal(bags().length, 1);
    assert.deepEqual(bags()[0], {
      id: 1, x: b.state.x, y: b.state.y, z: b.state.z, w: WEAPON.RIFLE, dropTick: game['tick'],
      mag: weaponDef(WEAPON.RIFLE).mag, reserve: RIFLE_RESERVE,
      pistolMag: weaponDef(WEAPON.PISTOL).mag, pistolReserve: reserveCapacity(weaponDef(WEAPON.PISTOL), false),
    });
  });

  it('leaves a bag in Gincana too', () => {
    const { game, a, b, bags } = playingRound('gincana');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.equal(bags().length, 1);
  });

  for (const mode of ['tdm', 'ffa', 'carrapeta'] as const) {
    it(`leaves no bag in ${mode}, live or not`, () => {
      const { game, a, b, bags } = playingRound(mode);
      game['kill'](b, a, WEAPON.RIFLE, false);
      assert.deepEqual(bags(), []);
    });
  }

  it('leaves no bag in warmup', () => {
    const game = new Game({ maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers: 3, maps: ['forja'], modes: 'ctf', requireReady: false });
    const a = game.join('A', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
    const b = game.join('B', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
    assert.equal(game.phase, 'warmup');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(game['lootBags'], []);
  });

  it('leaves no bag for a player who falls off the map', () => {
    const { game, b, bags } = playingRound('lms');
    b.state.y = -300;
    game['dropLootBag'](b);
    assert.deepEqual(bags(), []);
  });

  it(`keeps at most ${LOOT_BAG_CAP} bags, dropping the oldest`, () => {
    const { game, b, bags } = playingRound('lms');
    for (let i = 0; i < LOOT_BAG_CAP + 3; i++) game['dropLootBag'](b);
    assert.equal(bags().length, LOOT_BAG_CAP);
    assert.equal(bags()[0].id, 4);
  });

  it('empties the bags when the round ends', () => {
    const { game, a, b, bags, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.equal(bags().length, 1);
    (game['elimination'] as { endsAt: number }).endsAt = game.now() - 1;
    run(1);
    assert.equal(game['elimination'].kind, 'pause');
    assert.deepEqual(bags(), []);
  });
});

describe('loot bags: taking them', () => {
  it('a fresh USE press moves the rounds the taker has room for, and the bag keeps the rest', () => {
    const { game, a, b, bags, takes, press, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    a.state.reserve[WEAPON.RIFLE] = RIFLE_RESERVE - 5;
    press(a, BTN.USE);
    run(1);
    assert.equal(a.state.reserve[WEAPON.RIFLE], RIFLE_RESERVE);
    assert.equal(bags()[0].mag, weaponDef(WEAPON.RIFLE).mag - 5, 'the magazine gives up the rounds first');
    assert.deepEqual(takes(a), [{ k: 'take', id: a.id, bag: 1, w: WEAPON.RIFLE, swap: 0 }]);
  });

  it('a USE held from the last command takes once, not again', () => {
    const { game, a, b, takes, press, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    a.state.reserve[WEAPON.RIFLE] = 0;
    press(a, BTN.USE);
    press(a, BTN.USE);
    press(a, BTN.USE);
    run(3);
    assert.equal(takes(a).length, 1);
  });

  it('a second press waits out the cooldown, then takes again', () => {
    const { game, a, b, takes, press, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    a.state.reserve[WEAPON.RIFLE] = 0;
    press(a, BTN.USE);
    run(1);
    assert.equal(takes(a).length, 1);
    press(a, 0);
    run(1);
    a.state.reserve[WEAPON.RIFLE] = 0;
    press(a, BTN.USE);
    run(1);
    assert.equal(takes(a).length, 1, 'too soon after the take');
    run(LOOT_COOLDOWN_TICKS);
    press(a, 0);
    run(1);
    press(a, BTN.USE);
    run(1);
    assert.equal(takes(a).length, 2);
  });

  it('a different primary swaps: the taker gets the bag gun and the bag keeps the old one with its rounds', () => {
    const { game, a, b, bags, takes, press, run } = playingRound('lms', WEAPON.SMG);
    game['kill'](b, a, WEAPON.RIFLE, false);
    const smgMag = a.state.mag[WEAPON.SMG];
    const smgReserve = a.state.reserve[WEAPON.SMG];
    press(a, BTN.USE);
    run(1);
    assert.equal(a.state.primary, WEAPON.RIFLE);
    assert.equal(a.state.weapon, WEAPON.RIFLE, 'the gun the taker held is swapped out, so the new one is selected');
    assert.equal(bags()[0].w, WEAPON.SMG);
    assert.equal(bags()[0].mag, smgMag);
    assert.equal(bags()[0].reserve, smgReserve);
    assert.deepEqual(takes(a), [{ k: 'take', id: a.id, bag: 1, w: WEAPON.RIFLE, swap: 1 }]);
  });

  it('a dead player cannot take', () => {
    const { game, a, b, bags, takes, press, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    a.alive = false;
    press(a, BTN.USE);
    run(1);
    assert.deepEqual(takes(a), []);
    assert.equal(bags().length, 1);
  });

  it('a player who has not landed cannot take', () => {
    const { game, a, b, bags, takes, press, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    // Hovering over the bag's height, still dropping: the taker has room, so only the landing check can refuse it.
    Object.assign(a.state, { y: b.state.y + 30, onGround: false, dropping: true });
    a.state.reserve[WEAPON.RIFLE] = 0;
    game['lootBags'] = bags().map((bag) => ({ ...bag, x: a.state.x, y: a.state.y, z: a.state.z }));
    press(a, BTN.USE);
    run(1);
    assert.equal(a.state.dropping, true);
    assert.deepEqual(takes(a), []);
    assert.equal(bags().length, 1);
  });
});

describe('loot bags: ZupoCoin modes', () => {
  for (const mode of ['ctf', 'defuse', 'almoco'] as const) {
    it(`leaves a bag in ${mode} on a death`, () => {
      const { game, a, b, bags } = playingRound(mode);
      game['kill'](b, a, WEAPON.RIFLE, false);
      assert.equal(bags().length, 1);
      assert.equal(bags()[0].w, WEAPON.RIFLE);
      assert.equal(bags()[0].dropTick, game['tick']);
    });
  }

  it('leaves no bag when the server has the economy switched off', () => {
    const game = new Game({
      maxPlayers: 8, matchMs: 180_000, podiumMs: 5000, warmupMinPlayers: 2, maps: ['forja'], modes: 'ctf', requireReady: false,
      zpc: { enabled: false, start: 800, cap: 16000, buyWindowMs: 30_000, balanceStepMs: 5000 },
    });
    const a = game.join('A', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
    const b = game.join('B', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
    game.update();
    assert.equal(game.phase, 'live');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(game['lootBags'], []);
  });

  it('a golden primary drops as the standard gun, and the taker is not golden', () => {
    const { game, a, b, bags, press, run } = playingRound('ctf');
    giveWeapon(a.state, WEAPON.SMG);
    b.state.gold = true;
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.equal(bags()[0].w, WEAPON.RIFLE);
    a.state.gold = true;
    assert.equal(a.state.primary, WEAPON.SMG);
    press(a, BTN.USE);
    run(1);
    assert.equal(a.state.primary, WEAPON.RIFLE);
    assert.equal(a.state.gold, false, 'a golden gun is a purchase: swapping it away does not carry it over');
  });

  it('a fresh USE press swaps the primary, as in the elimination modes', () => {
    const { game, a, b, bags, takes, press, run } = playingRound('ctf');
    giveWeapon(a.state, WEAPON.SMG);
    game['kill'](b, a, WEAPON.RIFLE, false);
    press(a, BTN.USE);
    run(1);
    assert.equal(a.state.primary, WEAPON.RIFLE);
    assert.equal(bags()[0].w, WEAPON.SMG);
    assert.deepEqual(takes(a), [{ k: 'take', id: a.id, bag: 1, w: WEAPON.RIFLE, swap: 1 }]);
  });

  it('a bag disappears after its lifetime, and not before', () => {
    const { game, a, b, bags, run } = playingRound('ctf');
    game['kill'](b, a, WEAPON.RIFLE, false);
    run(LOOT_BAG_LIFETIME_TICKS - 2);
    assert.equal(bags().length, 1);
    run(2);
    assert.deepEqual(bags(), []);
  });

  it('lasts LOOT_BAG_SECONDS when the operator sets it', () => {
    const { game, a, b, bags, run } = playingRound('ctf', WEAPON.RIFLE, { lootBagSeconds: 10 });
    game['kill'](b, a, WEAPON.RIFLE, false);
    run(10 * TICK_RATE - 2);
    assert.equal(bags().length, 1);
    run(2);
    assert.deepEqual(bags(), []);
  });

  it('keeps an elimination round bag for the whole round: no lifetime there', () => {
    const { game, a, b, bags, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    run(LOOT_BAG_LIFETIME_TICKS + 10);
    assert.equal(bags().length, 1);
  });

  it('keeps at most the cap, dropping the oldest', () => {
    const { game, b, bags } = playingRound('defuse');
    for (let i = 0; i < LOOT_BAG_CAP + 3; i++) game['dropLootBag'](b);
    assert.equal(bags().length, LOOT_BAG_CAP);
    assert.equal(bags()[0].id, 4);
  });

  it('empties the bags when the match ends and when a new match starts', () => {
    const { game, a, b, bags } = playingRound('ctf');
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.equal(bags().length, 1);
    game['endMatch']();
    assert.deepEqual(bags(), []);
    game['kill'](b, a, WEAPON.RIFLE, false);
    assert.deepEqual(bags(), [], 'the podium drops none');
    game['startMatch']();
    assert.deepEqual(bags(), []);
  });
});

describe('loot bags: the snapshot', () => {
  it('carries each bag as an lb row: [id, x, y, z, w]', () => {
    const { game, a, b, lastSnap, run } = playingRound('lms');
    game['kill'](b, a, WEAPON.RIFLE, false);
    run(SNAPSHOT_EVERY_TICKS);
    const rows = lastSnap(a)?.lb;
    assert.equal(rows?.length, 1);
    assert.equal(rows?.[0].length, 5);
    assert.equal(rows?.[0][0], 1);
    assert.equal(rows?.[0][4], WEAPON.RIFLE);
  });

  it('carries an empty lb list when no bag is on the floor', () => {
    const { a, run, lastSnap } = playingRound('lms');
    run(SNAPSHOT_EVERY_TICKS);
    assert.deepEqual(lastSnap(a)?.lb, []);
  });
});
