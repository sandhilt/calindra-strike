import assert from 'node:assert/strict';
import { test } from 'node:test';
import { effectiveBalance, quoteFactor, BUY_MENU_WEAPONS, WEAPON, weaponDef, type BuyRefusal } from '@calindra-strike/shared';
import { buyHint, spendableZpc, buyMenuKey, buyRows, formatZpc, quoteTrend, refusalText, sparkPoints } from '../src/game/zpc.ts';

test('each weapon row has stats, two prices and two shortcut badges', () => {
  const rows = buyRows(16_000);
  assert.deepEqual(rows.map((row) => row.weapon), BUY_MENU_WEAPONS);
  assert.deepEqual(rows.map((row) => row.offers.map((offer) => offer.key)), [[1, 6], [2, 7], [3, 8], [4, 9], [5, 0]]);
  assert.deepEqual(rows.map((row) => row.offers.map((offer) => offer.price)), [
    [2700, 5400], [1500, 3000], [1700, 3400], [4750, 9500], [5750, 11500],
  ]);
  const shotgun = weaponDef(WEAPON.SHOTGUN);
  assert.partialDeepStrictEqual(rows[2], { name: shotgun.name, damage: shotgun.damage, pellets: 9, mag: shotgun.mag });
});

test('each offer shows its own shortfall and equipped status', () => {
  const rows = buyRows(1700, { weapon: WEAPON.SHOTGUN, gold: true });
  assert.deepEqual(rows.map((row) => row.offers.map((offer) => offer.missing)), [[1000, 3700], [0, 1300], [0, 1700], [3050, 7800], [4050, 9800]]);
  const equipped = rows.flatMap((row) => row.offers.filter((offer) => offer.equipped).map((offer) => [row.weapon, offer.gold]));
  assert.deepEqual(equipped, [[WEAPON.SHOTGUN, true]]);
  assert.equal(buyRows(11500).at(-1)?.offers[1].missing, 0);
});

test('Digit and Numpad shortcuts pick every variant, including 0 for the gold LMG', () => {
  for (const prefix of ['Digit', 'Numpad']) {
    for (const [index, weapon] of BUY_MENU_WEAPONS.entries()) {
      assert.deepEqual(buyMenuKey(prefix + (index + 1)), { weapon, gold: false });
      assert.deepEqual(buyMenuKey(prefix + ((index + 6) % 10)), { weapon, gold: true });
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
  const reasons: BuyRefusal[] = ['server-off', 'mode', 'phase', 'dead', 'airborne', 'late', 'not-for-sale', 'broke'];
  const texts = reasons.map((why) => refusalText(why));
  assert.ok(texts.every((text) => text.length > 0));
  assert.equal(new Set(texts).size, reasons.length);
  assert.equal(refusalText('broke'), 'ZPC insuficiente');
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
  assert.equal(buyRows(down)[1].offers[0].missing, 1500 - down);
  assert.equal(buyRows(up)[1].offers[0].missing, 0);
});

test('the hint uses the current binding and rounds up until the deadline', () => {
  assert.equal(buyHint(0, null, 'M'), null);
  assert.equal(buyHint(1, 12000, 'M'), 'M · comprar armas (12 s)');
  assert.equal(buyHint(11999, 12000, 'K'), 'K · comprar armas (1 s)');
  assert.equal(buyHint(12000, 12000, 'K'), null);
  assert.equal(buyHint(12001, 12000, 'K'), null);
});
