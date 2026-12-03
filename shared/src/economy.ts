import { GOLD_PRICE_MULT, ZPC_BALANCE_CAP, ZPC_QUOTE_BALANCE_SWING, ZPC_QUOTE_BASE, ZPC_QUOTE_MAX, ZPC_QUOTE_MIN, ZPC_QUOTE_SEED, ZPC_QUOTE_STEP_MS, ZPC_QUOTE_SWING, ZPC_ROUND_LOSS_REWARD, ZPC_ROUND_WIN_REWARD, ZPC_TEAMKILL_PENALTY } from './constants.ts';
import { clamp, hashSeed } from './math.ts';
import { WEAPON, isWeaponId, type WeaponId } from './weapons.ts';
import type { MatchPhase } from './protocol.ts';

/** Kill money by the weapon that made the kill (CS 1.6 values, in ZPC). */
export const ZPC_KILL_REWARD: Readonly<Record<WeaponId, number>> = {
  [WEAPON.HAMMER]: 1500,
  [WEAPON.PISTOL]: 300,
  [WEAPON.RIFLE]: 300,
  [WEAPON.SMG]: 600,
  [WEAPON.SHOTGUN]: 900,
  [WEAPON.SNIPER]: 100,
  [WEAPON.LMG]: 300,
  [WEAPON.MGL]: 300,
};

/** Buy prices in ZPC. `null` marks a weapon that cannot be bought: the free defaults (pistol, hammer) and the Azeitadora. */
export const ZPC_PRICE: Readonly<Record<WeaponId, number | null>> = {
  [WEAPON.HAMMER]: null,
  [WEAPON.PISTOL]: null,
  [WEAPON.RIFLE]: 2700,
  [WEAPON.SMG]: 1500,
  [WEAPON.SHOTGUN]: 1700,
  [WEAPON.SNIPER]: 4750,
  [WEAPON.LMG]: 5750,
  [WEAPON.MGL]: null,
};

export function isBuyableWeapon(v: unknown): v is WeaponId {
  return isWeaponId(v) && ZPC_PRICE[v] !== null;
}

export function priceOf(weapon: WeaponId, gold: boolean): number | null {
  const price = ZPC_PRICE[weapon];
  return price === null ? null : price * (gold ? GOLD_PRICE_MULT : 1);
}

/** The weapons the buy menu sells, in shortcut order. */
export const BUY_MENU_WEAPONS: readonly WeaponId[] = [WEAPON.RIFLE, WEAPON.SMG, WEAPON.SHOTGUN, WEAPON.SNIPER, WEAPON.LMG];

/**
 * The primary a player spawns with in an economy match. The loadout is locked there, so every buyer starts from
 * this rifle (the settings default, and a weapon the buy menu sells) and buys the rest.
 */
export const ECONOMY_SPAWN_PRIMARY: WeaponId = WEAPON.RIFLE;

/** One rule for every change to a wallet: a gain or a loss, kept between zero and the cap. */
export function zpcBalanceAfter(balance: number, delta: number, cap: number = ZPC_BALANCE_CAP): number {
  return clamp(balance + delta, 0, cap);
}

/** What a kill is worth to its killer. A teamkill takes money instead of paying. */
export function killReward(weapon: WeaponId, teamkill: boolean): number {
  return teamkill ? -ZPC_TEAMKILL_PENALTY : ZPC_KILL_REWARD[weapon];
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
}

export type BuyRefusal = 'server-off' | 'mode' | 'phase' | 'dead' | 'airborne' | 'late' | 'not-for-sale' | 'broke';

export type BuyResult = { ok: true; price: number } | { ok: false; why: BuyRefusal };

const refuse = (why: BuyRefusal): BuyResult => ({ ok: false, why });

/** Checked in this order: the first refusal is the reason both the server and the client show. */
export function canBuy(s: BuyState, weapon: WeaponId, gold = false): BuyResult {
  if (!s.serverOn) return refuse('server-off');
  if (!s.modeOn) return refuse('mode');
  if (s.phase !== 'live') return refuse('phase');
  if (!s.alive) return refuse('dead');
  if (!s.landed) return refuse('airborne');
  if (s.msSinceSpawn >= s.buyWindowMs) return refuse('late');
  const price = priceOf(weapon, gold);
  if (price === null) return refuse('not-for-sale');
  if (s.balance < price) return refuse('broke');
  return { ok: true, price };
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
