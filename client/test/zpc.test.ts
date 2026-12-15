import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effectiveBalance, quoteFactor, BUY_MENU_WEAPONS, MAX_ARMOR, WEAPON, ZPC_ARMOR_PRICE, weaponDef, type BuyRefusal } from '@calindra-strike/shared';
import { numberedMenuItem, WEAPON_MENU_DIGITS } from '../src/game/weapon-menu.ts';
import { offeredWeapons, ARMOR_BOUGHT_NOTICE, BUY_ARMOR_CODE, BUY_WEAPONS, armorOffer, armorRefusal, buyMenuPage, groupedBuyKey, buyHint, buyChoiceAt, buyNavKey, rebuyRefusal, spendableZpc, buyMenuKey, buyRows, formatZpc, quoteTrend, refusalText, sparkPoints, BUY_FLIP_CODE, type BuyCursor } from '../src/game/zpc.ts';

const original = [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN, WEAPON.SNIPER, WEAPON.LMG];

test('each weapon row has stats, two prices and two shortcut badges', () => {
  const rows = buyRows(16_000, null, original);
  assert.deepEqual(rows.map((row) => row.weapon), original);
  assert.deepEqual(rows.map((row) => row.offers.map((offer) => offer.key)), [[1, 6], [2, 7], [3, 8], [4, 9], [5, 0]]);
  assert.deepEqual(rows.map((row) => row.offers.map((offer) => offer.price)), [
    [2700, 5400], [1500, 3000], [1700, 3400], [4750, 9500], [5750, 11500],
  ]);
  const shotgun = weaponDef(WEAPON.SHOTGUN);
  assert.partialDeepStrictEqual(rows[2], { name: shotgun.name, damage: shotgun.damage, pellets: 9, mag: shotgun.mag });
});

test('each offer shows its own shortfall and equipped status', () => {
  const rows = buyRows(1700, { weapon: WEAPON.SHOTGUN, gold: true }, original);
  assert.deepEqual(rows.map((row) => row.offers.map((offer) => offer.missing)), [[1000, 3700], [0, 1300], [0, 1700], [3050, 7800], [4050, 9800]]);
  const equipped = rows.flatMap((row) => row.offers.filter((offer) => offer.equipped).map((offer) => [row.weapon, offer.gold]));
  assert.deepEqual(equipped, [[WEAPON.SHOTGUN, true]]);
  assert.equal(buyRows(11500, null, original).at(-1)?.offers[1].missing, 0);
});

test('Digit and Numpad shortcuts pick every variant, including 0 for the gold LMG', () => {
  for (const prefix of ['Digit', 'Numpad']) {
    for (const [index, weapon] of original.entries()) {
      assert.deepEqual(buyMenuKey(prefix + (index + 1), original), { weapon, gold: false });
      assert.deepEqual(buyMenuKey(prefix + ((index + 6) % 10), original), { weapon, gold: true });
    }
  }
  assert.equal(buyMenuKey('KeyM'), null);
});

test('money reads as ZPC and whole numbers', () => {
  assert.equal(formatZpc(523456), 'ZPC 523456');
  assert.equal(formatZpc(800), 'ZPC 800');
  assert.equal(formatZpc(1234.6), 'ZPC 1235');
});

test('every refusal reason has its own line of text', () => {
  const reasons: BuyRefusal[] = ['server-off', 'mode', 'phase', 'dead', 'airborne', 'late', 'not-for-sale', 'armor-full', 'broke'];
  const texts = reasons.map((why) => refusalText(why));
  assert.ok(texts.every((text) => text.length > 0));
  assert.equal(new Set(texts).size, reasons.length);
  assert.equal(refusalText('broke'), 'ZPC insuficiente');
  assert.equal(refusalText('armor-full'), 'colete cheio');
});

test('the vest is one fixed key on every page, and no other menu key', () => {
  assert.equal(BUY_ARMOR_CODE, 'KeyC');
  assert.notEqual(BUY_ARMOR_CODE, BUY_FLIP_CODE);
  assert.equal(buyNavKey(BUY_ARMOR_CODE, { row: 0, gold: false }), null);
  assert.equal(buyMenuKey(BUY_ARMOR_CODE), null);
  for (const category of [null, 'pistol', 'rifle'] as const) {
    const page = buyMenuPage(BUY_WEAPONS, category);
    const entries: readonly unknown[] = page.kind === 'categories' ? page.categories : page.weapons;
    assert.equal(numberedMenuItem(BUY_ARMOR_CODE, entries), null);
  }
});

