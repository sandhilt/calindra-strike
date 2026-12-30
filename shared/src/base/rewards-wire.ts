import type { BaseRewards } from '../maps/base/rewards.ts';
import type { WeaponId } from '../weapons.ts';
import { BOON_KINDS, type BoonKind } from './boons.ts';
import type { Buffs } from './buffs.ts';
import type { DogView } from './companion.ts';
import type { CacheKind } from './gear.ts';
import {
  REACTOR_ITEMS, type ItemHolding, type ReactorItem, type ReactorPress, type ReactorStation,
} from './reactor.ts';
import type { RewardWorld } from './rewards-interactions.ts';
import { SANDBOX_HITS, SANDBOX_MISSES, SANDBOX_TUBES, type SandboxResult, type SandboxState } from './sandbox.ts';
import { specimenIndex } from './specimens.ts';

export type RewardEvent =
  | { readonly kind: 'armed'; readonly target: number; readonly locker: number; readonly weapon: WeaponId }
  | { readonly kind: 'cache'; readonly target: number; readonly cache: number; readonly reward: CacheKind }
  | { readonly kind: 'boon'; readonly phase: 'found'; readonly target: number; readonly reward: BoonKind }
  | { readonly kind: 'boon'; readonly phase: 'appeared' | 'expired'; readonly nook: number }
  | { readonly kind: 'dog-left'; readonly target: number }
  | { readonly kind: 'reactor'; readonly phase: 'hot' | 'overheated' }
  | { readonly kind: 'reactor-item'; readonly target: number; readonly item: ReactorItem }
  /** The Escalonador of the Sandbox. Everybody acts on `won` and `lost`; the rest is the player's own. */
  | { readonly kind: 'sandbox'; readonly target: number; readonly phase: 'started' | SandboxResult }
  | { readonly kind: 'reactor-game'; readonly target: number; readonly station: ReactorStation; readonly phase: 'started' | ReactorPress };

export interface RewardState extends RewardWorld {
  /** Index of the creature in the specimen tank (`SPECIMEN_NAMES`). */
  readonly specimen: number;
  readonly patients: number;
  readonly buffs: readonly { readonly id: number; readonly time: Buffs }[];
  readonly dogs: readonly DogView[];
}

type GearRow = readonly [index: number, left: number];
type BuffRow = readonly [id: number, ammo: number, immune: number, vest: number, pace: number];
type DogRow = readonly [owner: number, x: number, y: number, z: number, left: number];
type ItemRow = readonly [item: number, by: number] | readonly [item: number, x: number, y: number, z: number];

/** Sparse numeric rows. Omitted fields are at rest. Phases and cooldowns describe the same server tick. */
export interface RewardRows {
  a?: 1;
  l?: readonly GearRow[];
  c?: readonly GearRow[];
  f?: readonly [kind: number, nook: number, age: number];
  p?: number;
  b?: readonly BuffRow[];
  d?: readonly DogRow[];
  r?: readonly [heat: number, cool: number];
  h?: readonly [heat: number, supplied: 0 | 1];
  i?: readonly ItemRow[];
  g?: readonly [station: 0 | 1, player: number, hits: number, green: number, phase: number];
  /** Specimen index; omitted means the first one. */
  s?: number;
  /** The Sandbox; omitted while they sleep. */
  q?: SandboxRow;
}

/** A game, or the ticks left of them awake or deep asleep. */
type SandboxRow =
  | readonly [kind: 0, player: number, lamp: number, stirring: number, hits: number, misses: number]
  | readonly [kind: 1 | 2, left: number];

const SANDBOX_REST_KIND = { awake: 1, soothed: 2 } as const;

function sandboxRow(state: SandboxState): SandboxRow | null {
  switch (state.kind) {
    case 'asleep': return null;
    case 'game': return [0, state.player, state.lamp, state.stirring, state.hits, state.misses];
    case 'awake':
    case 'soothed': return [SANDBOX_REST_KIND[state.kind], state.left];
  }
}

const below = (value: number, limit: number): boolean => Number.isInteger(value) && value >= 0 && value < limit;

