import type { BaseHazards } from '../maps/base/hazards.ts';
import { AIR_MAX_TICKS, RESTING_FLOOD, type FloodState } from './hazards/flood.ts';
import { ACCIDENT_FIRST_TICKS, type Accident, type AccidentState } from './hazards/accidents.ts';
import { DUCT_FIRST_TICKS, DUCT_KINDS, RESTING_DUCT, type DuctKind, type DuctState } from './hazards/duct-events.ts';
import { LAVA_FIRST_TICKS, RESTING_LAVA, type LavaState } from './hazards/lava.ts';
import { LIGHTNING_INTERVAL_MIN_TICKS, RESTING_LIGHTNING, type LightningState, type LightningTarget } from './hazards/lightning.ts';
import { RESTING_MINE, type MineState } from './hazards/minefield.ts';
import { NITROGEN_FIRST_TICKS, RESTING_NITROGEN, type NitrogenState } from './hazards/nitrogen.ts';
import { QUAKE_FIRST_TICKS, RESTING_QUAKE, type QuakeState, type Rubble } from './hazards/quake.ts';
import { RESTING_SHOCK, SHOCK_FIRST_TICKS, type ShockState } from './hazards/shock.ts';
import { SHORT_TIMING, restingSeal, type RoomSeal } from './hazards/fire-seal.ts';
import { SPILL_TIMING } from './hazards/radiation.ts';
import { dripFromRow, dripRow, type Drip, type DripRow } from './hazards/drips.ts';
import { RESTING_MINE_LIGHTS, type MineLightsFailure, type MineLightsState } from './hazards/mine-lights.ts';

/**
 * Everything the base's hazards hold at one moment, as the server keeps it and the client reads it. The timers (`next`,
 * the gap to the next automatic start) are not on the wire: `readHazards` puts their first values back, and the views
 * do not read them.
 */
export interface BodyHazard {
  readonly id: number;
  /** Radiation dose, percent. */
  readonly dose: number;
  /** Cold, percent. */
  readonly cold: number;
  /** Air left, in ticks. */
  readonly air: number;
  /** Ticks a zombie stays frozen. */
  readonly ice: number;
  /** Ticks a zombie stays stunned. */
  readonly stun: number;
  /** Ticks a person moves slowed by a shock. */
  readonly slow: number;
}

/** Why a hazard hurt somebody, for the damage icon and the kill feed. */
export type HazardCause = 'fire' | 'burn' | 'lava' | 'radiation' | 'shock' | 'lightning' | 'cold' | 'air' | 'explosion' | 'cave-in' | 'hail';

/** Typed events for the wire: codes and numbers only. The client writes the words. */
export type HazardEvent =
  | { readonly kind: 'seal'; readonly by: 'short' | 'spill'; readonly room: number; readonly phase: 'warned' | 'sealed' | 'opened' }
  | { readonly kind: 'shock'; readonly phase: 'loose' | 'cut' | 'ended'; readonly spot: number }
  | { readonly kind: 'flood'; readonly filling: boolean }
  | { readonly kind: 'quake'; readonly phase: 'started' | 'ended' }
  | { readonly kind: 'rubble'; readonly phase: 'fell' | 'dug' | 'cleared'; readonly site: number; readonly left: number }
  | { readonly kind: 'lava'; readonly phase: 'erupted' | 'cooled' | 'ended' }
  | { readonly kind: 'duct'; readonly phase: 'started' | 'ended'; readonly spot: number; readonly ductKind: DuctKind }
  | { readonly kind: 'accident'; readonly phase: 'started' | 'ended'; readonly accident: 'wreck' | 'tip'; readonly spot: number }
  | { readonly kind: 'nitrogen'; readonly phase: 'leaked' | 'ended'; readonly room: number }
  | { readonly kind: 'mine'; readonly phase: 'fused' | 'blast' | 'rearmed'; readonly mine: number }
  | { readonly kind: 'lightning'; readonly phase: 'glow' | 'struck'; readonly x: number; readonly y: number; readonly z: number }
  | { readonly kind: 'drown'; readonly target: number }
  /** A drip hit this person (the others hear nothing of it but the event). */
  | { readonly kind: 'drip'; readonly phase: 'hit'; readonly target: number }
  /** A drip landed on the floor at this spot, for its splash. */
  | { readonly kind: 'drip'; readonly phase: 'landed'; readonly x: number; readonly y: number; readonly z: number }
  /** The mine's lamps failed near this spot. */
  | { readonly kind: 'lamps'; readonly phase: 'failed'; readonly x: number; readonly z: number }
  | { readonly kind: 'refused'; readonly why: 'busy' | 'idle' };

export interface HazardState {
  readonly active: boolean;
  readonly flood: FloodState;
  readonly short: RoomSeal;
  readonly spill: RoomSeal;
  readonly shock: ShockState;
  readonly quake: QuakeState;
  readonly lava: LavaState;
  readonly duct: DuctState;
  readonly nitrogen: NitrogenState;
  readonly accidents: AccidentState;
  readonly mines: readonly MineState[];
  readonly lightning: LightningState;
  /** Drips falling or on the floor (`drips.ts`). */
  readonly drips: readonly Drip[];
  readonly lamps: MineLightsState;
  readonly bodies: readonly BodyHazard[];
}