test('the vest offer shows its price, the shortfall and whether armour is full', () => {
  assert.deepEqual(armorOffer(5000, 0), { price: ZPC_ARMOR_PRICE, missing: 0, full: false });
  assert.deepEqual(armorOffer(ZPC_ARMOR_PRICE - 50, 40), { price: ZPC_ARMOR_PRICE, missing: 50, full: false });
  assert.deepEqual(armorOffer(5000, MAX_ARMOR), { price: ZPC_ARMOR_PRICE, missing: 0, full: true });
  assert.equal(armorOffer(0, 200).full, true, 'a Carrapeta holder is above the maximum');
  assert.equal(ARMOR_BOUGHT_NOTICE, 'colete comprado');
});

test('the vest checks run in the server order: full armour first, then money', () => {
  assert.equal(armorRefusal(5000, 0), null);
  assert.equal(armorRefusal(ZPC_ARMOR_PRICE, MAX_ARMOR - 1), null);
  assert.equal(armorRefusal(ZPC_ARMOR_PRICE - 1, 0), 'broke');
  assert.equal(armorRefusal(0, MAX_ARMOR), 'armor-full');
  assert.equal(armorRefusal(5000, MAX_ARMOR), 'armor-full');
});

test('the chart line puts the oldest quote left and the highest at the top', () => {
  const points = sparkPoints([10, 30, 20], 100, 40);
  assert.deepEqual(points, [[0, 40], [50, 0], [100, 20]]);
});

test('a flat series sits in the middle, and an empty one draws nothing', () => {
  assert.deepEqual(sparkPoints([5, 5, 5], 60, 30), [[0, 15], [30, 15], [60, 15]]);
  assert.deepEqual(sparkPoints([], 60, 30), []);
  assert.deepEqual(sparkPoints([7], 60, 30), [[0, 15]]);
});

test('the trend compares the last quote with the first', () => {
  assert.equal(quoteTrend([1, 5, 9]), 'up');
  assert.equal(quoteTrend([9, 1, 5]), 'down');
  assert.equal(quoteTrend([4, 0, 4]), 'flat');
  assert.equal(quoteTrend([4]), 'flat');
});

test('buy rows use the live spendable balance for the shortfall', () => {
  const step = 5000;
  assert.equal(spendableZpc(null, 0, step), null);
  // The balance holds for a whole window: the same just before its edge as at its start.
  assert.equal(spendableZpc(1500, 4999, step), spendableZpc(1500, 0, step));
  let below = -1;
  let above = -1;
  for (let at = 0; at < 200 * step && (below < 0 || above < 0); at += step) {
    const factor = quoteFactor(at, step);
    if (factor < 1 && below < 0) below = at;
    if (factor > 1 && above < 0) above = at;
  }
  assert.ok(below >= 0 && above >= 0, 'the quote should go both below and above its base');
  const down = spendableZpc(1500, below, step);
  const up = spendableZpc(1500, above, step);
  assert.equal(down, effectiveBalance(1500, quoteFactor(below, step)));
  assert.equal(up, effectiveBalance(1500, quoteFactor(above, step)));
  assert.ok(down !== null && down < 1500);
  assert.ok(up !== null && up > 1500);
  assert.equal(buyRows(down, null, original)[1].offers[0].missing, 1500 - down);
  assert.equal(buyRows(up, null, original)[1].offers[0].missing, 0);
});

test('the hint uses the current bindings, rounds up until the deadline and names the rebuy key', () => {
  assert.equal(buyHint(0, null, 'M', 'U'), null);
  assert.equal(buyHint(1, 12000, 'M', 'U'), 'M · comprar armas e colete (12 s) · U recompra');
  assert.equal(buyHint(11999, 12000, 'K', 'L'), 'K · comprar armas e colete (1 s) · L recompra');
  assert.equal(buyHint(12000, 12000, 'K', 'L'), null);
  assert.equal(buyHint(12001, 12000, 'K', 'L'), null);
});