/** The Sandbox of a row; asleep when the row is missing or names what does not exist. */
function readSandbox(row: SandboxRow | undefined): SandboxState {
  const asleep: SandboxState = { kind: 'asleep' };
  if (!Array.isArray(row)) return asleep;
  if (row[0] === 0) {
    const [, player, lamp, stirring, hits, misses] = row;
    const valid = Number.isSafeInteger(player) && below(lamp, SANDBOX_TUBES) && below(stirring, SANDBOX_TUBES)
      && below(hits, SANDBOX_HITS) && below(misses, SANDBOX_MISSES);
    return valid ? { kind: 'game', player, lamp, stirring, hits, misses } : asleep;
  }
  const [kind, left] = row;
  if (!Number.isSafeInteger(left) || left <= 0) return asleep;
  if (kind === SANDBOX_REST_KIND.awake) return { kind: 'awake', left };
  return kind === SANDBOX_REST_KIND.soothed ? { kind: 'soothed', left } : asleep;
}

function gearRows(clocks: readonly number[]): GearRow[] {
  return clocks.flatMap((left, index): GearRow[] => left > 0 ? [[index, left]] : []);
}

function readGear(size: number, rows: readonly GearRow[] | undefined): readonly number[] {
  const clocks: number[] = Array.from({ length: size }, () => 0);
  for (const [index, left] of rows ?? []) {
    if (Number.isInteger(index) && index >= 0 && index < size && Number.isSafeInteger(left) && left > 0) clocks[index] = left;
  }
  return clocks;
}

export function rewardRows(state: RewardState): RewardRows {
  const rows: RewardRows = {};
  if (state.active) rows.a = 1;
  const lockers = gearRows(state.lockers);
  const caches = gearRows(state.caches);
  if (lockers.length) rows.l = lockers;
  if (caches.length) rows.c = caches;
  if (state.boon) rows.f = [BOON_KINDS.indexOf(state.boon.kind), state.boon.nook, state.boon.age];
  if (state.patients) rows.p = state.patients;
  if (state.specimen) rows.s = state.specimen;
  const sandbox = sandboxRow(state.sandbox);
  if (sandbox) rows.q = sandbox;
  if (state.buffs.length) rows.b = state.buffs.map(({ id, time }) => [id, time.ammo, time.immune, time.vest, time.pace]);
  if (state.dogs.length) rows.d = state.dogs.map(({ owner, at, left }) => [owner, at.x, at.y, at.z, left]);

  const { reactor } = state;
  if (reactor.kind === 'calm') {
    if (reactor.heat > 0 || reactor.cool > 0) rows.r = [reactor.heat, reactor.cool];
    return rows;
  }
  rows.h = [reactor.heat, state.coreReady ? 1 : 0];
  rows.i = REACTOR_ITEMS.flatMap((item, index): ItemRow[] => {
    const holding = reactor.items[item];
    if (!holding) return [];
    if (holding.kind === 'carried') return [[index, holding.by]];
    const { x, y, z } = holding.at;
    return [[index, x, y, z]];
  });
  const { game } = reactor;
  if (game) rows.g = [game.station === 'tank' ? 0 : 1, game.player, game.hits, game.green, game.phase];
  return rows;
}

export function readRewards(rows: RewardRows, places: BaseRewards): RewardState {
  const items: Record<ReactorItem, ItemHolding | null> = { boron: null, reagent: null, sample: null };
  for (const row of rows.i ?? []) {
    const item = REACTOR_ITEMS[row[0]];
    if (!item) continue;
    items[item] = row.length === 2
      ? { kind: 'carried', by: row[1] }
      : { kind: 'floor', at: { x: row[1], y: row[2], z: row[3] } };
  }
  const [kindIndex, nook, age] = rows.f ?? [-1, -1, 0];
  const kind = BOON_KINDS[kindIndex];
  const [station, player, hits, green, phase] = rows.g ?? [0, 0, 0, 0, 0];
  const game = rows.g ? { station: station === 0 ? 'tank' as const : 'core' as const, player, hits, green, phase } : null;
  return {
    active: rows.a === 1,
    lockers: readGear(places.lockers.length, rows.l),
    caches: readGear(places.caches.length, rows.c),
    boon: kind && places.nooks[nook] ? { kind, nook, age } : null,
    specimen: specimenIndex(rows.s),
    sandbox: readSandbox(rows.q),
    patients: rows.p ?? 0,
    buffs: (rows.b ?? []).map(([id, ammo, immune, vest, pace]) => ({ id, time: { ammo, immune, vest, pace } })),
    dogs: (rows.d ?? []).map(([owner, x, y, z, left]) => ({ owner, at: { x, y, z }, left })),
    reactor: rows.h ? { kind: 'hot', heat: rows.h[0], game, items }
      : { kind: 'calm', heat: rows.r?.[0] ?? 0, cool: rows.r?.[1] ?? 0 },
    coreReady: rows.h?.[1] === 1,
  };
}