/** One row per hazard, present only when it is not at rest. Numbers only; the water level is exact. */
export type BodyRow = readonly [id: number, dose: number, cold: number, air: number, ice: number, stun: number, slow: number];

export interface HazardRows {
  /** The first zombie has risen and USE can reach hazards. */
  u?: 1;
  /** Flood: level 0 to 1 (exact), valve open. */
  f?: readonly [level: number, filling: 0 | 1];
  /** Short circuit: room, phase (1 warning, 2 sealed), age in ticks. */
  s?: readonly [room: number, phase: 1 | 2, age: number];
  /** Radiation spill, as `s`. */
  p?: readonly [room: number, phase: 1 | 2, age: number];
  /** Loose cable: spot, age in ticks, cut by the breaker. */
  h?: readonly [spot: number, age: number, cut: 0 | 1];
  /** Quake: shaking age (-1 calm), side (-1 none), rubble site (-1 none), fall age, solid, digs. */
  q?: readonly [shake: number, side: number, site: number, fallAge: number, solid: 0 | 1, digs: number];
  /** Lava: clock in ticks, cooled by water. */
  v?: readonly [clock: number, cooled: 0 | 1];
  /** Duct event: spot, index in `DUCT_KINDS`, age in ticks. */
  d?: readonly [spot: number, kind: number, age: number];
  /** Nitrogen leak: room, age in ticks. */
  n?: readonly [room: number, age: number];
  /** Accidents running: kind (0 wreck, 1 tip), spot, age. */
  a?: readonly (readonly [kind: 0 | 1, spot: number, age: number])[];
  /** Mines not armed: index, phase (1 fuse, 2 hidden), ticks left. */
  m?: readonly (readonly [mine: number, phase: 1 | 2, left: number])[];
  /** Lightning: phase (1 glow), age, target x, y, z, rod (-1 ground), strikes so far. */
  l?: readonly [phase: 0 | 1, age: number, x: number, y: number, z: number, rod: number, strikes: number];
  /** Per body not at rest. */
  b?: readonly BodyRow[];
  /** Drips falling or on the floor: spot, floor, release height, age in ticks (`dripRow`). */
  r?: readonly DripRow[];
  /** The mine's lamps failing: age in ticks, where it started, its seed. */
  k?: readonly [age: number, x: number, z: number, seed: number];
}

const KIND_INDEX: Readonly<Record<Accident['kind'], 0 | 1>> = { wreck: 0, tip: 1 };
const round2 = (x: number): number => Math.round(x * 100) / 100;

const restingState = (places: BaseHazards): HazardState => ({
  active: false,
  flood: RESTING_FLOOD,
  short: restingSeal(SHORT_TIMING),
  spill: restingSeal(SPILL_TIMING),
  shock: RESTING_SHOCK,
  quake: RESTING_QUAKE,
  lava: RESTING_LAVA,
  duct: RESTING_DUCT,
  nitrogen: RESTING_NITROGEN,
  accidents: { next: ACCIDENT_FIRST_TICKS, running: [] },
  mines: places.mines.map(() => RESTING_MINE),
  lightning: RESTING_LIGHTNING,
  drips: [],
  lamps: RESTING_MINE_LIGHTS,
  bodies: [],
});

const isRestBody = (b: BodyHazard): boolean =>
  b.dose === 0 && b.cold === 0 && b.air === AIR_MAX_TICKS && b.ice === 0 && b.stun === 0 && b.slow === 0;

