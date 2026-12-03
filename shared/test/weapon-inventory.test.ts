import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LEGENDARIES, PACKED_STATE_LEN, PRIMARY_CHOICES, WEAPON, WEAPONS, WEAPON_COUNT,
  cloneState, copyState, createPlayerState, cycleWeaponSlot, giveWeapon, packState,
  pickLegendary, refillReserve, slotWeapon, spawnState, switchWeapon, unpackState, weaponSlot,
  type WeaponDef, type WeaponId,
} from '../src/index.ts';

test('weapon rows have stable ids, unique keys and tags, and a slot for each category', () => {
  assert.equal(WEAPON_COUNT, 8);
  const slots = { melee: 3, pistol: 2, shotgun: 1, smg: 1, rifle: 1, sniper: 1, lmg: 1, special: 1 };
  for (const [id, def] of WEAPONS.entries()) {
    assert.equal(def.id, id);
    assert.match(def.key, /^[a-z][a-z0-9-]*$/);
    assert.equal(weaponSlot(def), slots[def.category]);
  }
  assert.equal(new Set(WEAPONS.map(({ key }) => key)).size, WEAPON_COUNT);
  assert.equal(new Set(WEAPONS.map(({ tag }) => tag)).size, WEAPON_COUNT);
});

test('derived loadout and airdrop pools preserve the current order and odds', () => {
  assert.deepEqual(PRIMARY_CHOICES, [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN]);
  assert.deepEqual(LEGENDARIES, [WEAPON.SNIPER, WEAPON.LMG]);
  assert.equal(pickLegendary(0), WEAPON.SNIPER);
  assert.equal(pickLegendary(0.65 - Number.EPSILON), WEAPON.SNIPER);
  assert.equal(pickLegendary(0.65), WEAPON.LMG);
  assert.equal(pickLegendary(1 - Number.EPSILON), WEAPON.LMG);
});

function withSecondPistol(check: (pistol: WeaponDef) => void): void {
  const table = WEAPONS as WeaponDef[];
  const pistol = { ...table[WEAPON.PISTOL], id: table.length as WeaponId, key: 'test-pistol', tag: 'TEST' };
  table.push(pistol);
  try {
    check(pistol);
  } finally {
    table.pop();
  }
}

test('giveWeapon replaces and equips the gun in its own slot and refuses melee', () => {
  withSecondPistol(({ id, mag, reserve }) => {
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
});

test('self snapshot round-trips carried ammo and jams with a non-default secondary', () => {
  withSecondPistol(({ id }) => {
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
});
