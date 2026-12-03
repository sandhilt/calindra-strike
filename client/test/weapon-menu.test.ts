import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, weaponDef } from '@calindra-strike/shared';
import { categoryMenuKey, categoryWeaponKey, isReadyKey, weaponCategories, weaponMenuKey, weaponMenuLevels, weaponPage, weaponsInCategory, WEAPON_MENU_DIGITS, type WeaponMenuChoice, buttonKeepsKey, PRIMARY_MENU_CHOICES } from '../src/game/weapon-menu.ts';

const original = [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN];

test('digits pick the weapons in menu order, on the row and the numpad', () => {
  original.forEach((id, i) => {
    assert.equal(weaponMenuKey('Digit' + (i + 1), original), id);
    assert.equal(weaponMenuKey('Numpad' + (i + 1), original), id);
  });
});

test('a digit past the last line, zero and other keys pick nothing', () => {
  for (const code of ['Digit' + (original.length + 1), 'Digit0', 'Numpad0', 'KeyW', 'Enter', 'Escape']) {
    assert.equal(weaponMenuKey(code, original), null, code);
  }
});

test('enter, numpad enter and space say pronto, and nothing else does', () => {
  for (const code of ['Enter', 'NumpadEnter', 'Space']) assert.equal(isReadyKey(code), true, code);
  for (const code of ['Digit1', 'KeyW', 'Escape', 'Tab']) assert.equal(isReadyKey(code), false, code);
});

test('only the original mixed loadout keeps its flat shortcuts', () => {
  assert.equal(weaponMenuLevels(original.map(weaponDef)), 1);
  assert.equal(weaponMenuLevels([{ id: 20, category: 'rifle' }]), 1);
  assert.equal(weaponMenuLevels([{ id: 20, category: 'rifle' }, { id: 21, category: 'smg' }]), 2);
});

test('an expanded loadout picks categories in fixed order and weapons in table order', () => {
  const rifles = Array.from({ length: 11 }, (_, index): WeaponMenuChoice => ({ id: 20 + index, category: 'rifle' }));
  const smg: WeaponMenuChoice = { id: 40, category: 'smg' };
  const pistol: WeaponMenuChoice = { id: 41, category: 'pistol' };
  const roster = [rifles[0], smg, ...rifles.slice(1), pistol];

  assert.equal(weaponMenuLevels(roster), 2);
  assert.equal(weaponMenuLevels(rifles), 2);
  assert.deepEqual(weaponCategories(roster), ['pistol', 'smg', 'rifle']);
  assert.equal(categoryMenuKey('Digit1', roster), 'pistol');
  assert.equal(categoryMenuKey('Numpad3', roster), 'rifle');
  assert.equal(categoryMenuKey('Digit4', roster), null);
  assert.equal(categoryWeaponKey('Numpad1', roster, 'smg'), smg);
  assert.equal(categoryWeaponKey('Digit9', roster, 'rifle'), rifles[8]);
  assert.equal(categoryWeaponKey('Digit2', roster, 'rifle', 1), rifles[10]);
  assert.equal(categoryWeaponKey('Digit3', roster, 'rifle', 1), null);
  assert.equal(categoryWeaponKey('Digit0', roster, 'rifle'), null);
});

test('a focused menu button keeps Enter and Space, other keys and other focus still reach the menu', () => {
  assert.equal(buttonKeepsKey(true, 'Enter'), true);
  assert.equal(buttonKeepsKey(true, 'Space'), true);
  assert.equal(buttonKeepsKey(true, 'Digit1'), false);
  assert.equal(buttonKeepsKey(false, 'Enter'), false);
});

test('the live loadout SMG page selects all five weapons in table order', () => {
  assert.equal(weaponMenuLevels(PRIMARY_MENU_CHOICES), 2);
  assert.equal(categoryMenuKey('Digit1', PRIMARY_MENU_CHOICES), 'smg');
  [WEAPON.SMG, WEAPON.LOKI, WEAPON.HEL, WEAPON.VALQUIRIA, WEAPON.SKADI].forEach((id, index) => {
    assert.equal(categoryWeaponKey(`Digit${index + 1}`, PRIMARY_MENU_CHOICES, 'smg')?.id, id);
  });
  assert.equal(categoryWeaponKey('Digit6', PRIMARY_MENU_CHOICES, 'smg'), null);
});

test('every primary on the live roster is reachable through the two-level shortcuts', () => {
  const choices = PRIMARY_MENU_CHOICES;
  assert.ok(choices.length > WEAPON_MENU_DIGITS);
  assert.equal(weaponMenuLevels(choices), 2);
  const reached: number[] = [];
  const categories = weaponCategories(choices);
  assert.deepEqual(categories, ['smg', 'shotgun', 'rifle', 'sniper']);
  categories.forEach((category, index) => {
    assert.equal(categoryMenuKey(`Digit${index + 1}`, choices), category);
    const group = weaponsInCategory(choices, category);
    const pageCount = Math.ceil(group.length / WEAPON_MENU_DIGITS);
    for (let page = 0; page < pageCount; page++) {
      weaponPage(group, page).forEach((weapon, row) => {
        assert.equal(categoryWeaponKey(`Digit${row + 1}`, choices, category, page), weapon);
        assert.equal(categoryWeaponKey(`Numpad${row + 1}`, choices, category, page), weapon);
        reached.push(weapon.id);
      });
    }
    assert.equal(categoryWeaponKey('Digit1', choices, category, pageCount), null);
  });
  assert.deepEqual(reached.toSorted((a, b) => a - b), choices.map(({ id }) => id));
});
