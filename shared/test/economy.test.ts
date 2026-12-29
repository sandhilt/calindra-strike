import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY_SPAWN_PRIMARY, PRIMARY_CHOICES, effectiveBalance, quoteFactor, storedAfterSpend, ZPC_QUOTE_BALANCE_SWING, ZPC_QUOTE_BASE, ZPC_BALANCE_STEP_DEFAULT_MS, BUY_MENU_WEAPONS, PACKED_STATE_LEN, createPlayerState, giveWeapon, packState, priceOf, spawnState, unpackState, weaponDamage, weaponDef, weaponSlot, ZPC_BALANCE_CAP, WEAPON, WEAPONS, canBuy, canBuyItem, BUY_ITEMS, isBuyItem, MAX_ARMOR, ZPC_ARMOR_PRICE, hasEconomy, isBuyableWeapon, killReward, roundReward, zpcBalanceAfter, zpcQuoteAt, zpcSeries, ZPC_QUOTE_MAX, ZPC_QUOTE_MIN, GAME_MODES, pickLegendary, botPurchase, type BuyState } from '../src/index.ts';

const open: BuyState = {
  serverOn: true,
  modeOn: true,
  phase: 'live',
  alive: true,
  landed: true,
  balance: 5000,
  msSinceSpawn: 10_000,
  buyWindowMs: 30_000,
  shieldOn: true,
};

describe('weapon tables', () => {
  it('give every weapon a kill reward, so a new weapon fails the typecheck until it has one', () => {
    for (const w of WEAPONS) assert.equal(typeof killReward(w.id, false), 'number');
    assert.equal(killReward(WEAPON.HAMMER, false), 1500);
    assert.equal(killReward(WEAPON.SNIPER, false), 100);
  });

  it('sells the arsenal while keeping the spawn pistol and the hammer unavailable', () => {
    assert.equal(priceOf(WEAPON.SKULD, false), 400);
    assert.equal(priceOf(WEAPON.TEMPESTADE, false), 3000);
    assert.equal(priceOf(WEAPON.RIFLE, false), 2700);
    assert.equal(priceOf(WEAPON.PISTOL, false), null);
    assert.equal(priceOf(WEAPON.HAMMER, false), null);
    assert.equal(isBuyableWeapon(WEAPON.HAMMER), false);
    // The Azeitadora is sold standard only: its golden finish and damage boost belong to nobody.
    assert.equal(priceOf(WEAPON.MGL, false), 4200);
    assert.equal(isBuyableWeapon(WEAPON.MGL), true);
    assert.equal(priceOf(WEAPON.MGL, true), null);
    assert.equal(isBuyableWeapon(WEAPONS.length), false);
    assert.equal(isBuyableWeapon('2'), false);
  });

  it('lists every buyable weapon once, in the menu order', () => {
    assert.deepEqual(BUY_MENU_WEAPONS, [
      WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN, WEAPON.SNIPER, WEAPON.LMG, WEAPON.MGL,
      WEAPON.SKULD, WEAPON.SINDRI, WEAPON.GUNGNIR, WEAPON.HUGINN, WEAPON.CORVOS, WEAPON.TEMPESTADE,
      WEAPON.LOKI, WEAPON.HEL, WEAPON.VALQUIRIA, WEAPON.SKADI,
      WEAPON.BERSERKER, WEAPON.HEIMDALL, WEAPON.TYR, WEAPON.FREYR, WEAPON.VIDAR, WEAPON.ODIN,
      WEAPON.ULLR, WEAPON.FENRIR, WEAPON.SURTR, WEAPON.SHIELD, WEAPON.DRAUPNIR, WEAPON.SLEIPNIR,
    ]);
    assert.ok(BUY_MENU_WEAPONS.every((w) => isBuyableWeapon(w)));
    assert.equal(new Set(BUY_MENU_WEAPONS).size, BUY_MENU_WEAPONS.length);
  });
});

