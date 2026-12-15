import { BUY_ITEMS, BUY_MENU_WEAPONS, GOLD_DAMAGE_MULT, effectiveBalance, priceOf, quoteFactor, weaponDef, type BuyRefusal, type WeaponCategory, type WeaponDef, type WeaponId } from '@calindra-strike/shared';
import { numberedMenuItem, weaponPage, weaponCategories, weaponsInCategory, WEAPON_MENU_DIGITS, type WeaponMenuChoice } from './weapon-menu.ts';

const BUY_SHORTCUTS = 10;
const BUY_VARIANTS = [false, true];
export const BUY_WEAPONS = BUY_MENU_WEAPONS.map(weaponDef);

/** The offers a match shows: with SHIELD_ENABLED off (`MatchInfo.shield === false`) the shield is not in the menu. */
export function offeredWeapons(shieldOn: boolean): readonly WeaponDef[] {
  return shieldOn ? BUY_WEAPONS : BUY_WEAPONS.filter(({ id }) => priceOf(id, false, false) !== null);
}

type BuyMenuPage<T> =
  | { readonly kind: 'flat'; readonly weapons: readonly T[] }
  | { readonly kind: 'categories'; readonly categories: readonly WeaponCategory[] }
  | { readonly kind: 'weapons'; readonly category: WeaponCategory; readonly weapons: readonly T[] };

export function buyMenuPage<T extends WeaponMenuChoice>(choices: readonly T[], category: WeaponCategory | null): BuyMenuPage<T> {
  if (choices.length * BUY_VARIANTS.length <= BUY_SHORTCUTS) return { kind: 'flat', weapons: choices };
  if (category === null) return { kind: 'categories', categories: weaponCategories(choices) };
  return { kind: 'weapons', category, weapons: weaponsInCategory(choices, category) };
}

export function buyShortcutPage(row: number): number {
  return Math.floor(row / WEAPON_MENU_DIGITS);
}

export function groupedBuyKey<Id extends number>(code: string, weapons: readonly { readonly id: Id }[], cursor: BuyCursor) {
  const weapon = numberedMenuItem(code, weaponPage(weapons, buyShortcutPage(cursor.row)));
  return weapon ? { weapon: weapon.id, gold: cursor.gold } : null;
}

/** The chart shows the last minute of quotes, one per second (tuning values). */
export const ZPC_CHART_POINTS = 60;
export const ZPC_CHART_STEP_MS = 1000;
/** The chip and its chart redraw this often, not every frame (tuning value). */
export const ZPC_HUD_REFRESH_MS = 250;

/** The spendable balance at a server time: the stored wallet times the factor held for its balance window (`stepMs`). */
export function spendableZpc(wallet: number | null, nowMs: number, stepMs: number): number | null {
  return wallet === null ? null : effectiveBalance(wallet, quoteFactor(nowMs, stepMs));
}

/** The buy hint under the ZPC chip: the menu key, the countdown and the rebuy key (`rebuy`). */
export function buyHint(nowMs: number, untilMs: number | null, buyKeyLabel: string, rebuyKeyLabel: string): string | null {
  if (untilMs === null || nowMs >= untilMs) return null;
  return `${buyKeyLabel} · comprar armas e colete (${Math.ceil((untilMs - nowMs) / 1000)} s) · ${rebuyKeyLabel} recompra`;
}

export interface BuyChoice {
  readonly weapon: WeaponId;
  readonly gold: boolean;
}

interface BuyOffer {
  readonly key: number;
  readonly price: number;
  readonly missing: number;
  readonly equipped: boolean;
  readonly gold: boolean;
}

export interface BuyRow {
  readonly weapon: WeaponId;
  readonly name: string;
  readonly damage: number;
  readonly pellets: number;
  readonly mag: number;
  readonly offers: readonly BuyOffer[];
}

export const GOLD_DAMAGE_PERCENT = Math.round((GOLD_DAMAGE_MULT - 1) * 100);

/** The keyboard position in the buy menu: a row, and whether its golden offer is the one under it. */
export interface BuyCursor {
  readonly row: number;
  readonly gold: boolean;
}

/** The key that buys armour from any page of the buy menu, so the vest is always one press away. C is free while the menu is open: crouch cannot act then. */
export const BUY_ARMOR_CODE = 'KeyC';

/** The line shown under the buy menu once the vest is bought, in the notice's place. */
export const ARMOR_BOUGHT_NOTICE = 'colete comprado';

/** The vest as the menu shows it: the price, what is missing from the balance, and whether armour is already full. */
export interface ArmorOffer {
  readonly price: number;
  readonly missing: number;
  readonly full: boolean;
}

export function armorOffer(balance: number, armor: number): ArmorOffer {
  const { price, full } = BUY_ITEMS.armor;
  return { price, missing: Math.max(0, price - balance), full: full({ armor }) };
}

/** The item checks the server runs after the context ones (full armour, then broke): the first is the reason shown, null means send the buy. */
export function armorRefusal(balance: number, armor: number): BuyRefusal | null {
  const offer = armorOffer(balance, armor);
  if (offer.full) return 'armor-full';
  return offer.missing > 0 ? 'broke' : null;
}

/** What the buy menu shows: the balance (null until the first wallet event), the quote, the lines and the keyboard position. */
export interface BuyMenuView {
  readonly balance: number | null;
  readonly quote: number;
  readonly rows: readonly BuyRow[];
  readonly page: BuyMenuPage<WeaponDef>;
  /** The server's reason for the last refused purchase, or empty. */
  readonly notice: string;
  readonly cursor: BuyCursor;
  readonly armor: ArmorOffer;
}

