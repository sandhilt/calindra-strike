import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ARMOR, MAX_HEALTH, SUPPLY_BLACK_FRIDAY_ARMOR, SUPPLY_BLACK_FRIDAY_CHANCE, SUPPLY_BLACK_FRIDAY_HEALTH, SUPPLY_BLACK_FRIDAY_SLOT_MS,
  SUPPLY_FLOOR_TOLERANCE_UNITS, SUPPLY_RADIUS_UNITS, WEAPON, createPlayerState, getMaps, inSupplyReach, needsSupply, resupply, spawnState,
  supplyKindAt, weaponDef,
} from '../src/index.ts';

function player(primary: 2 | 3 | 4 = WEAPON.RIFLE) {
  const s = createPlayerState();
  spawnState(s, 0, 0, 0, 0, primary);
  s.armor = MAX_ARMOR;
  return s;
}

describe('supply stands', () => {
  it('give nothing to a player who has everything, and something to one who lacks any one thing', () => {
    const s = player();
    assert.equal(needsSupply(s), false);
    s.health -= 1;
    assert.equal(needsSupply(s), true);
    s.health = MAX_HEALTH;
    s.armor = 0;
    assert.equal(needsSupply(s), true);
    s.armor = MAX_ARMOR;
    s.mag[WEAPON.RIFLE] -= 1;
    assert.equal(needsSupply(s), true);
    s.mag[WEAPON.RIFLE] = weaponDef(WEAPON.RIFLE).mag;
    s.reserve[WEAPON.PISTOL] = 0;
    assert.equal(needsSupply(s), true);
  });

  it('restock health, armour and the magazines and reserves of the primary and the pistol, nothing else', () => {
    const s = player(WEAPON.SHOTGUN);
    s.health = 12;
    s.armor = 0;
    s.mag.fill(0);
    s.reserve.fill(0);
    const kills = s.tick;
    resupply(s);
    assert.equal(s.health, MAX_HEALTH);
    assert.equal(s.armor, MAX_ARMOR);
    for (const id of [WEAPON.SHOTGUN, WEAPON.PISTOL]) {
      assert.equal(s.mag[id], weaponDef(id).mag);
      assert.equal(s.reserve[id], weaponDef(id).reserve);
    }
    assert.equal(s.reserve[WEAPON.RIFLE], 0, 'a gun the player does not carry stays empty');
    assert.equal(s.tick, kills);
    assert.equal(needsSupply(s), false);
  });

  it('end a reload in progress, since the magazine is full again', () => {
    const s = player();
    s.mag[WEAPON.RIFLE] = 0;
    s.reload = 40;
    resupply(s);
    assert.equal(s.reload, 0);
    assert.equal(s.mag[WEAPON.RIFLE], weaponDef(WEAPON.RIFLE).mag);
  });

  it('never lowers health or armour: a usual box leaves a player above its line where he is', () => {
    const s = player();
    s.health = 200;
    s.armor = 150;
    s.mag[WEAPON.RIFLE] = 0;
    assert.equal(needsSupply(s), true, 'the ammunition still needs it');
    resupply(s);
    assert.equal(s.health, 200);
    assert.equal(s.armor, 150);
    assert.equal(s.mag[WEAPON.RIFLE], weaponDef(WEAPON.RIFLE).mag);
  });

  it('reach the stand floor only: close enough sideways and within a step or a jump in height', () => {
    const stand = { x: 100, y: 384, z: -300 };
    assert.equal(inSupplyReach({ x: 100 + SUPPLY_RADIUS_UNITS - 1, y: 384, z: -300 }, stand), true);
    assert.equal(inSupplyReach({ x: 100 + SUPPLY_RADIUS_UNITS + 1, y: 384, z: -300 }, stand), false);
    assert.equal(inSupplyReach({ x: 100, y: 384 + SUPPLY_FLOOR_TOLERANCE_UNITS, z: -300 }, stand), true);
    assert.equal(inSupplyReach({ x: 100, y: 192, z: -300 }, stand), false, 'the food court below is another floor');
  });

  it('stand one on each Mirante of Shopping Valhalla, on the dais, and the Natal variant has the same pair', () => {
    const shopping = getMaps().find((m) => m.id === 'shopping');
    assert.ok(shopping);
    assert.deepEqual(shopping.supplies, [{ x: 0, y: 384, z: -880 }, { x: 0, y: 384, z: 880 }]);
    assert.deepEqual(getMaps().find((m) => m.id === 'shopping-natal')?.supplies, shopping.supplies);
  });
});

const SLOT = SUPPLY_BLACK_FRIDAY_SLOT_MS;

describe('Black Friday supply box', () => {
  it('is the same for everyone within a slot, and the first slot is always the usual box', () => {
    assert.equal(supplyKindAt(0, 0), 'standard');
    assert.equal(supplyKindAt(SLOT - 1, 0), 'standard');
    for (let slot = 1; slot < 50; slot++) {
      assert.equal(supplyKindAt(slot * SLOT + 1, 1), supplyKindAt(slot * SLOT + SLOT - 1, 1));
    }
  });

  it('turns up in about the chance share of slots, and two stands do not turn black together', () => {
    const slots = 20_000;
    let first = 0;
    let differ = 0;
    for (let slot = 1; slot <= slots; slot++) {
      const a = supplyKindAt(slot * SLOT, 0) === 'blackFriday';
      const b = supplyKindAt(slot * SLOT, 1) === 'blackFriday';
      if (a) first++;
      if (a !== b) differ++;
    }
    assert.ok(Math.abs(first / slots - SUPPLY_BLACK_FRIDAY_CHANCE) < 0.02, `share ${first / slots}`);
    assert.ok(differ > 0);
  });

  it('a player at full health and armour needs it, takes it to 200 and 200, and then does not need it', () => {
    const s = player();
    assert.equal(needsSupply(s), false);
    assert.equal(needsSupply(s, 'blackFriday'), true);
    resupply(s, 'blackFriday');
    assert.equal(s.health, SUPPLY_BLACK_FRIDAY_HEALTH);
    assert.equal(s.armor, SUPPLY_BLACK_FRIDAY_ARMOR);
    assert.equal(needsSupply(s, 'blackFriday'), false);
  });

  it('a player at 200 and 200 does not take the box, and the box never lowers a player above its line', () => {
    const s = player();
    s.health = 250;
    s.armor = 200;
    assert.equal(needsSupply(s, 'blackFriday'), false);
    s.health = 200;
    s.armor = 200;
    assert.equal(needsSupply(s, 'blackFriday'), false);
    s.health = 230;
    s.armor = 100;
    resupply(s, 'blackFriday');
    assert.equal(s.health, 230);
    assert.equal(s.armor, 200);
  });

  it('the usual box does not raise a player to the Black Friday line', () => {
    const s = player();
    resupply(s);
    assert.equal(s.health, MAX_HEALTH);
    assert.equal(s.armor, MAX_ARMOR);
    assert.equal(needsSupply(s, 'blackFriday'), true);
  });
});