describe('rewards', () => {
  it('pays the weapon of the kill and takes money for a teamkill', () => {
    assert.equal(killReward(WEAPON.SHOTGUN, false), 900);
    assert.equal(killReward(WEAPON.RIFLE, true), -300);
  });

  it('pays a round win and a loss', () => {
    assert.equal(roundReward(true), 3250);
    assert.equal(roundReward(false), 1400);
  });

  it('keeps a balance between zero and the cap', () => {
    assert.equal(zpcBalanceAfter(800, -2700), 0);
    assert.equal(zpcBalanceAfter(ZPC_BALANCE_CAP, 3250), ZPC_BALANCE_CAP);
    assert.equal(zpcBalanceAfter(800, 300), 1100);
    assert.equal(zpcBalanceAfter(1000, 500, 1200), 1200);
  });

  it('switches on only in the modes that name the economy', () => {
    const economy = GAME_MODES.filter((mode) => hasEconomy(mode));
    assert.deepEqual(economy, ['ctf', 'defuse', 'almoco']);
  });
});

describe('canBuy', () => {
  it('sells a weapon the player can afford in a live round after landing', () => {
    assert.deepEqual(canBuy(open, WEAPON.SMG), { ok: true, price: 1500 });
  });

  it('refuses in the order the menu explains: server, mode, phase, life, landing, window, sale, money', () => {
    assert.deepEqual(canBuy({ ...open, serverOn: false, modeOn: false, phase: 'warmup', alive: false }, WEAPON.SMG), { ok: false, why: 'server-off' });
    assert.deepEqual(canBuy({ ...open, modeOn: false, phase: 'warmup', alive: false }, WEAPON.SMG), { ok: false, why: 'mode' });
    assert.deepEqual(canBuy({ ...open, phase: 'warmup', alive: false, landed: false }, WEAPON.SMG), { ok: false, why: 'phase' });
    assert.deepEqual(canBuy({ ...open, alive: false, landed: false, msSinceSpawn: 99_999 }, WEAPON.SMG), { ok: false, why: 'dead' });
    assert.deepEqual(canBuy({ ...open, landed: false, msSinceSpawn: 99_999 }, WEAPON.SMG), { ok: false, why: 'airborne' });
    assert.deepEqual(canBuy({ ...open, msSinceSpawn: 30_001 }, WEAPON.SMG), { ok: false, why: 'late' });
    assert.deepEqual(canBuy({ ...open, balance: 0 }, WEAPON.PISTOL), { ok: false, why: 'not-for-sale' });
    assert.deepEqual(canBuy({ ...open, balance: 1499 }, WEAPON.SMG), { ok: false, why: 'broke' });
  });

  it('accepts a balance equal to the price up to the buy deadline', () => {
    assert.deepEqual(canBuy({ ...open, msSinceSpawn: 29_999, balance: 1500 }, WEAPON.SMG), { ok: true, price: 1500 });
    assert.deepEqual(canBuy({ ...open, msSinceSpawn: 30_000 }, WEAPON.SMG), { ok: false, why: 'late' });
  });
});

describe('armour offer', () => {
  const hurt = { armor: 0 };

  it('is priced as a quarter-ish of the rifle, in the table, and recognised by its id only', () => {
    assert.equal(BUY_ITEMS.armor.price, ZPC_ARMOR_PRICE);
    assert.ok(ZPC_ARMOR_PRICE > 0 && ZPC_ARMOR_PRICE < (priceOf(WEAPON.RIFLE, false) ?? 0));
    assert.equal(isBuyItem('armor'), true);
    for (const v of ['helmet', 'toString', '__proto__', '', 2, null, undefined, {}]) assert.equal(isBuyItem(v), false);
  });

  it('sells to a player with room for armour and sets it to the maximum', () => {
    assert.deepEqual(canBuyItem(open, hurt, 'armor'), { ok: true, price: ZPC_ARMOR_PRICE });
    assert.deepEqual(canBuyItem(open, { armor: MAX_ARMOR - 1 }, 'armor'), { ok: true, price: ZPC_ARMOR_PRICE });
    const state = { armor: 12 };
    BUY_ITEMS.armor.give(state);
    assert.equal(state.armor, MAX_ARMOR);
  });

  it('refuses at full armour, including a Carrapeta holder above the maximum, before asking for money', () => {
    assert.deepEqual(canBuyItem(open, { armor: MAX_ARMOR }, 'armor'), { ok: false, why: 'armor-full' });
    assert.deepEqual(canBuyItem(open, { armor: 200 }, 'armor'), { ok: false, why: 'armor-full' });
    assert.deepEqual(canBuyItem({ ...open, balance: 0 }, { armor: MAX_ARMOR }, 'armor'), { ok: false, why: 'armor-full' });
  });

  it('keeps the weapon order: server, mode, phase, life, landing, window, then the item rules, then money', () => {
    const at = (s: Partial<BuyState>, have = hurt) => canBuyItem({ ...open, ...s }, have, 'armor');
    assert.deepEqual(at({ serverOn: false, modeOn: false, phase: 'warmup', alive: false }), { ok: false, why: 'server-off' });
    assert.deepEqual(at({ modeOn: false, phase: 'warmup', alive: false }), { ok: false, why: 'mode' });
    assert.deepEqual(at({ phase: 'warmup', alive: false }), { ok: false, why: 'phase' });
    assert.deepEqual(at({ alive: false, landed: false }), { ok: false, why: 'dead' });
    assert.deepEqual(at({ landed: false, msSinceSpawn: 99_999 }), { ok: false, why: 'airborne' });
    assert.deepEqual(at({ msSinceSpawn: 30_000 }, { armor: MAX_ARMOR }), { ok: false, why: 'late' });
    assert.deepEqual(at({ balance: ZPC_ARMOR_PRICE - 1 }), { ok: false, why: 'broke' });
    assert.deepEqual(at({ balance: ZPC_ARMOR_PRICE }), { ok: true, price: ZPC_ARMOR_PRICE });
  });
});

