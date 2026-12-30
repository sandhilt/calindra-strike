import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_MODES, LOOT_BAG_LIFETIME_TICKS, LOOT_REACH_UNITS, LOOT_REACH_VERTICAL_UNITS, MODE_RULES, WEAPON, bagFromPlayer, hasEconomy, lootExpired, lootRule, cloneState, createPlayerState, inLootReach, lootFromRow, lootRow,
  magCapacity, reserveCapacity, takeFromBag, weaponDef, type LootBag, type PlayerState, type WeaponId,
} from '../src/index.ts';

const PISTOL = WEAPON.PISTOL;
const pistolCap = reserveCapacity(weaponDef(PISTOL), false);

/** A player holding `primary`, with the given rounds (the pistol is full unless told otherwise). */
function taker(primary: WeaponId, mag = 0, reserve = 0, pistolReserve = pistolCap): PlayerState {
  const s = createPlayerState();
  s.primary = primary;
  s.weapon = primary;
  s.mag[primary] = mag;
  s.reserve[primary] = reserve;
  s.mag[PISTOL] = weaponDef(PISTOL).mag;
  s.reserve[PISTOL] = pistolReserve;
  return s;
}

function bag(w: WeaponId, over: Partial<LootBag> = {}): LootBag {
  return { id: 7, x: 0, y: 0, z: 0, w, mag: 0, reserve: 0, pistolMag: 0, pistolReserve: 0, dropTick: 0, ...over };
}

const rifleCap = reserveCapacity(weaponDef(WEAPON.RIFLE), false);
const smgCap = reserveCapacity(weaponDef(WEAPON.SMG), false);

describe('bagFromPlayer', () => {
  it('keeps the primary with its rounds, the pistol rounds and the spot where the player fell', () => {
    const s = taker(WEAPON.RIFLE, 12, 40, 9);
    s.mag[PISTOL] = 4;
    assert.deepEqual(bagFromPlayer(3, s, { x: 10, y: 20, z: -30 }, 500), {
      id: 3, x: 10, y: 20, z: -30, w: WEAPON.RIFLE, mag: 12, reserve: 40, pistolMag: 4, pistolReserve: 9, dropTick: 500,
    });
  });

  it('is null when the player has no rounds at all', () => {
    const empty = taker(WEAPON.RIFLE, 0, 0, 0);
    empty.mag[PISTOL] = 0;
    assert.equal(bagFromPlayer(1, empty, { x: 0, y: 0, z: 0 }, 0), null);
  });

  it('never holds the hammer or the MGL', () => {
    assert.equal(bagFromPlayer(1, taker(WEAPON.HAMMER, 5, 5, 5), { x: 0, y: 0, z: 0 }, 0), null);
    assert.equal(bagFromPlayer(1, taker(WEAPON.MGL, 5, 5, 5), { x: 0, y: 0, z: 0 }, 0), null);
  });

  it('clamps negative rounds to zero', () => {
    const b = bagFromPlayer(1, taker(WEAPON.SMG, 5, -3, 0), { x: 0, y: 0, z: 0 }, 0);
    assert.equal(b?.reserve, 0);
    assert.equal(b?.mag, 5);
  });
});

describe('takeFromBag keeps the drop time', () => {
  it('the bag left by a swap expires with the original drop', () => {
    const s = taker(WEAPON.SMG, 5, 5, 5);
    const left = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 10, reserve: 20, dropTick: 321 }))?.bag;
    assert.equal(left?.dropTick, 321);
  });
});

describe('lootRule', () => {
  const ctx = { live: true, roundPlaying: true, economyOn: true };

  it('is round in the elimination modes, only while a round plays', () => {
    for (const mode of ['lms', 'gincana', 'negocio'] as const) {
      assert.equal(lootRule({ ...ctx, mode }), 'round');
      assert.equal(lootRule({ ...ctx, mode, roundPlaying: false }), 'off', 'a pause or a wait');
    }
  });

  it('is timed in the respawning ZupoCoin modes, only while the economy runs', () => {
    for (const mode of ['ctf', 'defuse', 'almoco'] as const) {
      assert.equal(lootRule({ ...ctx, mode, roundPlaying: false }), 'timed');
      assert.equal(lootRule({ ...ctx, mode, economyOn: false }), 'off', 'the server switched ZPC off');
    }
  });

  it('is off in the modes with neither, and outside a live match', () => {
    for (const mode of ['ffa', 'tdm', 'carrapeta'] as const) assert.equal(lootRule({ ...ctx, mode }), 'off');
    for (const mode of GAME_MODES) assert.equal(lootRule({ ...ctx, mode, live: false }), 'off');
  });

  it('gives every economy mode a loot rule, so a new one cannot be left without bags', () => {
    // Fecha Negócio is one life per round, so its bags follow the round like LMS and Gincana, not the respawning modes.
    for (const mode of GAME_MODES) if (hasEconomy(mode)) assert.equal(MODE_RULES[mode].loot, mode === 'negocio' ? 'round' : 'timed', mode);
  });
});

