import type { Vec3 } from '../math.ts';
import { BARRIER_RULES, useBarrier, type BarrierDef, type BarrierState, type BarrierUse, type CardId } from './barriers.ts';
import type { BaseAccess, CardItem } from './access.ts';

/**
 * The one table of what USE does at the base. A place answers what a press would do now, or null when nothing applies
 * to this player. The nearest answer wins; the server resolves the press with it, and the client draws its prompt from
 * the same function. Bots ask the same table.
 */

/** A player stands at a place when horizontally this near and within this height of it (units, tuning values). */
export const USE_HEIGHT_UNITS = 40;
export const POWER_PANEL_REACH_UNITS = 90;
export const CARD_REACH_UNITS = 62;

export type InteractionRef =
  | { readonly kind: 'barrier'; readonly index: number }
  | { readonly kind: 'panel'; readonly index: number }
  | { readonly kind: 'card'; readonly card: CardId };

export interface Interaction {
  readonly ref: InteractionRef;
  readonly at: Vec3;
  readonly reach: number;
  /** `people` only: zombies cannot work it. `everyone`: zombies can too (a grille they pry). */
  readonly who: 'people' | 'everyone';
}

/** What a press does: work a door or grille, pry a grille, restore the power, or take a card. */
export type UseAnswer =
  | { readonly kind: 'latch'; readonly index: number; readonly use: BarrierUse }
  | { readonly kind: 'pry'; readonly index: number }
  | { readonly kind: 'restore' }
  | { readonly kind: 'take'; readonly card: CardId };

/** Where a person stands and what they hold. `inside` is worked out per door, from the room the door closes. */
export interface BaseUser extends Vec3 {
  readonly zombie: boolean;
  readonly held: ReadonlySet<CardId>;
}

/** The state a press reads. */
export interface BaseWorld {
  readonly barriers: readonly BarrierState[];
  readonly cards: readonly CardItem[];
  readonly powered: boolean;
  readonly tick: number;
}

/** The map's places: the barriers, the power panels and the card spots, and the room each card door closes. */
export interface BaseTable {
  readonly barriers: readonly BarrierDef[];
  readonly access: BaseAccess;
  /** Per barrier: an interior point of the room it closes, or null when no room is closed. */
  readonly rooms: readonly (Vec3 | null)[];
}

/** A point in the room each card door shuts in: the door's own, else the nearest interior point on the ground. */
export function roomsOf(barriers: readonly BarrierDef[], interiors: readonly Vec3[]): (Vec3 | null)[] {
  return barriers.map((def) => {
    if (def.kind !== 'card') return null;
    if (def.room) return def.room;
    const ground = interiors.filter((at) => at.y === 0);
    let best: Vec3 | null = null;
    for (const at of ground) {
      if (!best || Math.hypot(at.x - def.x, at.z - def.z) < Math.hypot(best.x - def.x, best.z - def.z)) best = at;
    }
    return best;
  });
}

/** Whether a person is on the room's side of the door: the threshold runs along `along`, so the room lies to one side of it. */
export function insideRoom(def: BarrierDef, room: Vec3, at: Vec3): boolean {
  return def.along === 'x' ? Math.sign(at.z - def.z) === Math.sign(room.z - def.z) : Math.sign(at.x - def.x) === Math.sign(room.x - def.x);
}

/** Every place where USE does something for someone, in the order of the map's lists. Automatic doors and fire shutters have none. */
export function interactionsOf(table: BaseTable, world: BaseWorld): Interaction[] {
  const barriers = table.barriers.flatMap((def, index): Interaction[] => {
    const { reach } = BARRIER_RULES[def.kind];
    if (reach === 0) return [];
    return [{ ref: { kind: 'barrier', index }, at: def, reach, who: def.kind === 'grille' ? 'everyone' : 'people' }];
  });
  const panels = table.access.powerPanels.map((at, index): Interaction => ({ ref: { kind: 'panel', index }, at, reach: POWER_PANEL_REACH_UNITS, who: 'people' }));
  const cards = world.cards.flatMap((item): Interaction[] =>
    item.at ? [{ ref: { kind: 'card', card: item.card }, at: item.at, reach: CARD_REACH_UNITS, who: 'people' }] : []);
  return [...barriers, ...panels, ...cards];
}

function barrierAnswer(index: number, table: BaseTable, world: BaseWorld, user: BaseUser): UseAnswer | null {
  const def = table.barriers[index];
  if (def.kind === 'grille' && user.zombie) return { kind: 'pry', index };
  if (user.zombie) return null;
  const room = table.rooms[index];
  const inside = room !== null && insideRoom(def, room, user);
  const who = { x: user.x, y: user.y, z: user.z, cards: user.held, inside };
  return { kind: 'latch', index, use: useBarrier(def, world.barriers[index], who, world.powered, world.tick) };
}

/** What a press at this place would do for this player now, or null when nothing applies. */
export function answerFor(ref: InteractionRef, table: BaseTable, world: BaseWorld, user: BaseUser): UseAnswer | null {
  switch (ref.kind) {
    case 'barrier':
      return barrierAnswer(ref.index, table, world, user);
    case 'panel':
      return user.zombie || world.powered ? null : { kind: 'restore' };
    case 'card': {
      if (user.zombie) return null;
      const item = world.cards.find((c) => c.card === ref.card);
      return item?.at ? { kind: 'take', card: ref.card } : null;
    }
  }
}

export interface UseChoice {
  readonly ref: InteractionRef;
  readonly answer: UseAnswer;
  /** Horizontal distance from the player to the place. */
  readonly distance: number;
}

/**
 * The nearest place whose answer applies to this player. A rival USE action (the reboot terminal, when the player is at
 * it) wins when it is nearer than any place: `rival` is its distance, or Infinity when there is none.
 */
export function useChoice(table: BaseTable, world: BaseWorld, user: BaseUser, rival = Infinity): UseChoice | null {
  const reachable = interactionsOf(table, world)
    .filter((i) => (i.who === 'everyone' || !user.zombie) && Math.abs(user.y - i.at.y) < USE_HEIGHT_UNITS)
    .map((i) => ({ i, distance: Math.hypot(user.x - i.at.x, user.z - i.at.z) }))
    .filter(({ i, distance }) => distance < i.reach)
    .sort((a, b) => a.distance - b.distance);
  for (const { i, distance } of reachable) {
    if (distance >= rival) return null;
    const answer = answerFor(i.ref, table, world, user);
    if (answer) return { ref: i.ref, answer, distance };
  }
  return null;
}