describe('ZupoCoin quote', () => {
  it('is a six digit whole number inside its bounds at any time', () => {
    for (let t = 0; t < 5_000_000; t += 37_123) {
      const q = zpcQuoteAt(t);
      assert.equal(Number.isInteger(q), true);
      assert.ok(q >= ZPC_QUOTE_MIN && q <= ZPC_QUOTE_MAX, `quote ${q} at ${t}`);
      assert.equal(String(q).length, 6);
    }
  });

  it('is the same for every caller at the same server time', () => {
    assert.equal(zpcQuoteAt(123_456), zpcQuoteAt(123_456));
    assert.deepEqual(zpcSeries(987_654, 10, 2000), zpcSeries(987_654, 10, 2000));
  });

  it('moves over time instead of staying flat', () => {
    const seen = new Set(zpcSeries(0, 60, 4000));
    assert.ok(seen.size > 30, `only ${seen.size} distinct quotes`);
  });

  it('gives a series that ends at the quote of the given time, oldest first', () => {
    const series = zpcSeries(60_000, 12, 5000);
    assert.equal(series.length, 12);
    assert.equal(series[11], zpcQuoteAt(60_000));
    assert.equal(series[0], zpcQuoteAt(60_000 - 11 * 5000));
  });
});

it('offers gold variants for buyable primaries within the default cap', () => {
  for (const def of WEAPONS) {
    const { id } = def;
    const standard = priceOf(id, false);
    const gold = priceOf(id, true);
    if (standard === null || weaponSlot(def) !== 1 || def.shield !== undefined || def.holderGun) {
      assert.equal(gold, null);
    } else {
      assert.equal(gold, standard * 2);
      assert.ok(gold !== null && gold <= ZPC_BALANCE_CAP);
    }
  }
  assert.equal(priceOf(WEAPON.LMG, true), 11500);
});

it('uses the gold price after applying the same ordered refusals', () => {
  assert.deepEqual(canBuy({ ...open, balance: 2999 }, WEAPON.SMG, true), { ok: false, why: 'broke' });
  assert.deepEqual(canBuy({ ...open, balance: 3000 }, WEAPON.SMG, true), { ok: true, price: 3000 });
  assert.deepEqual(canBuy({ ...open, balance: 0, msSinceSpawn: 30_001 }, WEAPON.HAMMER, true), { ok: false, why: 'late' });
  assert.deepEqual(canBuy({ ...open, balance: 0 }, WEAPON.HAMMER, true), { ok: false, why: 'not-for-sale' });
});

it('multiplies normal golden hitscan damage and leaves heavy swings at their own damage', () => {
  for (const weapon of BUY_MENU_WEAPONS) {
    const def = weaponDef(weapon);
    assert.equal(weaponDamage(def, true, false), def.damage * 1.25);
    assert.equal(weaponDamage(def, false, false), def.damage);
  }
  const hammer = weaponDef(WEAPON.HAMMER);
  assert.equal(weaponDamage(hammer, true, true), hammer.heavy?.damage);
});

