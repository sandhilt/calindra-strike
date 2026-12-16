import { GOLD_PRICE_MULT, MAX_ARMOR, ZPC_ARMOR_PRICE, ZPC_BALANCE_CAP, ZPC_QUOTE_BALANCE_SWING, ZPC_QUOTE_BASE, ZPC_QUOTE_MAX, ZPC_QUOTE_MIN, ZPC_QUOTE_SEED, ZPC_QUOTE_STEP_MS, ZPC_QUOTE_SWING, ZPC_ROUND_LOSS_REWARD, ZPC_ROUND_WIN_REWARD, ZPC_TEAMKILL_PENALTY } from './constants.ts';
import { clamp, hashSeed } from './math.ts';
import { WEAPON, WEAPONS, isWeaponId, weaponDef, weaponSlot, type WeaponId } from './weapons.ts';
import type { MatchPhase } from './protocol.ts';
import type { PlayerState } from './sim.ts';

export function isBuyableWeapon(v: unknown): v is WeaponId {
  return isWeaponId(v) && weaponDef(v).price !== null;
}

/** `shieldOn` is the match's SHIELD_ENABLED: with it off the shield has no price, like any weapon not for sale. */
export function priceOf(weapon: WeaponId, gold: boolean, shieldOn = true): number | null {
  const def = weaponDef(weapon);
  if (!shieldOn && def.shield !== undefined) return null;
  if (gold && (weaponSlot(def) !== 1 || def.shield !== undefined || def.holderGun)) return null;
  const price = def.price;
  return price === null ? null : price * (gold ? GOLD_PRICE_MULT : 1);
}

/** What the buy menu sells besides weapons. Each id travels on the wire (`buy` request and answer), so ids are append-only. */
export type BuyItem = 'armor';

interface BuyItemDef {
  readonly price: number; // ZPC, fixed like the weapon prices
  /** Whether buying would change nothing. */
  readonly full: (have: Pick<PlayerState, 'armor'>) => boolean;
  readonly give: (to: Pick<PlayerState, 'armor'>) => void;
}

/** Table-driven catalogue of the non-weapon offers: a new item is a row here and a refusal for `full`. */
export const BUY_ITEMS: Readonly<Record<BuyItem, BuyItemDef>> = {
  armor: {
    price: ZPC_ARMOR_PRICE,
    full: (have) => have.armor >= MAX_ARMOR,
    give: (to) => { to.armor = MAX_ARMOR; },
  },
};

export function isBuyItem(v: unknown): v is BuyItem {
  return typeof v === 'string' && Object.hasOwn(BUY_ITEMS, v);
}

/** The weapons the buy menu sells, in shortcut order. */
export const BUY_MENU_WEAPONS: readonly WeaponId[] = WEAPONS.filter((def) => def.price !== null).map((def) => def.id);

/**
 * The primary a player spawns with in an economy match. The loadout is locked there, so every buyer starts from
 * this rifle (the settings default, and a weapon the buy menu sells) and buys the rest.
 */
export const ECONOMY_SPAWN_PRIMARY: WeaponId = WEAPON.RIFLE;

/**
 * The gun a server bot buys with its spendable balance: any weapon the buy menu sells (standard finish) that the
 * balance covers, other than the primary it holds. `roll` is a uniform draw in [0, 1) from the caller's random source,
 * so the same roll always gives the same gun. Null when nothing is affordable.
 */
export function botPurchase(balance: number, held: WeaponId, shieldOn: boolean, roll: number): WeaponId | null {
  const affordable = BUY_MENU_WEAPONS.filter((weapon) => {
    const price = priceOf(weapon, false, shieldOn);
    return weapon !== held && price !== null && price <= balance;
  });
  if (affordable.length === 0) return null;
  return affordable[Math.floor(roll * affordable.length)];
}

/** One rule for every change to a wallet: a gain or a loss, kept between zero and the cap. */
export function zpcBalanceAfter(balance: number, delta: number, cap: number = ZPC_BALANCE_CAP): number {
  return clamp(balance + delta, 0, cap);
}

/** What a kill is worth to its killer. A teamkill takes money instead of paying. */
export function killReward(weapon: WeaponId, teamkill: boolean): number {
  return teamkill ? -ZPC_TEAMKILL_PENALTY : weaponDef(weapon).killReward;
}

/** What a player gets when their team wins a scored round, or loses one. */
export function roundReward(won: boolean): number {
  return won ? ZPC_ROUND_WIN_REWARD : ZPC_ROUND_LOSS_REWARD;
}