test('Up and Down move the row inside the list, and stop at the ends', () => {
  const start: BuyCursor = { row: 0, gold: false };
  assert.deepEqual(buyNavKey('ArrowDown', start), { kind: 'cursor', cursor: { row: 1, gold: false } });
  assert.deepEqual(buyNavKey('ArrowUp', start), { kind: 'cursor', cursor: { row: 0, gold: false } });
  const last: BuyCursor = { row: BUY_MENU_WEAPONS.length - 1, gold: true };
  assert.deepEqual(buyNavKey('ArrowDown', last), { kind: 'cursor', cursor: last });
});

test('G flips the cursor between the standard and the golden offer, and keeps the row', () => {
  assert.equal(BUY_FLIP_CODE, 'KeyG');
  const golden: BuyCursor = { row: 2, gold: true };
  assert.deepEqual(buyNavKey(BUY_FLIP_CODE, { row: 2, gold: false }), { kind: 'cursor', cursor: golden });
  assert.deepEqual(buyNavKey(BUY_FLIP_CODE, golden), { kind: 'cursor', cursor: { row: 2, gold: false } });
});

test('Enter buys the offer under the cursor, and falls back to standard where a weapon has no golden price', () => {
  assert.deepEqual(buyNavKey('Enter', { row: 3, gold: true }, original), { kind: 'buy', choice: { weapon: WEAPON.SNIPER, gold: true } });
  assert.deepEqual(buyNavKey('NumpadEnter', { row: 1, gold: false }, original), { kind: 'buy', choice: { weapon: WEAPON.SMG, gold: false } });
  assert.deepEqual(buyNavKey('Enter', { row: 0, gold: true }, [WEAPON.HAMMER]), { kind: 'buy', choice: { weapon: WEAPON.HAMMER, gold: false } });
  assert.equal(buyChoiceAt({ row: original.length, gold: false }, original), null);
});

test('other keys are not the menu, so M, Esc and the digits keep their own jobs', () => {
  for (const code of ['KeyM', 'Escape', 'Digit1', 'KeyW', 'Space']) assert.equal(buyNavKey(code, { row: 0, gold: false }), null);
});

test('the rebuy checks run in the server order and the first refusal is the reason', () => {
  const open = { alive: true, nowMs: 1000, buyUntilMs: 5000, price: 1500, balance: 1500 };
  assert.equal(rebuyRefusal(open), null);
  assert.equal(rebuyRefusal({ ...open, alive: false, balance: 0, price: null }), 'dead');
  assert.equal(rebuyRefusal({ ...open, buyUntilMs: null }), 'late');
  assert.equal(rebuyRefusal({ ...open, nowMs: 5000 }), 'late');
  assert.equal(rebuyRefusal({ ...open, price: null }), 'not-for-sale');
  assert.equal(rebuyRefusal({ ...open, balance: 1499 }), 'broke');
  assert.equal(refusalText(rebuyRefusal({ ...open, balance: 0 })!), 'ZPC insuficiente');
});

test('twenty buyable weapons use categories, and gold follows the cursor within each category', () => {
  const choices = Array.from({ length: 20 }, (_, id) => ({
    id, category: id < 11 ? 'rifle' as const : id < 16 ? 'smg' as const : 'pistol' as const,
  }));
  assert.equal(buyMenuPage(choices.slice(0, 5), null).kind, 'flat');
  const menu = buyMenuPage(choices, null);
  assert.equal(menu.kind, 'categories');
  assert.deepEqual([...menu.categories], ['pistol', 'smg', 'rifle']);
  const reached: number[] = [];
  for (const [index, category] of menu.categories.entries()) {
    assert.equal(numberedMenuItem(`Numpad${index + 1}`, menu.categories), category);
    const page = buyMenuPage(choices, category);
    assert.equal(page.kind, 'weapons');
    page.weapons.forEach(({ id }, row) => {
      const digit = row % 9 + 1;
      assert.deepEqual(groupedBuyKey(`Digit${digit}`, page.weapons, { row, gold: false }), { weapon: id, gold: false });
      assert.deepEqual(groupedBuyKey(`Numpad${digit}`, page.weapons, { row, gold: true }), { weapon: id, gold: true });
      reached.push(id);
    });
    assert.equal(groupedBuyKey('Digit0', page.weapons, { row: 0, gold: false }), null);
  }
  assert.deepEqual(reached.toSorted((a, b) => a - b), choices.map(({ id }) => id));
});

