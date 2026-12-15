import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AIRDROP_COMMON_WEIGHT, AIRDROP_WEAPONS, PACKED_STATE_LEN, PRIMARY_CHOICES, WEAPON, WEAPONS, WEAPON_COUNT,
  cloneState, copyState, createPlayerState, cycleWeaponSlot, giveWeapon, packState,
  pickLegendary, refillReserve, slotWeapon, spawnState, switchWeapon, unpackState, weaponDef, weaponSlot,
} from '../src/index.ts';

test('weapon rows have stable ids, unique keys and tags, and a slot for each category', () => {
  assert.equal(WEAPON_COUNT, Object.keys(WEAPON).length);
  assert.deepEqual(Object.values(WEAPON), WEAPONS.map(({ id }) => id));
  const slots = { melee: 3, pistol: 2, shotgun: 1, smg: 1, rifle: 1, sniper: 1, lmg: 1, special: 1 };
  for (const [id, def] of WEAPONS.entries()) {
    assert.equal(def.id, id);
    assert.match(def.key, /^[a-z][a-z0-9-]*$/);
    assert.equal(weaponSlot(def), slots[def.category]);
  }
  assert.equal(new Set(WEAPONS.map(({ key }) => key)).size, WEAPON_COUNT);
  assert.equal(new Set(WEAPONS.map(({ tag }) => tag)).size, WEAPON_COUNT);
});

test('Draupnir is the secondary at wire id 28', () => {
  assert.equal(WEAPON.DRAUPNIR, 28);
  const def = weaponDef(28);
  assert.equal(def.key, 'draupnir');
  assert.equal(weaponSlot(def), 2);
});

test('derived loadout and airdrop pools preserve the current order and odds', () => {
  // The menu offers only the three original guns; the other primaries are sold in the ZPC buy menu.
  assert.deepEqual(PRIMARY_CHOICES, [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN]);
  // Every gun the buy menu sells can fall from the sky, and the three legendaries keep their own weights.
  assert.deepEqual(AIRDROP_WEAPONS, WEAPONS.filter((def) => def.price !== null).map((def) => def.id));
  for (const id of [WEAPON.HAMMER, WEAPON.PISTOL, WEAPON.MGL]) assert.equal(AIRDROP_WEAPONS.includes(id), false);
  for (const id of [WEAPON.SNIPER, WEAPON.LMG, WEAPON.SHIELD]) assert.ok(AIRDROP_WEAPONS.includes(id));
  assert.equal(pickLegendary(0), AIRDROP_WEAPONS[0]);
  assert.equal(pickLegendary(1 - Number.EPSILON), AIRDROP_WEAPONS[AIRDROP_WEAPONS.length - 1]);
  assert.equal(weaponDef(WEAPON.SMG).airdrop, undefined);
  assert.ok(AIRDROP_COMMON_WEIGHT > 0);
});

test('every airdrop gun comes up, each in proportion to its weight', () => {
  const rolls = 20_000;
  const counts = new Map<number, number>();
  for (let i = 0; i < rolls; i++) {
    const id = pickLegendary(i / rolls);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  assert.deepEqual([...counts.keys()].toSorted((a, b) => a - b), [...AIRDROP_WEAPONS].toSorted((a, b) => a - b));
  assert.ok(counts.get(WEAPON.SNIPER)! > counts.get(WEAPON.SMG)! * 6);
  assert.equal(Math.abs(counts.get(WEAPON.SMG)! - counts.get(WEAPON.SKULD)!) <= 1, true);
});

test('giveWeapon replaces and equips the gun in its own slot and refuses melee', () => {
  const { id, mag, reserve } = weaponDef(WEAPON.SKULD);
  const s = createPlayerState();
  spawnState(s, 0, 0, 0, 0, WEAPON.RIFLE);
  giveWeapon(s, WEAPON.SMG);
  assert.equal(s.primary, WEAPON.SMG);
  assert.equal(s.weapon, WEAPON.SMG);
  assert.equal(s.secondary, WEAPON.PISTOL);

  s.gold = true;
  giveWeapon(s, id);
  assert.equal(s.primary, WEAPON.SMG);
  assert.equal(s.gold, true);
  assert.equal(s.secondary, id);
  assert.equal(s.weapon, id);
  assert.equal(s.mag[id], mag);
  assert.equal(s.reserve[id], reserve);
  assert.equal(cycleWeaponSlot(s, 'next'), 3);
  assert.equal(slotWeapon(s, 2), id);

  switchWeapon(s, 1);
  switchWeapon(s, 4);
  assert.equal(s.weapon, id);
  s.reserve[id] = 0;
  refillReserve(s);
  assert.equal(s.reserve[id], reserve);

  const before = cloneState(s);
  giveWeapon(s, WEAPON.HAMMER);
  assert.deepEqual(s, before);
  spawnState(s, 0, 0, 0, 0, WEAPON.RIFLE);
  assert.equal(s.secondary, WEAPON.PISTOL);
});

test('self snapshot round-trips carried ammo and jams with a non-default secondary', () => {
  const id = WEAPON.DRAUPNIR;
  const s = createPlayerState();
  spawnState(s, 0, 0, 0, 0, WEAPON.RIFLE);
  giveWeapon(s, id);
  s.mag[s.primary] = 13;
  s.reserve[s.primary] = 19;
  s.jam[s.primary] = 2;
  s.mag[id] = 3;
  s.reserve[id] = 7;
  s.jam[id] = 1;
  const packed = packState(s);
  assert.equal(packed.length, PACKED_STATE_LEN);
  const decoded = cloneState(s);
  decoded.mag[WEAPON.SMG] = 99;
  decoded.reserve[WEAPON.SMG] = 99;
  decoded.jam[WEAPON.SMG] = 99;
  decoded.secondary = WEAPON.PISTOL;
  unpackState(packed, decoded);
  assert.equal(decoded.secondary, id);
  assert.equal(decoded.mag[id], 3);
  assert.equal(decoded.reserve[id], 7);
  assert.equal(decoded.jam[id], 1);
  for (const { id: other } of WEAPONS) {
    if (other === s.primary || other === id) continue;
    assert.deepEqual([decoded.mag[other], decoded.reserve[other], decoded.jam[other]], [0, 0, 0]);
  }
  const copied = createPlayerState();
  copyState(copied, decoded);
  assert.equal(copied.secondary, id);
  assert.deepEqual(packState(copied), packed);
});
