import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOT_REACH_UNITS, WEAPON, weaponDef, type LootSpot, type WeaponId } from '@calindra-strike/shared';
import { resetBindings, setBinding } from '../src/game/bindings.ts';
import { lootHint, nearestLootInReach, type LootHintInput } from '../src/game/loot-hint.ts';

const bindings = resetBindings();
const bag = (id: number, w: WeaponId, x = 10, z = 0): LootSpot => ({ id, x, y: 0, z, w });
const me = { x: 0, y: 0, z: 0, primary: WEAPON.RIFLE as WeaponId };
const live: LootHintInput = { mode: 'lms', live: true, economy: false, alive: true, dropping: false, inCab: false, me, bags: [bag(1, WEAPON.RIFLE)] };

test('a bag of the primary the player holds offers the rounds', () => {
  assert.equal(lootHint(bindings, live), 'E · pegar munição');
});

test('a bag of another primary offers the swap, named by the weapon', () => {
  const text = lootHint(bindings, { ...live, bags: [bag(1, WEAPON.SMG)] });
  assert.equal(text, `E · trocar por ${weaponDef(WEAPON.SMG).name}`);
});

test('the nearest bag in reach decides the line', () => {
  const bags = [bag(1, WEAPON.SMG, 40, 0), bag(2, WEAPON.RIFLE, 10, 0)];
  assert.equal(nearestLootInReach(me, bags)?.id, 2);
  assert.equal(lootHint(bindings, { ...live, bags }), 'E · pegar munição');
});

test('no bag in reach gives no line', () => {
  const far = { ...live, bags: [bag(1, WEAPON.RIFLE, LOOT_REACH_UNITS + 10, 0)] };
  assert.equal(lootHint(bindings, far), null);
  assert.equal(lootHint(bindings, { ...live, bags: [] }), null);
});

test('the dead and the spectators get no line', () => {
  assert.equal(lootHint(bindings, { ...live, alive: false }), null);
});

test('a player in a lift cab or shaft gets no line, as the server refuses the take', () => {
  assert.equal(lootHint(bindings, { ...live, inCab: true }), null);
});

test('a dropping player gets no line until they land', () => {
  assert.equal(lootHint(bindings, { ...live, dropping: true }), null);
});

test('modes without bags get no line', () => {
  assert.equal(lootHint(bindings, { ...live, mode: 'ffa' }), null);
  assert.equal(lootHint(bindings, { ...live, mode: 'tdm' }), null);
});

test('the ZupoCoin modes show the line only while the economy runs', () => {
  assert.equal(lootHint(bindings, { ...live, mode: 'ctf', economy: true }), 'E · pegar munição');
  assert.equal(lootHint(bindings, { ...live, mode: 'defuse', economy: true }), 'E · pegar munição');
  assert.equal(lootHint(bindings, { ...live, mode: 'almoco', economy: true }), 'E · pegar munição');
  assert.equal(lootHint(bindings, { ...live, mode: 'ctf', economy: false }), null);
  assert.equal(lootHint(bindings, { ...live, mode: 'carrapeta', economy: false }), null);
});

test('a match that is not live gets no line', () => {
  assert.equal(lootHint(bindings, { ...live, live: false }), null);
});

test('the line shows the bound USE key', () => {
  const rebound = setBinding(bindings, 'use', 'KeyF');
  assert.equal(lootHint(rebound, live), 'F · pegar munição');
});
