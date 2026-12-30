import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

export const BOON_KINDS = ['ammo', 'serum', 'spring', 'crystal', 'dog'] as const;
export type BoonKind = typeof BOON_KINDS[number];
export const BOON_REACH_UNITS = 84;
export const BOON_FIRST_TICKS = 60 * TICK_RATE;
export const BOON_LIFE_TICKS = 150 * TICK_RATE;
export const BOON_SPAWN_DISTANCE_UNITS = 350;
export const BOON_KEEP_DISTANCE_UNITS = 300;

export interface BoonFind {
  readonly kind: BoonKind;
  readonly nook: number;
  readonly age: number;
}

export interface Boons {
  readonly find: BoonFind | null;
  readonly next: number;
  readonly last: BoonKind | null;
}

export const RESTING_BOONS: Boons = { find: null, next: BOON_FIRST_TICKS, last: null };

const within = (a: Vec3, b: Vec3, radius: number): boolean =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 <= radius ** 2;

export function stepBoons(
  state: Boons, nooks: readonly Vec3[], survivors: readonly Vec3[], people: readonly Vec3[], random: () => number,
): Boons {
  const { find } = state;
  if (find) {
    const age = find.age + 1;
    if (age >= BOON_LIFE_TICKS && !people.some((person) => within(person, nooks[find.nook], BOON_KEEP_DISTANCE_UNITS))) {
      return { ...state, find: null, next: Math.ceil((40 + random() * 40) * TICK_RATE) };
    }
    return { ...state, find: { ...find, age } };
  }
  if (survivors.length === 0) return state;
  if (state.next > 1) return { ...state, next: state.next - 1 };
  const safe = nooks.map((_, index) => index).filter((index) =>
    survivors.every((person) => !within(person, nooks[index], BOON_SPAWN_DISTANCE_UNITS)));
  if (safe.length === 0) return state;
  const kinds = BOON_KINDS.filter((kind) => kind !== state.last);
  const kind = kinds[Math.floor(random() * kinds.length)];
  return { find: { kind, nook: safe[Math.floor(random() * safe.length)], age: 0 }, next: 0, last: kind };
}

export function takeBoon(state: Boons, random: () => number): Boons {
  if (!state.find) return state;
  return { ...state, find: null, next: Math.ceil((60 + random() * 50) * TICK_RATE) };
}
