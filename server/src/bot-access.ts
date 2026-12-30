import type { CardId, MapDef, Vec3 } from '@calindra-strike/shared';
import type { NavGrid } from './nav.ts';

/**
 * Which card a place of the Base Militar asks for, and how a survivor bot gets there: straight, with the card in hand, or
 * by way of a card that lies on the floor. The places are read off the nav grid once per map, with every card door and
 * every lift stop shut that the card in question does not open.
 */

export interface LyingCard {
  readonly card: CardId;
  readonly at: Vec3;
}

export interface CardAccess {
  /** The cards that open the way to a place, any one of them. Empty when no card is needed. */
  openers(at: Vec3): readonly CardId[];
  held(id: number): readonly CardId[];
  readonly lying: readonly LyingCard[];
}

/** How far a bot walks to a place, and the first card it picks up on the way (null when it goes straight). */
export interface Trip {
  readonly cost: number;
  readonly fetch: LyingCard | null;
}

/** A storey costs a wait for the cab and the ride (units walked in the same time per unit of height, tuning value). */
const STOREY_COST = 3;

export const planDistance = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z) + STOREY_COST * Math.abs(a.y - b.y);

/** The cheapest trip of a bot to a place, or null when the card it needs is in somebody else's hands. */
export function tripTo(bot: { readonly id: number; readonly state: Vec3 }, at: Vec3, access: CardAccess, taken: ReadonlySet<CardId>): Trip | null {
  const openers = access.openers(at);
  const held = access.held(bot.id);
  if (openers.length === 0 || openers.some((card) => held.includes(card))) return { cost: planDistance(bot.state, at), fetch: null };
  let best: Trip | null = null;
  for (const item of access.lying) {
    if (!openers.includes(item.card) || taken.has(item.card)) continue;
    const toCard = tripTo(bot, item.at, access, new Set([...taken, item.card]));
    if (!toCard) continue;
    const cost = toCard.cost + planDistance(item.at, at);
    if (!best || cost < best.cost) best = { cost, fetch: toCard.fetch ?? item };
  }
  return best;
}

const SINGLE_CARDS: readonly CardId[] = ['blue', 'red', 'yellow', 'master', 'sandbox'];

/** The openers of any place of the map, from a flood of the grid for each card, starting at the escape's pad. */
export function readOpeners(map: MapDef, nav: NavGrid): (at: Vec3) => readonly CardId[] {
  const access = map.access;
  const start = map.escape && nav.nearestOnFloor(map.escape.x, map.escape.y + 4, map.escape.z);
  if (!access || !start) return () => [];
  const floodWith = (card: CardId | null): ReadonlySet<number> => {
    const opens = (need: CardId): boolean => card === need || card === 'master';
    return new Set(nav.reachableFrom(start, {
      doors: (map.barriers ?? []).map((def) => (def.card && !opens(def.card) ? Infinity : 0)),
      lockedFloors: access.liftCards.filter((rule) => !opens(rule.card)).map((rule) => rule.floor),
    }).map((n) => n.id));
  };
  const free = floodWith(null);
  const withCard = SINGLE_CARDS.map((card) => ({ card, nodes: floodWith(card) }));
  return (at) => {
    const node = nav.nearestOnFloor(at.x, at.y + 4, at.z);
    if (!node || free.has(node.id)) return [];
    return withCard.filter(({ nodes }) => nodes.has(node.id)).map(({ card }) => card);
  };
}