/** Each column keeps the same shortcut order as the weapon list. */
export function buyRows(balance: number, equipped: BuyChoice | null = null, weapons = BUY_MENU_WEAPONS, grouped = false): BuyRow[] {
  return weapons.map((weapon, index) => {
    const { name, damage, pellets, mag } = weaponDef(weapon);
    const offers = BUY_VARIANTS.flatMap((gold) => {
      const price = priceOf(weapon, gold);
      if (price === null) return [];
      const slot = index + 1 + (gold ? weapons.length : 0);
      const key = grouped ? index % WEAPON_MENU_DIGITS + 1 : slot % BUY_SHORTCUTS;
      return [{
        gold, key, price, missing: Math.max(0, price - balance),
        equipped: equipped?.weapon === weapon && equipped.gold === gold,
      }];
    });
    return { weapon, name, damage, pellets, mag, offers };
  });
}

const DIGIT = /^(?:Digit|Numpad)([0-9])$/;

export function buyMenuKey(code: string, weapons = BUY_MENU_WEAPONS): BuyChoice | null {
  const digit = DIGIT.exec(code);
  if (!digit) return null;
  const index = (Number(digit[1]) + BUY_SHORTCUTS - 1) % BUY_SHORTCUTS;
  const count = weapons.length;
  if (index >= count * BUY_VARIANTS.length) return null;
  const weapon = weapons[index % count];
  return { weapon, gold: index >= count };
}

/** The key that flips the cursor between the standard and the golden offer. G is free while the menu is open: spray cannot fire then. */
export const BUY_FLIP_CODE = 'KeyG';

export type BuyNav =
  | { readonly kind: 'cursor'; readonly cursor: BuyCursor }
  | { readonly kind: 'buy'; readonly choice: BuyChoice };

/** The offer under the cursor. Golden falls back to standard for a weapon with no golden price. */
export function buyChoiceAt(cursor: BuyCursor, weapons: readonly WeaponId[] = BUY_MENU_WEAPONS): BuyChoice | null {
  const weapon = weapons[cursor.row];
  if (weapon === undefined) return null;
  return { weapon, gold: cursor.gold && priceOf(weapon, true) !== null };
}

/** What the rebuy key knows: the player, the server clock, the buy window's end, the price and the spendable balance. */
export interface RebuyState {
  readonly alive: boolean;
  readonly nowMs: number;
  readonly buyUntilMs: number | null;
  readonly price: number | null;
  readonly balance: number;
}

/** The rebuy checks in the server's order (dead, late, not-for-sale, broke): the first one is the reason shown, null means send the buy. */
export function rebuyRefusal(state: RebuyState): BuyRefusal | null {
  if (!state.alive) return 'dead';
  if (state.buyUntilMs === null || state.nowMs >= state.buyUntilMs) return 'late';
  if (state.price === null) return 'not-for-sale';
  return state.balance < state.price ? 'broke' : null;
}

export function buyCursorRow(code: string, row: number, count: number): number | null {
  if (code === 'ArrowUp') return Math.max(0, row - 1);
  if (code === 'ArrowDown') return Math.min(Math.max(0, count - 1), row + 1);
  return null;
}

/** Up and Down move the row, G flips standard and golden, and Enter buys the offer under the cursor. */
export function buyNavKey(code: string, cursor: BuyCursor, weapons: readonly WeaponId[] = BUY_MENU_WEAPONS): BuyNav | null {
  const row = buyCursorRow(code, cursor.row, weapons.length);
  if (row !== null) return { kind: 'cursor', cursor: { ...cursor, row } };
  switch (code) {
    case BUY_FLIP_CODE:
      return { kind: 'cursor', cursor: { ...cursor, gold: !cursor.gold } };
    case 'Enter':
    case 'NumpadEnter': {
      const choice = buyChoiceAt(cursor, weapons);
      return choice === null ? null : { kind: 'buy', choice };
    }
    default:
      return null;
  }
}

/** "ZPC 523456": the balance and the quote are whole numbers. */
export function formatZpc(value: number): string {
  return `ZPC ${Math.round(value)}`;
}

const REFUSAL_TEXT: Readonly<Record<BuyRefusal, string>> = {
  'server-off': 'compras desligadas neste servidor',
  mode: 'compras só nas partidas de objetivo',
  phase: 'compras só durante a partida',
  dead: 'você precisa estar vivo para comprar',
  airborne: 'espere pousar para comprar',
  late: 'o tempo de compra depois do spawn acabou',
  'not-for-sale': 'essa arma não está à venda',
  'armor-full': 'colete cheio',
  broke: 'ZPC insuficiente',
};

export function refusalText(why: BuyRefusal): string {
  return REFUSAL_TEXT[why];
}

export type Point = readonly [number, number];

/** The chart line for a series of quotes: oldest on the left, the highest value at the top, a flat series in the middle. */
export function sparkPoints(series: readonly number[], width: number, height: number): Point[] {
  if (series.length === 0) return [];
  const low = Math.min(...series);
  const span = Math.max(...series) - low;
  const step = series.length > 1 ? width / (series.length - 1) : 0;
  return series.map((value, i): Point => [i * step, span === 0 ? height / 2 : height - ((value - low) / span) * height]);
}

export type Trend = 'up' | 'down' | 'flat';

/** Whether the quote ended the series above, below or where it started. */
export function quoteTrend(series: readonly number[]): Trend {
  if (series.length < 2) return 'flat';
  const first = series[0];
  const last = series[series.length - 1];
  if (last > first) return 'up';
  if (last < first) return 'down';
  return 'flat';
}
