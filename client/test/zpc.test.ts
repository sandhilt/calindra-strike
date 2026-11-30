import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUY_MENU_WEAPONS, WEAPON, isBuyableWeapon, type BuyRefusal } from '@calindra-strike/shared';
import { buyMenuKey, buyRows, formatZpc, quoteTrend, refusalText, sparkPoints } from '../src/game/zpc.ts';

test('the menu lists the five weapons in key order, priced from the shared table', () => {
  const rows = buyRows(1_000_000);
  assert.deepEqual(rows.map((r) => r.weapon), [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN, WEAPON.SNIPER, WEAPON.LMG]);
  assert.deepEqual(rows.map((r) => r.key), [1, 2, 3, 4, 5]);
  assert.deepEqual(rows.map((r) => r.price), [2700, 1500, 1700, 4750, 5750]);
  assert.ok(rows.every((r) => isBuyableWeapon(r.weapon)));
});

test('a line is affordable exactly when the balance covers its price', () => {
  const rows = buyRows(1700);
  assert.deepEqual(rows.map((r) => r.affordable), [false, true, true, false, false]);
  assert.equal(buyRows(5750).at(-1)?.affordable, true);
  assert.equal(buyRows(0).some((r) => r.affordable), false);
});

test('a weapon without a price is never a menu line', () => {
  assert.deepEqual(buyRows(10_000, [WEAPON.PISTOL, WEAPON.MGL, WEAPON.RIFLE]).map((r) => r.weapon), [WEAPON.RIFLE]);
  assert.equal(buyRows(10_000, [WEAPON.PISTOL, WEAPON.MGL, WEAPON.RIFLE])[0]?.key, 3, 'the key keeps its position in the list');
});

test('number keys 1 to 5 pick the menu line, other keys pick nothing', () => {
  assert.equal(buyMenuKey('Digit1'), BUY_MENU_WEAPONS[0]);
  assert.equal(buyMenuKey('Numpad5'), WEAPON.LMG);
  assert.equal(buyMenuKey('Digit6'), null);
  assert.equal(buyMenuKey('Digit0'), null);
  assert.equal(buyMenuKey('KeyM'), null);
  assert.equal(buyMenuKey('Digit2', [WEAPON.SMG]), null, 'a shorter list has no line 2');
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
