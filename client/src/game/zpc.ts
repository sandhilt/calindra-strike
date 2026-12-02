import { BUY_MENU_WEAPONS, ZPC_PRICE, type BuyRefusal, type WeaponId } from '@calindra-strike/shared';

/** The chart shows the last minute of quotes, one per second (tuning values). */
export const ZPC_CHART_POINTS = 60;
export const ZPC_CHART_STEP_MS = 1000;
/** The chip and its chart redraw this often, not every frame (tuning value). */
export const ZPC_HUD_REFRESH_MS = 250;

export interface BuyRow {
  readonly weapon: WeaponId;
  /** The number key that buys it, 1 to 5. */
  readonly key: number;
  readonly price: number;
  readonly affordable: boolean;
}

/** What the buy menu shows: the balance (null until the first wallet event), the quote and the lines. */
export interface BuyMenuView {
  readonly balance: number | null;
  readonly quote: number;
  readonly rows: readonly BuyRow[];
  /** The server's reason for the last refused purchase, or empty. */
  readonly notice: string;
}

/** The menu lines for a balance. A line the balance cannot pay stays on the menu, disabled. */
export function buyRows(balance: number, weapons: readonly WeaponId[] = BUY_MENU_WEAPONS): BuyRow[] {
  return weapons.flatMap((weapon, i) => {
    const price = ZPC_PRICE[weapon];
    return price === null ? [] : [{ weapon, key: i + 1, price, affordable: balance >= price }];
  });
}

const DIGIT = /^(?:Digit|Numpad)([1-9])$/;

/** The weapon a number key buys from the menu, or null when the key is not a menu line. */
export function buyMenuKey(code: string, weapons: readonly WeaponId[] = BUY_MENU_WEAPONS): WeaponId | null {
  const digit = DIGIT.exec(code);
  if (!digit) return null;
  return weapons[Number(digit[1]) - 1] ?? null;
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
