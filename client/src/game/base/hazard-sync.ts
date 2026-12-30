import {
  AIR_MAX_TICKS, QUAKE_SHAKE_TICKS, SPILL_TIMING, SHORT_TIMING, TICK_MS, TICK_RATE, blockedSite, readHazards,
  type BarrierBox, type BaseHazards, type BodyHazard, type HazardRows, type HazardState, type SealTiming, type Vec3,
} from '@calindra-strike/shared';
import { dripPictures } from '../render/base-hazard-radiation.ts';
import type { HazardPictures } from '../render/base-hazards.ts';

/**
 * The base's hazards as the client holds them from the snapshots: the rows of `hz`, aged between snapshots from the server
 * clock so the views do not jump, read back into the rule states the views and the prompts use. Pure: `client.ts` pushes
 * each snapshot and reads what `sample` gives.
 */

/** A row that counts down (the mine's fuse, the statuses that wear off) stops at zero rather than going negative. */
const down = (value: number, ticks: number): number => Math.max(0, value - ticks);

/** A seal's age runs on but holds at the end of its phase, so the room opens on the snapshot, not the clock. */
function sealAhead(row: readonly [room: number, phase: 1 | 2, age: number], ticks: number, timing: SealTiming): [number, 1 | 2, number] {
  const [room, phase, age] = row;
  const limit = phase === 1 ? timing.warnTicks : timing.endTicks;
  return [room, phase, Math.min(limit, age + ticks)];
}

/** Each age in the rows runs on by `ticks`; countdowns run down. Values that are not timers (flood level, cask and body dose) stay. */
export function ageHazardRows(rows: HazardRows, ticks: number): HazardRows {
  if (ticks <= 0) return rows;
  const aged: { -readonly [K in keyof HazardRows]: HazardRows[K] } = { ...rows };
  if (rows.s) aged.s = sealAhead(rows.s, ticks, SHORT_TIMING);
  if (rows.p) aged.p = sealAhead(rows.p, ticks, SPILL_TIMING);
  if (rows.h) aged.h = [rows.h[0], rows.h[1] + ticks, rows.h[2]];
  if (rows.q) {
    const [shake, side, site, fallAge, solid, digs] = rows.q;
    aged.q = [shake < 0 ? shake : shake + ticks, side, site, site < 0 ? fallAge : fallAge + ticks, solid, digs];
  }
  if (rows.v) aged.v = [rows.v[0] + ticks, rows.v[1]];
  if (rows.d) aged.d = [rows.d[0], rows.d[1], rows.d[2] + ticks];
  if (rows.n) aged.n = [rows.n[0], rows.n[1] + ticks];
  if (rows.a) aged.a = rows.a.map(([kind, spot, age]) => [kind, spot, age + ticks]);
  if (rows.m) aged.m = rows.m.map(([mine, phase, left]) => [mine, phase, down(left, ticks)]);
  if (rows.l && rows.l[0] === 1) aged.l = [1, rows.l[1] + ticks, rows.l[2], rows.l[3], rows.l[4], rows.l[5], rows.l[6]];
  if (rows.r) aged.r = rows.r.map(([x, z, floor, fromY, age]) => [x, z, floor, fromY, age + ticks]);
  if (rows.k) aged.k = [rows.k[0] + ticks, rows.k[1], rows.k[2], rows.k[3]];
  if (rows.b) aged.b = rows.b.map(([id, dose, cold, air, ice, stun, slow]) => [id, dose, cold, air, down(ice, ticks), down(stun, ticks), down(slow, ticks)]);
  return aged;
}

/** The rule state the rows describe, with the timers at their first values (`readHazards`). */
export const hazardStateOf = (rows: HazardRows, places: BaseHazards): HazardState => readHazards(rows, places);

