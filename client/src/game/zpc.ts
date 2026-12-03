import { BUY_MENU_WEAPONS, GOLD_DAMAGE_MULT, effectiveBalance, priceOf, quoteFactor, weaponDef, type BuyRefusal, type WeaponId } from '@calindra-strike/shared';

/** The chart shows the last minute of quotes, one per second (tuning values). */
export const ZPC_CHART_POINTS = 60;
export const ZPC_CHART_STEP_MS = 1000;
/** The chip and its chart redraw this often, not every frame (tuning value). */
export const ZPC_HUD_REFRESH_MS = 250;

/** The spendable balance at a server time: the stored wallet times the factor held for its balance window (`stepMs`). */
export function spendableZpc(wallet: number | null, nowMs: number, stepMs: number): number | null {
  return wallet === null ? null : effectiveBalance(wallet, quoteFactor(nowMs, stepMs));
}

export function buyHint(nowMs: number, untilMs: number | null, buyKeyLabel: string): string | null {
  if (untilMs === null || nowMs >= untilMs) return null;
  return `${buyKeyLabel} · comprar armas (${Math.ceil((untilMs - nowMs) / 1000)} s)`;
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

/** What the buy menu shows: the balance (null until the first wallet event), the quote and the lines. */
export interface BuyMenuView {
  readonly balance: number | null;
  readonly quote: number;
  readonly rows: readonly BuyRow[];
  /** The server's reason for the last refused purchase, or empty. */
  readonly notice: string;
}

/** Each column keeps the same shortcut order as the weapon list. */
export function buyRows(balance: number, equipped: BuyChoice | null = null): BuyRow[] {
  return BUY_MENU_WEAPONS.map((weapon, index) => {
    const { name, damage, pellets, mag } = weaponDef(weapon);
    const offers = [false, true].flatMap((gold) => {
      const price = priceOf(weapon, gold);
      if (price === null) return [];
      const slot = index + 1 + (gold ? BUY_MENU_WEAPONS.length : 0);
      return [{
        gold, key: slot % 10, price, missing: Math.max(0, price - balance),
        equipped: equipped?.weapon === weapon && equipped.gold === gold,
      }];
    });
    return { weapon, name, damage, pellets, mag, offers };
  });
}

const DIGIT = /^(?:Digit|Numpad)([0-9])$/;

export function buyMenuKey(code: string): BuyChoice | null {
  const digit = DIGIT.exec(code);
  if (!digit) return null;
  const index = (Number(digit[1]) + 9) % 10;
  const count = BUY_MENU_WEAPONS.length;
  const weapon = BUY_MENU_WEAPONS[index % count];
  return { weapon, gold: index >= count };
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
