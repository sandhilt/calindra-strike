import type { Vec3 } from '../math.ts';
import type { CardId } from './barriers.ts';

/** Where a card lies on the map. `h` is its height above the floor, as the preview placed it. */
export interface CardSpot extends Vec3 {
  readonly card: CardId;
  /** Where it is, in words, for the docs and the tests: the wire sends indices. */
  readonly name: string;
  readonly h: number;
}

/** A lift stop that asks for a card to ride down into: the stop's floor height and the card that opens it. */
export interface LiftCardRule {
  readonly floor: number;
  readonly card: CardId;
}

/** The places the card and power rules need. Built with the map; the rules themselves read nothing else. */
export interface BaseAccess {
  readonly cardSpots: readonly CardSpot[];
  readonly liftCards: readonly LiftCardRule[];
  /** Power panels on the ground floor: the ones that end a blackout. */
  readonly powerPanels: readonly Vec3[];
}

/** One card per kind, in the order the wire and the client list them. The wire sends indices: a new kind goes last. */
export const CARD_IDS: readonly CardId[] = ['blue', 'red', 'yellow', 'master', 'sandbox'];

/** A card at this height above its spot may sit on a prop, so it is moved to a free point (preview's rule). */
const LOOSE_CARD_HEIGHT_UNITS = 50;
/** The spiral that finds that point: up to this many steps, radius sqrt(n) * this, angle n * the golden step (tuning values). */
const SPIRAL_STEPS = 400;
const SPIRAL_RADIUS_UNITS = 12;
const SPIRAL_ANGLE_RAD = 2.4;
/** A moved card needs this much clear floor around it, in units. */
const CARD_CLEARANCE_UNITS = 26;

/** A card on the floor or in someone's hand. `at` is the floor it lies on, null while it is carried. */
export interface CardItem {
  readonly card: CardId;
  /** Index into `BaseAccess.cardSpots` of the spot it was last seen at. */
  readonly seen: number;
  readonly at: Vec3 | null;
  readonly holder: number | null;
}

/** Whether a clear floor point is free, for a card that is moved off its spot. The caller owns the collision world. */
export type FreeFloor = (x: number, y: number, z: number, clearance: number) => boolean;

function lyingAt(spot: Vec3 & { readonly h: number }, free: FreeFloor): Vec3 {
  const { x: x0, y, z: z0, h } = spot;
  if (h !== LOOSE_CARD_HEIGHT_UNITS) return { x: x0, y, z: z0 };
  let at: Vec3 = { x: x0, y, z: z0 };
  for (let n = 0; n < SPIRAL_STEPS; n++) {
    const angle = n * SPIRAL_ANGLE_RAD;
    const radius = Math.sqrt(n) * SPIRAL_RADIUS_UNITS;
    at = { x: x0 + Math.cos(angle) * radius, y, z: z0 + Math.sin(angle) * radius };
    if (free(at.x, y, at.z, CARD_CLEARANCE_UNITS)) break;
  }
  return at;
}

/**
 * One card of each kind, each on one of its own spots picked uniformly. A kind with no spot on the map is left out.
 */
export function dealCards(access: BaseAccess, random: () => number, free: FreeFloor): CardItem[] {
  return CARD_IDS.flatMap((card): CardItem[] => {
    const spots = access.cardSpots.flatMap((spot, index) => (spot.card === card ? [index] : []));
    if (spots.length === 0) return [];
    const seen = spots[Math.floor(random() * spots.length)];
    return [{ card, seen, at: lyingAt(access.cardSpots[seen], free), holder: null }];
  });
}

export function takeCard(cards: readonly CardItem[], card: CardId, holder: number): CardItem[] {
  return cards.map((item) => (item.card === card ? { ...item, at: null, holder } : item));
}

/** A player's cards fall where they stand: on death, and when they leave the game. */
export function dropCards(cards: readonly CardItem[], holder: number, at: Vec3): CardItem[] {
  return cards.map((item) => (item.holder === holder ? { ...item, at: { x: at.x, y: at.y, z: at.z }, holder: null } : item));
}

export function heldBy(cards: readonly CardItem[], holder: number): CardId[] {
  return cards.filter((item) => item.holder === holder).map((item) => item.card);
}

/** The card a holder shows for `need`: their own, or the master card that opens every door and lift. Null when neither. */
export function cardShownFor(held: ReadonlySet<CardId>, need: CardId): CardId | null {
  if (held.has(need)) return need;
  return held.has('master') ? 'master' : null;
}

/**
 * The card a ride needs when the cab goes from one stop to another: only down into a stop that asks for one. Null when
 * the ride is free.
 */
export function liftCardFor(liftCards: readonly LiftCardRule[], from: number, to: number): CardId | null {
  if (to >= from) return null;
  return liftCards.find((rule) => rule.floor === to)?.card ?? null;
}