test('the live pistol page lists standard offers in table order', () => {
  const page = buyMenuPage(BUY_WEAPONS, 'pistol');
  assert.equal(page.kind, 'weapons');
  const pistols = page.weapons.map(({ id }) => id);
  assert.deepEqual(pistols, [WEAPON.SKULD, WEAPON.SINDRI, WEAPON.GUNGNIR, WEAPON.HUGINN, WEAPON.CORVOS, WEAPON.DRAUPNIR]);
  const rows = buyRows(800, { weapon: WEAPON.SKULD, gold: false }, pistols, true);
  assert.deepEqual(rows.map(({ offers }) => offers.map(({ key, gold, equipped }) => [key, gold, equipped])), [
    [[1, false, true]], [[2, false, false]], [[3, false, false]], [[4, false, false]], [[5, false, false]], [[6, false, false]],
  ]);
});

test('a flat menu with fewer offers ignores unassigned digits', () => {
  const weapons = [WEAPON.RIFLE, WEAPON.SMG];
  assert.deepEqual(buyMenuKey('Digit4', weapons), { weapon: WEAPON.SMG, gold: true });
  assert.equal(buyMenuKey('Numpad5', weapons), null);
  assert.equal(buyMenuKey('Digit0', weapons), null);
});

test('the live SMG buy page offers all five weapons in table order', () => {
  const page = buyMenuPage(BUY_WEAPONS, 'smg');
  assert.equal(page.kind, 'weapons');
  assert.deepEqual(page.weapons.map(({ id }) => id), [WEAPON.SMG, WEAPON.LOKI, WEAPON.HEL, WEAPON.VALQUIRIA, WEAPON.SKADI]);
  page.weapons.forEach(({ id }, row) => {
    assert.deepEqual(groupedBuyKey(`Digit${row + 1}`, page.weapons, { row, gold: false }), { weapon: id, gold: false });
    assert.deepEqual(groupedBuyKey(`Numpad${row + 1}`, page.weapons, { row, gold: true }), { weapon: id, gold: true });
  });
});

test('the live grouped buy menu reaches every rifle and sniper in order', () => {
  const menu = buyMenuPage(BUY_WEAPONS, null);
  assert.equal(menu.kind, 'categories');
  assert.ok(menu.categories.includes('rifle'));
  assert.ok(menu.categories.includes('sniper'));
  const rifles = [WEAPON.RIFLE, WEAPON.BERSERKER, WEAPON.HEIMDALL, WEAPON.TYR, WEAPON.FREYR, WEAPON.VIDAR, WEAPON.ODIN];
  const snipers = [WEAPON.SNIPER, WEAPON.ULLR, WEAPON.FENRIR, WEAPON.SURTR];
  for (const category of ['rifle', 'sniper'] as const) {
    const page = buyMenuPage(BUY_WEAPONS, category);
    assert.equal(page.kind, 'weapons');
    assert.deepEqual(page.weapons.map(({ id }) => id), category === 'rifle' ? rifles : snipers);
    page.weapons.forEach(({ id }, row) => {
      const digit = row % WEAPON_MENU_DIGITS + 1;
      assert.deepEqual(groupedBuyKey(`Digit${digit}`, page.weapons, { row, gold: false }), { weapon: id, gold: false });
      assert.deepEqual(groupedBuyKey(`Numpad${digit}`, page.weapons, { row, gold: true }), { weapon: id, gold: true });
    });
  }
});

test('the buy menu drops the shield when the match says SHIELD_ENABLED is off', () => {
  assert.ok(offeredWeapons(true).some(({ id }) => id === WEAPON.SHIELD));
  assert.equal(offeredWeapons(false).some(({ id }) => id === WEAPON.SHIELD), false);
  assert.equal(offeredWeapons(false).length, offeredWeapons(true).length - 1);
});
