import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AIRDROP_WEAPONS, EXTRA_AIRDROP_WEAPONS, LEGENDARIES, PACKED_STATE_LEN, PRIMARY_CHOICES, WEAPON, WEAPONS, WEAPON_COUNT,
  cloneState, copyState, createPlayerState, cycleWeaponSlot, giveWeapon, packState,
  pickExtraWeapon, pickLegendary, refillReserve, slotWeapon, spawnState, switchWeapon, unpackState, weaponDef, weaponSlot,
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

test('weapon names are unique, and the Azeitadora carries its model name MGL', () => {
  assert.equal(new Set(WEAPONS.map(({ name }) => name)).size, WEAPON_COUNT);
  assert.equal(weaponDef(WEAPON.MGL).name, 'Azeitadora Fafnir MGL');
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
  // The regular airdrop is the three legendaries at their own weights (0.65, 0.35, 0.05).
  assert.deepEqual(LEGENDARIES, [WEAPON.SNIPER, WEAPON.LMG, WEAPON.SHIELD]);
  assert.equal(pickLegendary(0), WEAPON.SNIPER);
  assert.equal(pickLegendary(0.5), WEAPON.SNIPER);
  assert.equal(pickLegendary(0.7), WEAPON.LMG);
  assert.equal(pickLegendary(0.94), WEAPON.LMG);
  assert.equal(pickLegendary(0.97), WEAPON.SHIELD);
  assert.equal(pickLegendary(1 - Number.EPSILON), WEAPON.SHIELD);
  // Every gun the buy menu sells can fall. The extras are the ones that are neither legendary nor the Azeitadora, which falls only in the regular crate through its own roll.
  assert.deepEqual(AIRDROP_WEAPONS, WEAPONS.filter((def) => def.price !== null).map((def) => def.id));
  assert.deepEqual(EXTRA_AIRDROP_WEAPONS, AIRDROP_WEAPONS.filter((id) => !LEGENDARIES.includes(id) && id !== WEAPON.MGL));
  for (const id of [WEAPON.HAMMER, WEAPON.PISTOL]) assert.equal(AIRDROP_WEAPONS.includes(id), false);
  assert.equal(AIRDROP_WEAPONS.includes(WEAPON.MGL), true);
  assert.equal(EXTRA_AIRDROP_WEAPONS.includes(WEAPON.MGL), false);
  assert.equal(weaponDef(WEAPON.SMG).airdrop, undefined);
});

test('the extra airdrops pick every other gun, each as often as the next, and never a legendary or the Azeitadora', () => {
  const rolls = 20_000;
  const counts = new Map<number, number>();
  for (let i = 0; i < rolls; i++) {
    const id = pickExtraWeapon(i / rolls);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  assert.deepEqual([...counts.keys()].toSorted((x, y) => x - y), [...EXTRA_AIRDROP_WEAPONS].toSorted((x, y) => x - y));
  const sizes = [...counts.values()];
  assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
  for (const id of [...LEGENDARIES, WEAPON.MGL]) assert.equal(counts.has(id), false);
  assert.equal(pickExtraWeapon(1 - Number.EPSILON), EXTRA_AIRDROP_WEAPONS[EXTRA_AIRDROP_WEAPONS.length - 1]);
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