describe('lootExpired', () => {
  const dropped = bag(WEAPON.RIFLE, { dropTick: 100 });

  it('a bag goes exactly at its lifetime, in the round modes and the timed ones', () => {
    for (const rule of ['round', 'timed'] as const) {
      assert.equal(lootExpired(dropped, 100 + LOOT_BAG_LIFETIME_TICKS - 1, rule), false, rule);
      assert.equal(lootExpired(dropped, 100 + LOOT_BAG_LIFETIME_TICKS, rule), true, rule);
      assert.equal(lootExpired(dropped, 100 + 29, rule, 30), false, rule);
      assert.equal(lootExpired(dropped, 100 + 30, rule, 30), true, rule);
    }
  });

  it('an off rule leaves the bag to whoever clears it', () => {
    assert.equal(lootExpired(dropped, 100 + LOOT_BAG_LIFETIME_TICKS * 10, 'off'), false);
  });
});

describe('inLootReach', () => {
  const at = { x: 0, y: 0, z: 0 };

  it('reaches the bag within the horizontal radius, diagonals included', () => {
    assert.equal(inLootReach(at, { x: LOOT_REACH_UNITS, y: 0, z: 0 }), true);
    assert.equal(inLootReach(at, { x: LOOT_REACH_UNITS + 1, y: 0, z: 0 }), false);
    assert.equal(inLootReach(at, { x: 50, y: 0, z: 50 }), true, '70.7 units on the diagonal');
    assert.equal(inLootReach(at, { x: 60, y: 0, z: 60 }), false, '84.9 units on the diagonal');
  });

  it('reaches a bag within the vertical window only', () => {
    assert.equal(inLootReach(at, { x: 0, y: LOOT_REACH_VERTICAL_UNITS, z: 0 }), true);
    assert.equal(inLootReach(at, { x: 0, y: -LOOT_REACH_VERTICAL_UNITS, z: 0 }), true);
    assert.equal(inLootReach(at, { x: 0, y: LOOT_REACH_VERTICAL_UNITS + 1, z: 0 }), false);
    assert.equal(inLootReach(at, { x: 0, y: -LOOT_REACH_VERTICAL_UNITS - 1, z: 0 }), false);
  });
});

describe('takeFromBag, same primary', () => {
  it('moves the magazine into the reserve first, up to the reserve cap, and leaves the rest', () => {
    const s = taker(WEAPON.RIFLE, 10, rifleCap - 10);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 5, reserve: 30 }));
    assert.ok(result);
    assert.equal(result.took, 'ammo');
    assert.equal(result.w, WEAPON.RIFLE);
    assert.equal(s.reserve[WEAPON.RIFLE], rifleCap);
    assert.equal(s.mag[WEAPON.RIFLE], 10, 'the taker keeps its own magazine');
    assert.deepEqual(result.bag && [result.bag.mag, result.bag.reserve], [0, 25]);
  });

  it('takes all of the bag when there is room for it, and the bag is gone', () => {
    const s = taker(WEAPON.RIFLE, 0, 0);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 3, reserve: 4 }));
    assert.equal(result?.bag, null);
    assert.equal(s.reserve[WEAPON.RIFLE], 7);
  });

  it('is null and leaves the state alone when the reserve is full and the bag has no pistol rounds', () => {
    const s = taker(WEAPON.RIFLE, 3, rifleCap);
    const before = cloneState(s);
    assert.equal(takeFromBag(s, bag(WEAPON.RIFLE, { mag: 9, reserve: 9 })), null);
    assert.deepEqual(s, before);
  });

  it('keeps the bag when only part of its rounds fit', () => {
    const s = taker(WEAPON.RIFLE, 0, rifleCap - 1);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 0, reserve: 5 }));
    assert.deepEqual(result?.bag && [result.bag.mag, result.bag.reserve], [0, 4]);
    assert.equal(s.reserve[WEAPON.RIFLE], rifleCap);
  });
});