export interface BuyState {
  serverOn: boolean; // ZPC_ENABLED
  modeOn: boolean; // the mode uses the economy
  phase: MatchPhase;
  alive: boolean;
  landed: boolean; // out of the skydive
  balance: number;
  msSinceSpawn: number;
  buyWindowMs: number;
  shieldOn: boolean; // SHIELD_ENABLED: off leaves the shield out of the menu
}

export type BuyRefusal = 'server-off' | 'mode' | 'phase' | 'dead' | 'airborne' | 'late' | 'not-for-sale' | 'armor-full' | 'broke';

export type BuyResult = { ok: true; price: number } | { ok: false; why: BuyRefusal };

const refuse = (why: BuyRefusal): BuyResult => ({ ok: false, why });

/** The checks every purchase shares, in order: the first one that fails is the reason. */
function contextRefusal(s: BuyState): BuyRefusal | null {
  if (!s.serverOn) return 'server-off';
  if (!s.modeOn) return 'mode';
  if (s.phase !== 'live') return 'phase';
  if (!s.alive) return 'dead';
  if (!s.landed) return 'airborne';
  if (s.msSinceSpawn >= s.buyWindowMs) return 'late';
  return null;
}

/** Checked in this order: the first refusal is the reason both the server and the client show. */
export function canBuy(s: BuyState, weapon: WeaponId, gold = false): BuyResult {
  const why = contextRefusal(s);
  if (why !== null) return refuse(why);
  const price = priceOf(weapon, gold, s.shieldOn);
  if (price === null) return refuse('not-for-sale');
  if (s.balance < price) return refuse('broke');
  return { ok: true, price };
}

/** The same order as `canBuy`, with "already full" where a weapon says "not for sale": buying armour at full armour is refused, not charged. */
export function canBuyItem(s: BuyState, have: Pick<PlayerState, 'armor'>, item: BuyItem): BuyResult {
  const why = contextRefusal(s);
  if (why !== null) return refuse(why);
  const def = BUY_ITEMS[item];
  if (def.full(have)) return refuse('armor-full');
  if (s.balance < def.price) return refuse('broke');
  return { ok: true, price: def.price };
}

const knotRoll = (knot: number): number => hashSeed(knot, ZPC_QUOTE_SEED) / 4294967296;

/**
 * The quote at a server time: a whole number of six digits, smooth value noise between seeded knots, so every
 * client and the server agree without a message.
 */
export function zpcQuoteAt(serverMs: number): number {
  const at = serverMs / ZPC_QUOTE_STEP_MS;
  const knot = Math.floor(at);
  const t = at - knot;
  const eased = t * t * (3 - 2 * t);
  const from = knotRoll(knot);
  const noise = from + (knotRoll(knot + 1) - from) * eased;
  const value = ZPC_QUOTE_BASE * (1 + ZPC_QUOTE_SWING * (2 * noise - 1));
  return Math.round(clamp(value, ZPC_QUOTE_MIN, ZPC_QUOTE_MAX));
}

const QUOTE_MAX_DEVIATION = Math.max(ZPC_QUOTE_BASE - ZPC_QUOTE_MIN, ZPC_QUOTE_MAX - ZPC_QUOTE_BASE);

/**
 * The multiplier on the stored wallet. It is the factor of the quote at the start of the balance window that holds
 * `serverMs`, so it stays still for the whole window and jumps once at its edge. `stepMs` is the window length
 * (`MatchInfo.economy.balanceStepMs`, `ZPC_BALANCE_STEP_DEFAULT_MS` by default); it is required so no caller forgets it.
 * The quote itself (`zpcQuoteAt`) keeps moving continuously.
 */
export function quoteFactor(serverMs: number, stepMs: number): number {
  const windowStart = Math.floor(serverMs / stepMs) * stepMs;
  return 1 + ZPC_QUOTE_BALANCE_SWING * ((zpcQuoteAt(windowStart) - ZPC_QUOTE_BASE) / QUOTE_MAX_DEVIATION);
}

/** The spendable balance: the stored wallet times the factor. No cap here, the wallet's own cap (`ZPC_CAP`) already holds it. */
export function effectiveBalance(stored: number, factor: number): number {
  return Math.max(0, Math.round(stored * factor));
}

export function storedAfterSpend(stored: number, factor: number, price: number): number {
  // A purchase never raises the stored wallet: rounding at a factor below one could add a unit otherwise.
  return Math.min(stored, Math.max(0, Math.round((effectiveBalance(stored, factor) - price) / factor)));
}

/** The last `points` quotes up to `serverMs`, oldest first, `stepMs` apart, for the mini chart. */
export function zpcSeries(serverMs: number, points: number, stepMs: number): number[] {
  return Array.from({ length: points }, (_, i) => zpcQuoteAt(serverMs - (points - 1 - i) * stepMs));
}
