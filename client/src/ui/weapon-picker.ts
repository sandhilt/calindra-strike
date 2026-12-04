import type { WeaponDef, WeaponId } from '@calindra-strike/shared';
import { numberedMenuItem, stepWeapon, weaponPickerGroups, WEAPON_CATEGORY_LABEL, WEAPON_MENU_DIGITS } from '../game/weapon-menu.ts';
import { row } from './controls.ts';
import { h } from './dom.ts';

export function weaponPicker(
  label: string, choices: readonly WeaponDef[], selected: WeaponId, pick: (id: WeaponId) => void, hint?: string,
  current?: () => WeaponId,
  /** Adds ‹ and › buttons that step through every weapon in menu order (the debug views, to look at the whole roster fast). */
  steppers = false,
): HTMLElement {
  const groups = weaponPickerGroups(choices);
  const categories = h('select', { 'aria-label': 'Categoria da arma' });
  const weapons = h('select', { 'aria-label': label });
  groups.forEach(({ category }, index) => {
    categories.add(new Option(`${index + 1} · ${WEAPON_CATEGORY_LABEL[category]}`, category));
  });
  const initial = groups.find((group) => group.weapons.some((weapon) => weapon.id === selected));
  if (initial) categories.value = initial.category;

  const currentWeapons = () => groups.find((group) => group.category === categories.value)?.weapons ?? [];
  const showWeapons = () => {
    const placeholder = new Option('Escolha a arma', '');
    placeholder.disabled = true;
    weapons.replaceChildren(placeholder);
    currentWeapons().forEach(({ id, name }, index) => {
      const label = index < WEAPON_MENU_DIGITS ? `${index + 1} · ${name}` : name;
      weapons.add(new Option(label, String(id)));
    });
    weapons.value = '';
  };
  let shown = selected;
  const selectWeapon = (weapon: WeaponDef) => {
    shown = weapon.id;
    weapons.value = String(weapon.id);
    pick(weapon.id);
  };
  /** Moves both selects to the weapon, then picks it. */
  const step = (direction: 1 | -1) => {
    const weapon = choices.find(({ id }) => id === stepWeapon(choices, current ? current() : shown, direction));
    if (!weapon) return;
    categories.value = weapon.category;
    showWeapons();
    selectWeapon(weapon);
  };

  showWeapons();
  if (initial) weapons.value = String(selected);
  /** Shows the gun in hand again, so picking it after a switch made elsewhere still raises a change. */
  const follow = () => {
    if (!current) return;
    const held = groups.find((group) => group.weapons.some((weapon) => weapon.id === current()));
    if (!held) return;
    categories.value = held.category;
    showWeapons();
    weapons.value = String(current());
  };
  categories.addEventListener('change', showWeapons);
  weapons.addEventListener('change', () => {
    const weapon = currentWeapons().find(({ id }) => String(id) === weapons.value);
    if (weapon) selectWeapon(weapon);
  });
  const stepButton = (text: string, label: string, direction: 1 | -1) =>
    h('button', { class: 'btn weapon-step', type: 'button', text, 'aria-label': label, title: label, onclick: () => step(direction) });
  // The two steppers share a line of their own above the selects, so their place never moves with the names' widths.
  const control = h('div', { class: 'weapon-picker' }, [
    ...(steppers ? [h('div', { class: 'weapon-steps' }, [stepButton('‹', 'Arma anterior', -1), stepButton('›', 'Próxima arma', 1)])] : []),
    categories,
    weapons,
  ]);
  // Only on entering the picker: a move between its two selects must keep the category just chosen.
  control.addEventListener('pointerenter', () => { if (!control.contains(document.activeElement)) follow(); });
  control.addEventListener('focusin', (event) => { if (!(event.relatedTarget instanceof Node && control.contains(event.relatedTarget))) follow(); });
  control.addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target === categories) {
      const group = numberedMenuItem(event.code, groups);
      if (!group) return;
      categories.value = group.category;
      showWeapons();
      weapons.focus();
    } else {
      const weapon = numberedMenuItem(event.code, currentWeapons());
      if (!weapon) return;
      selectWeapon(weapon);
    }
    event.preventDefault();
    event.stopPropagation();
  });
  return row(label, control, undefined, hint);
}