/** The rows a client needs to draw and predict the hazards: only what is not at rest. */
export function hazardRows(state: HazardState): HazardRows {
  const rows: { -readonly [K in keyof HazardRows]: HazardRows[K] } = {};
  if (state.active) rows.u = 1;
  if (state.flood.level > 0 || state.flood.filling) rows.f = [state.flood.level, state.flood.filling ? 1 : 0];
  if (state.short.phase !== 'idle') rows.s = [state.short.room, state.short.phase === 'warning' ? 1 : 2, state.short.age];
  if (state.spill.phase !== 'idle') rows.p = [state.spill.room, state.spill.phase === 'warning' ? 1 : 2, state.spill.age];
  if (state.shock.phase === 'loose') rows.h = [state.shock.spot, state.shock.age, state.shock.cut ? 1 : 0];
  const { quake } = state;
  if (quake.shake !== null || quake.side !== null || quake.rubble !== null) {
    rows.q = [
      quake.shake ?? -1,
      quake.side ?? -1,
      quake.rubble?.site ?? -1,
      quake.rubble?.fallAge ?? 0,
      quake.rubble?.solid ? 1 : 0,
      quake.rubble?.digs ?? 0,
    ];
  }
  if (state.lava.clock !== null) rows.v = [state.lava.clock, state.lava.cooled ? 1 : 0];
  if (state.duct.phase === 'running') rows.d = [state.duct.spot, DUCT_KINDS.indexOf(state.duct.kind), state.duct.age];
  if (state.nitrogen.leak !== null) rows.n = [state.nitrogen.leak.room, state.nitrogen.leak.age];
  if (state.accidents.running.length > 0) {
    rows.a = state.accidents.running.map((a): [0 | 1, number, number] => [KIND_INDEX[a.kind], a.spot, a.age]);
  }
  const mines = state.mines.flatMap((m, i): [number, 1 | 2, number][] =>
    m.phase === 'armed' ? [] : [[i, m.phase === 'fuse' ? 1 : 2, m.left]]);
  if (mines.length > 0) rows.m = mines;
  const { lightning } = state;
  if (lightning.phase === 'glow' || lightning.strikes > 0) {
    const t = lightning.phase === 'glow' ? lightning.target : null;
    rows.l = [
      lightning.phase === 'glow' ? 1 : 0,
      lightning.phase === 'glow' ? lightning.age : 0,
      t?.at.x ?? 0,
      t?.at.y ?? 0,
      t?.at.z ?? 0,
      t?.kind === 'rod' ? t.rod : -1,
      lightning.strikes,
    ];
  }
  const bodies = state.bodies.filter((b) => !isRestBody(b)).map((b): BodyRow =>
    [b.id, round2(b.dose), round2(b.cold), b.air, b.ice, b.stun, b.slow]);
  if (bodies.length > 0) rows.b = bodies;
  if (state.drips.length > 0) rows.r = state.drips.map(dripRow);
  const { failure } = state.lamps;
  if (failure) rows.k = [failure.age, failure.x, failure.z, failure.seed];
  return rows;
}

/** The inverse of `hazardRows`: the state the rows describe, with the timers at their first values. */
export function readHazards(rows: HazardRows, places: BaseHazards): HazardState {
  const base = restingState(places);
  const seal = (row: readonly [number, 1 | 2, number] | undefined, timing: typeof SHORT_TIMING): RoomSeal => {
    if (!row) return restingSeal(timing);
    const [room, phase, age] = row;
    return { phase: phase === 1 ? 'warning' : 'sealed', next: timing.firstTicks, room, age };
  };
  const quake = rows.q ? readQuake(rows.q) : base.quake;
  const lightning = rows.l ? readLightning(rows.l) : base.lightning;
  return {
    active: rows.u === 1,
    flood: rows.f ? { level: rows.f[0], filling: rows.f[1] === 1 } : base.flood,
    short: seal(rows.s, SHORT_TIMING),
    spill: seal(rows.p, SPILL_TIMING),
    shock: rows.h ? { phase: 'loose', next: SHOCK_FIRST_TICKS, spot: rows.h[0], age: rows.h[1], cut: rows.h[2] === 1 } : base.shock,
    quake,
    lava: rows.v ? { next: LAVA_FIRST_TICKS, clock: rows.v[0], cooled: rows.v[1] === 1 } : base.lava,
    duct: rows.d ? { phase: 'running', next: DUCT_FIRST_TICKS, spot: rows.d[0], kind: DUCT_KINDS[rows.d[1]] as DuctKind, age: rows.d[2] } : base.duct,
    nitrogen: rows.n ? { next: NITROGEN_FIRST_TICKS, leak: { room: rows.n[0], age: rows.n[1] } } : base.nitrogen,
    accidents: {
      next: ACCIDENT_FIRST_TICKS,
      running: (rows.a ?? []).map(([kind, spot, age]): Accident => ({ kind: kind === 0 ? 'wreck' : 'tip', spot, age })),
    },
    mines: base.mines.map((m, i) => {
      const row = rows.m?.find(([index]) => index === i);
      if (!row) return m;
      return row[1] === 1 ? { phase: 'fuse', left: row[2] } : { phase: 'hidden', left: row[2] };
    }),
    lightning,
    drips: (rows.r ?? []).map(dripFromRow),
    lamps: rows.k ? { next: base.lamps.next, failure: lampsFailure(rows.k) } : base.lamps,
    bodies: (rows.b ?? []).map(([id, dose, cold, air, ice, stun, slow]): BodyHazard => ({ id, dose, cold, air, ice, stun, slow })),
  };
}

const lampsFailure = ([age, x, z, seed]: NonNullable<HazardRows['k']>): MineLightsFailure => ({ age, x, z, seed });

function readQuake(row: readonly [number, number, number, number, 0 | 1, number]): QuakeState {
  const [shake, side, site, fallAge, solid, digs] = row;
  const rubble: Rubble | null = site < 0 ? null : { site, fallAge, solid: solid === 1, digs };
  return { next: QUAKE_FIRST_TICKS, shake: shake < 0 ? null : shake, side: side < 0 ? null : side, rubble };
}

function readLightning(row: readonly [0 | 1, number, number, number, number, number, number]): LightningState {
  const [phase, age, x, y, z, rod, strikes] = row;
  if (phase === 0) return { phase: 'quiet', next: LIGHTNING_INTERVAL_MIN_TICKS, strikes };
  const target: LightningTarget = rod < 0 ? { kind: 'ground', at: { x, y, z } } : { kind: 'rod', rod, at: { x, y, z } };
  return { phase: 'glow', age, target, strikes };
}

