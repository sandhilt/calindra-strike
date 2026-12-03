import { PRIMARY_CHOICES, WEAPON, WEAPONS, weaponDef, type WeaponCategory, type WeaponDef, type WeaponId } from '@calindra-strike/shared';

const ORIGINAL_LOADOUT: readonly WeaponId[] = [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN];
const DIGIT = /^(?:Digit|Numpad)([1-9])$/;
export const WEAPON_MENU_DIGITS = 9;

export const WEAPON_CATEGORY_LABEL: Readonly<Record<WeaponCategory, string>> = {
  pistol: 'Pistolas', smg: 'Submetralhadoras', shotgun: 'Escopetas', rifle: 'Fuzis',
  sniper: 'Precisão', lmg: 'Metralhadoras', melee: 'Corpo a corpo', special: 'Especiais',
};

export interface WeaponMenuChoice {
  readonly id: number;
  readonly category: WeaponCategory;
}

export const PRIMARY_MENU_CHOICES = PRIMARY_CHOICES.map(weaponDef);

export function weaponCategories(choices: readonly WeaponMenuChoice[]): WeaponCategory[] {
  return (Object.keys(WEAPON_CATEGORY_LABEL) as WeaponCategory[]).filter(
    (category) => choices.some((choice) => choice.category === category),
  );
}

export function weaponsInCategory<T extends WeaponMenuChoice>(choices: readonly T[], category: WeaponCategory): T[] {
  return choices.filter((choice) => choice.category === category);
}

export function weaponMenuLevels(choices: readonly WeaponMenuChoice[]): 1 | 2 {
  // Keep the original three choices in their familiar order while they are the entire loadout.
  const originalLoadout = choices.length === ORIGINAL_LOADOUT.length && choices.every(({ id }, i) => id === ORIGINAL_LOADOUT[i]);
  return choices.length > WEAPON_MENU_DIGITS || (!originalLoadout && weaponCategories(choices).length > 1) ? 2 : 1;
}

export function numberedMenuItem<T>(code: string, choices: readonly T[]): T | null {
  const digit = DIGIT.exec(code);
  return digit ? choices[Number(digit[1]) - 1] ?? null : null;
}

export function categoryMenuKey(code: string, choices: readonly WeaponMenuChoice[]): WeaponCategory | null {
  return numberedMenuItem(code, weaponCategories(choices));
}

export function weaponMenuKey(code: string, choices: readonly WeaponId[] = PRIMARY_CHOICES): WeaponId | null {
  return numberedMenuItem(code, choices);
}

export function weaponPage<T>(choices: readonly T[], page: number): readonly T[] {
  const start = page * WEAPON_MENU_DIGITS;
  return choices.slice(start, start + WEAPON_MENU_DIGITS);
}

export function categoryWeaponKey<T extends WeaponMenuChoice>(
  code: string, choices: readonly T[], category: WeaponCategory, page = 0,
): T | null {
  return numberedMenuItem(code, weaponPage(weaponsInCategory(choices, category), page));
}

export function weaponPickerGroups(choices: readonly WeaponDef[] = WEAPONS) {
  return weaponCategories(choices).map((category) => ({
    category,
    weapons: weaponsInCategory(choices, category),
  }));
}

/** The weapon after (or before) `from` in the picker's order, categories first, wrapping at the ends. A weapon the list does not hold starts at its first (or last). */
export function stepWeapon(choices: readonly WeaponDef[], from: WeaponId, step: 1 | -1): WeaponId {
  const order = weaponPickerGroups(choices).flatMap(({ weapons }) => weapons.map(({ id }) => id));
  const at = order.indexOf(from);
  if (at < 0) return step === 1 ? order[0] : order[order.length - 1];
  return order[(at + step + order.length) % order.length];
}

export const CONFIRM_CODES: ReadonlySet<string> = new Set(['Enter', 'NumpadEnter', 'Space']);

/** The keys that leave a weapon category for the category list, in the loadout and the buy menu alike. */
export const BACK_CODES: ReadonlySet<string> = new Set(['Escape', 'Backspace']);

export function isBackKey(code: string): boolean {
  return BACK_CODES.has(code);
}

export function isReadyKey(code: string): boolean {
  return CONFIRM_CODES.has(code);
}

/** Whether a focused menu button keeps this key for its own click, so Enter on "Voltar" is not the cursor's purchase. */
export function buttonKeepsKey(onMenuButton: boolean, code: string): boolean {
  return onMenuButton && CONFIRM_CODES.has(code);
}