/** What the hazards put in the way: the rubble that has landed and turned solid. Same list as `HazardDirector.solids`. */
export function hazardSolidsOf(state: HazardState, places: BaseHazards): BarrierBox[] {
  const site = blockedSite(state.quake);
  return site === null ? [] : [places.rubble[site]];
}

/** The collision hulks in the order the server sets them (`Game.syncEscape`): the escape's solids, then the hazards'. */
export const hulksOf = (escapeSolids: readonly BarrierBox[], hazardSolids: readonly BarrierBox[]): BarrierBox[] => [...escapeSolids, ...hazardSolids];

/** What the hazard views draw from the rule state. */
export function hazardPicturesOf(state: HazardState, options: { readonly tick: number; readonly powered: boolean }): HazardPictures {
  return {
    fire: state.short,
    spill: state.spill,
    tick: options.tick,
    powered: options.powered,
    flood: state.flood,
    lava: state.lava,
    quake: state.quake,
    shock: state.shock,
    duct: state.duct,
    mines: state.mines,
    lightning: state.lightning,
    nitrogen: state.nitrogen,
    accidents: state.accidents,
    drips: dripPictures(state.drips),
  };
}

/** The viewer's own meters, each shown only when it is off its rest: air under water, dose and cold above zero. */
export interface HazardMeter {
  readonly key: 'air' | 'dose' | 'cold';
  /** The bar's fill, 0 to 1. */
  readonly share: number;
}

export function hazardMetersOf(body: BodyHazard | undefined): HazardMeter[] {
  if (!body) return [];
  const meters: HazardMeter[] = [];
  if (body.air < AIR_MAX_TICKS) meters.push({ key: 'air', share: body.air / AIR_MAX_TICKS });
  if (body.dose > 0) meters.push({ key: 'dose', share: Math.min(1, body.dose / 100) });
  if (body.cold > 0) meters.push({ key: 'cold', share: Math.min(1, body.cold / 100) });
  return meters;
}

/**
 * Keeps the newest rows of `hz` with the server time they came at. `sample` ages them to `now`; a snapshot without the
 * field (no round, or a map without hazards) clears them.
 */
export class HazardSync {
  private rows: HazardRows | null = null;
  private at = 0;

  push(rows: HazardRows | undefined, now: number): void {
    this.rows = rows ?? null;
    this.at = now;
  }

  clear(): void {
    this.rows = null;
  }

  /** The rows aged to `now` (ms of the server clock), or null while no hazard field is held. */
  sample(now: number): HazardRows | null {
    if (!this.rows) return null;
    return ageHazardRows(this.rows, Math.max(0, now - this.at) / TICK_MS);
  }
}

/** Ticks of the server clock at `now` (ms), for the seep cycles and the countdowns. */
export const tickAt = (now: number): number => Math.round(now / TICK_MS);

/** How far the ground sways in a quake, in units (tuning value). */
export const HAZARD_QUAKE_UNITS = 4;

/**
 * The quake's sway while the ground shakes: it fades over the shake and is zero under reduced motion or with no shake.
 * `shakeTicks` is the shake's age, or null when calm.
 */
export function hazardQuakeOffset(shakeTicks: number | null, seconds: number, reducedMotion: boolean): Vec3 {
  if (reducedMotion || shakeTicks === null) return { x: 0, y: 0, z: 0 };
  const share = Math.min(1, Math.max(0, 1 - shakeTicks / QUAKE_SHAKE_TICKS));
  if (share === 0) return { x: 0, y: 0, z: 0 };
  return {
    x: share * HAZARD_QUAKE_UNITS * Math.sin(seconds * 41),
    y: share * HAZARD_QUAKE_UNITS * 0.5 * Math.sin(seconds * 57 + 2),
    z: share * HAZARD_QUAKE_UNITS * Math.cos(seconds * 31),
  };
}

/** Seconds from ticks, rounded up for a countdown the player reads. */
export const secondsLeft = (ticks: number): number => Math.max(0, Math.ceil(ticks / TICK_RATE));