describe('takeFromBag, a different primary', () => {
  it('swaps: the taker gets the bag gun with its rounds, the bag keeps the old gun with the taker rounds', () => {
    const s = taker(WEAPON.SMG, 12, 40);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 7, reserve: 30 }));
    assert.ok(result);
    assert.equal(result.took, 'weapon');
    assert.equal(result.w, WEAPON.RIFLE);
    assert.equal(s.primary, WEAPON.RIFLE);
    assert.equal(s.mag[WEAPON.RIFLE], 7);
    assert.equal(s.reserve[WEAPON.RIFLE], 30);
    assert.equal(s.mag[WEAPON.SMG], 0, 'the old gun has left the taker');
    assert.equal(s.reserve[WEAPON.SMG], 0);
    assert.equal(result.bag?.w, WEAPON.SMG);
    assert.deepEqual(result.bag && [result.bag.mag, result.bag.reserve], [12, 40]);
  });

  it('selects the new gun and resets its deploy when the taker held the gun it swaps out', () => {
    const s = taker(WEAPON.SMG, 12, 40);
    s.reload = 9;
    s.zoom = 1;
    s.aiming = true;
    takeFromBag(s, bag(WEAPON.RIFLE, { mag: 7, reserve: 30 }));
    assert.equal(s.weapon, WEAPON.RIFLE);
    assert.equal(s.lastWeapon, WEAPON.SMG);
    assert.equal(s.deploy, weaponDef(WEAPON.RIFLE).deployTicks);
    assert.equal(s.reload, 0);
    assert.equal(s.zoom, 0);
    assert.equal(s.aiming, false);
  });

  it('keeps the held pistol when the taker was not holding the gun it swaps out', () => {
    const s = taker(WEAPON.SMG, 12, 40);
    s.weapon = PISTOL;
    s.deploy = 0;
    takeFromBag(s, bag(WEAPON.RIFLE, { mag: 7, reserve: 30 }));
    assert.equal(s.weapon, PISTOL);
    assert.equal(s.primary, WEAPON.RIFLE);
    assert.equal(s.deploy, 0);
  });

  it('clamps the rounds to the new gun caps, so nothing exceeds a cap', () => {
    const s = taker(WEAPON.SMG, 0, 0);
    takeFromBag(s, bag(WEAPON.RIFLE, { mag: magCapacity(weaponDef(WEAPON.RIFLE), false) + 50, reserve: rifleCap + 50 }));
    assert.equal(s.mag[WEAPON.RIFLE], magCapacity(weaponDef(WEAPON.RIFLE), false));
    assert.equal(s.reserve[WEAPON.RIFLE], rifleCap);
  });

  it('swaps even when the taker has full ammunition for the gun they hold', () => {
    const s = taker(WEAPON.SMG, magCapacity(weaponDef(WEAPON.SMG), false), smgCap);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 1, reserve: 1 }));
    assert.equal(result?.took, 'weapon');
    assert.equal(s.primary, WEAPON.RIFLE);
  });
});

describe('takeFromBag, pistol rounds', () => {
  it('adds the pistol rounds to the pistol reserve up to its cap and leaves the rest', () => {
    const s = taker(WEAPON.RIFLE, 0, rifleCap, pistolCap - 5);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { pistolMag: 10, pistolReserve: 3 }));
    assert.equal(result?.took, 'ammo');
    assert.equal(result?.w, PISTOL);
    assert.equal(s.reserve[PISTOL], pistolCap);
    assert.deepEqual(result?.bag && [result.bag.pistolMag, result.bag.pistolReserve], [5, 3]);
  });

  it('takes pistol rounds alongside the primary rounds, reporting the primary', () => {
    const s = taker(WEAPON.RIFLE, 0, 0, 0);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 2, reserve: 2, pistolMag: 1, pistolReserve: 1 }));
    assert.equal(result?.bag, null);
    assert.equal(result?.w, WEAPON.RIFLE);
    assert.equal(s.reserve[WEAPON.RIFLE], 4);
    assert.equal(s.reserve[PISTOL], 2);
  });
});

describe('takeFromBag, guards', () => {
  it('refuses a bag that holds the MGL or the hammer', () => {
    assert.equal(takeFromBag(taker(WEAPON.RIFLE), bag(WEAPON.MGL, { mag: 5, reserve: 5 })), null);
    assert.equal(takeFromBag(taker(WEAPON.RIFLE), bag(WEAPON.HAMMER, { mag: 5, reserve: 5 })), null);
  });

  it('is deterministic: the same state and bag give the same result', () => {
    const b = bag(WEAPON.SHOTGUN, { mag: 4, reserve: 20, pistolMag: 2, pistolReserve: 6 });
    const first = cloneState(taker(WEAPON.RIFLE, 3, 9, 1));
    const second = cloneState(first);
    assert.deepEqual(takeFromBag(first, b), takeFromBag(second, b));
    assert.deepEqual(first, second);
  });

  it('never leaves a negative count in the bag or the state', () => {
    const s = taker(WEAPON.RIFLE, 0, rifleCap - 2);
    const result = takeFromBag(s, bag(WEAPON.RIFLE, { mag: 1, reserve: 1, pistolMag: 0, pistolReserve: 0 }));
    for (const v of [s.reserve[WEAPON.RIFLE], result?.bag?.mag ?? 0, result?.bag?.reserve ?? 0]) assert.ok(v >= 0);
  });
});

describe('lootRow and lootFromRow', () => {
  it('round-trips a bag to its row and back to what a client sees', () => {
    const row = lootRow(bag(WEAPON.SNIPER, { id: 4, x: 1.23456789012345, y: 96, z: -7.5 }));
    assert.deepEqual(row, [4, 1.2, 96, -7.5, WEAPON.SNIPER]);
    assert.deepEqual(lootFromRow(row), { id: 4, x: 1.2, y: 96, z: -7.5, w: WEAPON.SNIPER });
  });

  it('rejects a row with a weapon id the game does not know, or too short', () => {
    assert.equal(lootFromRow([1, 0, 0, 0, 99]), null);
    assert.equal(lootFromRow([1, 0, 0, 0]), null);
  });
});