it('round-trips the gold primary and clears it on a grant or spawn', () => {
  const state = createPlayerState();
  const copy = createPlayerState();
  assert.equal(state.gold, false);
  state.gold = true;
  const packed = packState(state);
  assert.equal(packed.length, PACKED_STATE_LEN);
  unpackState(packed, copy);
  assert.equal(copy.gold, true);
  assert.equal(copy.primary, state.primary);
  assert.deepEqual(copy.reserve, state.reserve);
  giveWeapon(copy, WEAPON.SMG);
  assert.equal(copy.gold, false);
  state.gold = true;
  spawnState(state, 0, 0, 0, 0, WEAPON.RIFLE);
  assert.equal(state.gold, false);
  unpackState(packState(state), copy);
  assert.equal(copy.gold, false);
});

it('keeps the quote factor near one and leaves a base quote neutral', () => {
  assert.equal(ZPC_QUOTE_BALANCE_SWING, 0.03);
  for (let ms = -100_000; ms <= 10_000_000; ms += 113) {
    const factor = quoteFactor(ms, ZPC_BALANCE_STEP_DEFAULT_MS);
    assert.ok(factor >= 1 - ZPC_QUOTE_BALANCE_SWING && factor <= 1 + ZPC_QUOTE_BALANCE_SWING);
  }
  assert.equal(zpcQuoteAt(380_051), ZPC_QUOTE_BASE);
  // A one-millisecond window is the quote itself, so the base quote gives a neutral factor.
  assert.equal(quoteFactor(380_051, 1), 1);
});

describe('ZupoCoin balance window', () => {
  it('has the default window of five seconds', () => {
    assert.equal(ZPC_BALANCE_STEP_DEFAULT_MS, 5000);
  });

  for (const step of [5000, 2000, 10_000]) {
    it(`holds the factor for a whole ${step} ms window and changes only at its edge`, () => {
      let changes = 0;
      for (let w = -3; w < 60; w++) {
        const start = w * step;
        const edge = start + step;
        const held = quoteFactor(start, step);
        assert.equal(quoteFactor(edge - 1, step), held, `window ${w} just before its edge`);
        assert.equal(quoteFactor(edge, step), quoteFactor(edge, 1), `window ${w} at its edge takes the quote there`);
        assert.equal(quoteFactor(edge - 1, step), quoteFactor(start, 1), `window ${w} holds the quote at its start`);
        if (quoteFactor(edge, step) !== held) changes++;
      }
      assert.ok(changes > 10, `only ${changes} changes across 63 windows`);
    });
  }

  it('gives the same factor for every caller at the same server time', () => {
    assert.equal(quoteFactor(123_456, 5000), quoteFactor(123_456, 5000));
    assert.equal(quoteFactor(4_999, 5000), quoteFactor(0, 5000));
  });

  it('keeps the full spendable balance above the default cap, so a larger ZPC_CAP is charged its price', () => {
    assert.equal(effectiveBalance(20_000, 1), 20_000);
    assert.equal(storedAfterSpend(20_000, 1, 1500), 18_500);
  });

  it('charges about the price over the factor above one, even at the default cap', () => {
    const factor = 1.03;
    const charged = 16_000 - storedAfterSpend(16_000, factor, 1500);
    assert.ok(Math.abs(charged - 1500 / factor) <= 1, `charged ${charged}`);
  });

  it('never raises a stored balance through a purchase', () => {
    for (let stored = 0; stored <= 20_000; stored += 137) {
      for (const factor of [0.97, 1, 1.03]) {
        for (const price of [0, 300, 1500]) {
          const after = storedAfterSpend(stored, factor, price);
          assert.ok(after <= stored, `stored ${stored} factor ${factor} price ${price} gave ${after}`);
        }
      }
    }
  });

  it('leaves the quote itself moving continuously inside a window', () => {
    const seen = new Set<number>();
    for (let t = 0; t < 5000; t += 250) seen.add(zpcQuoteAt(t));
    assert.ok(seen.size > 5, `only ${seen.size} distinct quotes inside one window`);
  });
});

it('clamps spendable ZPC and converts a purchase at the fixed price back to stored ZPC', () => {
  assert.equal(effectiveBalance(-100, 1.03), 0);
  assert.equal(effectiveBalance(ZPC_BALANCE_CAP, 1.03), Math.round(ZPC_BALANCE_CAP * 1.03));
  for (const factor of [0.97, 1, 1.03]) {
    const stored = 3000;
    const balance = effectiveBalance(stored, factor);
    assert.equal(storedAfterSpend(stored, factor, balance), 0);
    assert.deepEqual(canBuy({ ...open, balance }, WEAPON.SMG), { ok: true, price: 1500 });
    const left = storedAfterSpend(stored, factor, 1500);
    assert.equal(effectiveBalance(left, factor), balance - 1500);
  }
});

it('the economy spawn primary is a loadout choice that the buy menu also sells', () => {
  assert.ok(PRIMARY_CHOICES.includes(ECONOMY_SPAWN_PRIMARY));
  assert.ok(BUY_MENU_WEAPONS.includes(ECONOMY_SPAWN_PRIMARY));
});

describe('SHIELD_ENABLED off', () => {
  it('takes the shield out of the sale and keeps every other price', () => {
    assert.equal(priceOf(WEAPON.SHIELD, false), weaponDef(WEAPON.SHIELD).price);
    assert.equal(priceOf(WEAPON.SHIELD, false, false), null);
    assert.equal(priceOf(WEAPON.SMG, false, false), weaponDef(WEAPON.SMG).price);
    assert.deepEqual(canBuy(open, WEAPON.SHIELD), { ok: true, price: 1800 });
    assert.deepEqual(canBuy({ ...open, shieldOn: false }, WEAPON.SHIELD), { ok: false, why: 'not-for-sale' });
    assert.deepEqual(canBuy({ ...open, shieldOn: false }, WEAPON.SMG), { ok: true, price: 1500 });
  });

  it('leaves the shield out of the airdrop pool and still picks every other gun', () => {
    const rolls = Array.from({ length: 2000 }, (_, i) => i / 2000);
    assert.ok(rolls.some((r) => pickLegendary(r) === WEAPON.SHIELD));
    const picked = new Set(rolls.map((r) => pickLegendary(r, [WEAPON.SHIELD])));
    assert.equal(picked.has(WEAPON.SHIELD), false);
    assert.equal(pickLegendary(0.9999999, [WEAPON.SHIELD]) !== WEAPON.SHIELD, true);
    const all = new Set(rolls.map((r) => pickLegendary(r)));
    assert.deepEqual([...all].filter((id) => !picked.has(id)), [WEAPON.SHIELD]);
  });
});

describe('botPurchase', () => {
  const ROLLS = Array.from({ length: 1000 }, (_, i) => i / 1000);
  const priceFor = (weapon: (typeof BUY_MENU_WEAPONS)[number], shieldOn = true) => priceOf(weapon, false, shieldOn) ?? Infinity;

  it('picks only a gun the balance covers, never the held primary', () => {
    for (const balance of [0, 400, 1500, 3000, 5000]) {
      for (const roll of ROLLS) {
        const weapon = botPurchase(balance, WEAPON.RIFLE, true, roll);
        if (weapon === null) continue;
        assert.notEqual(weapon, WEAPON.RIFLE);
        assert.ok(priceFor(weapon) <= balance, `${String(weapon)} costs more than ${balance}`);
      }
    }
  });

  it('covers exactly the guns the balance pays for across rolls', () => {
    const expected = new Set(BUY_MENU_WEAPONS.filter((w) => w !== WEAPON.RIFLE && priceFor(w) <= 400));
    assert.deepEqual(new Set(ROLLS.map((roll) => botPurchase(400, WEAPON.RIFLE, true, roll))), expected);
  });

  it('covers every buyable gun with a large balance, and leaves the shield out when it is off', () => {
    const all = new Set(ROLLS.map((roll) => botPurchase(1_000_000, WEAPON.RIFLE, true, roll)));
    assert.deepEqual(all, new Set(BUY_MENU_WEAPONS.filter((w) => w !== WEAPON.RIFLE)));
    const noShield = new Set(ROLLS.map((roll) => botPurchase(1_000_000, WEAPON.RIFLE, false, roll)));
    assert.equal(noShield.has(WEAPON.SHIELD), false);
    assert.equal(noShield.size, all.size - 1);
  });

  it('returns null when the balance covers no gun', () => {
    const cheapest = Math.min(...BUY_MENU_WEAPONS.filter((w) => w !== WEAPON.RIFLE).map((w) => priceFor(w)));
    assert.equal(botPurchase(cheapest - 1, WEAPON.RIFLE, true, 0.5), null);
    assert.notEqual(botPurchase(cheapest, WEAPON.RIFLE, true, 0.5), null);
  });
});
