import { TICK_RATE } from '../../constants.ts';
import type { Vec3 } from '../../math.ts';
import { insideBox, type BarrierBox } from '../barriers.ts';

const ticks = (seconds: number): number => Math.round(seconds * TICK_RATE);

/** The shaking lasts 4.5 s (preview). The rubble starts to fall 1.2 s in and turns solid 0.7 s after that. */
export const QUAKE_SHAKE_TICKS = ticks(4.5);
export const RUBBLE_FALL_TICKS = ticks(1.2);
export const RUBBLE_SOLID_TICKS = ticks(0.7);
/** Preview: 140 s to the first quake, then 130 to 240 s apart (tuning). */
export const QUAKE_FIRST_TICKS = ticks(140);
export const QUAKE_GAP_MIN_TICKS = ticks(130);
export const QUAKE_GAP_SPREAD_TICKS = ticks(110);
/** Presses that clear one rubble heap. */
export const RUBBLE_DIGS = 5;
/** A body inside the site's box, this far out and at or below this height, is crushed. Units. */
const CRUSH_PAD_UNITS = 14;
const CRUSH_BELOW_Y_UNITS = -90;
/** A crushed body is thrown this far out from the middle of the site. Units. */
const CRUSH_THROW_UNITS = 96;

export interface Rubble {
  /** Which of the two sites it lies on. */
  readonly site: number;
  /** Ticks since it began to fall. */
  readonly fallAge: number;
  /** Solid rubble blocks movement. It turns solid once, crushing whoever is under it. */
  readonly solid: boolean;
  readonly digs: number;
}

export interface QuakeState {
  /** Ticks until the next automatic quake, counted while the timer runs. */
  readonly next: number;
  /** Ticks since the shaking began, or null while calm. */
  readonly shake: number | null;
  /** The site the rubble falls on in this quake, or null when there is none. */
  readonly side: number | null;
  readonly rubble: Rubble | null;
}

export const RESTING_QUAKE: QuakeState = { next: QUAKE_FIRST_TICKS, shake: null, side: null, rubble: null };

export interface QuakeInput {
  readonly active: boolean;
  /** The two rubble sites, world units. */
  readonly sites: readonly BarrierBox[];
  /** Everybody standing, people and zombies. */
  readonly bodies: readonly Vec3[];
  readonly random: () => number;
}

export type QuakeEvent =
  | { readonly kind: 'started' }
  | { readonly kind: 'ended' }
  | { readonly kind: 'fell'; readonly site: number }
  | { readonly kind: 'crushed'; readonly body: number; readonly x: number }
  | { readonly kind: 'dug'; readonly left: number }
  | { readonly kind: 'cleared' }
  | { readonly kind: 'refused' };

export interface QuakeStep {
  readonly state: QuakeState;
  readonly events: readonly QuakeEvent[];
}

const gapTicks = (random: () => number): number => QUAKE_GAP_MIN_TICKS + Math.round(random() * QUAKE_GAP_SPREAD_TICKS);

/** Starts a quake. The rubble goes on the one site that is free; with rubble on one site, the other gets none. */
function begin(state: QuakeState, input: Pick<QuakeInput, 'sites' | 'random'>): QuakeStep {
  const side = state.rubble === null ? Math.floor(input.random() * input.sites.length) : null;
  return { state: { ...state, shake: 0, side }, events: [{ kind: 'started' }] };
}

/** A person or a timer starts a quake. Refused while one shakes. */
export function startQuake(state: QuakeState, input: Pick<QuakeInput, 'sites' | 'random'>): QuakeStep {
  if (state.shake !== null) return { state, events: [{ kind: 'refused' }] };
  return begin(state, input);
}

/** One tick. The automatic timer runs whenever `active`, and a quake it fires while one shakes is refused. */
export function stepQuake(state: QuakeState, input: QuakeInput): QuakeStep {
  const due = input.active && state.next <= 1;
  const next = due ? gapTicks(input.random) : input.active ? state.next - 1 : state.next;
  const timed = { ...state, next };
  if (timed.shake === null) {
    return due ? begin(timed, input) : { state: timed, events: [] };
  }
  return shake(timed, input);
}

function shake(state: QuakeState, input: QuakeInput): QuakeStep {
  const age = (state.shake ?? 0) + 1;
  const events: QuakeEvent[] = [];
  let next: QuakeState = { ...state, shake: age };
  const rubble = next.rubble;
  if (rubble !== null && !rubble.solid) {
    const fallAge = rubble.fallAge + 1;
    const solid = fallAge >= RUBBLE_SOLID_TICKS;
    next = { ...next, rubble: { ...rubble, fallAge, solid } };
    if (solid) events.push(...crush(input.sites[rubble.site], input.bodies));
  }
  if (age === RUBBLE_FALL_TICKS && state.side !== null) {
    next = { ...next, rubble: { site: state.side, fallAge: 0, solid: false, digs: 0 } };
    events.push({ kind: 'fell', site: state.side });
  }
  if (age >= QUAKE_SHAKE_TICKS) {
    events.push({ kind: 'ended' });
    next = { ...next, shake: null, side: null };
  }
  return { state: next, events };
}

/** Whoever stands under the rubble is thrown out to the far side of it and crushed. */
function crush(site: BarrierBox, bodies: readonly Vec3[]): QuakeEvent[] {
  const middle = (site.minX + site.maxX) / 2;
  return bodies.flatMap((at, body): QuakeEvent[] => {
    const under = at.y < CRUSH_BELOW_Y_UNITS
      && at.x + CRUSH_PAD_UNITS > site.minX && at.x - CRUSH_PAD_UNITS < site.maxX
      && at.z + CRUSH_PAD_UNITS > site.minZ && at.z - CRUSH_PAD_UNITS < site.maxZ;
    return under ? [{ kind: 'crushed', body, x: middle + (at.x < middle ? -CRUSH_THROW_UNITS : CRUSH_THROW_UNITS) }] : [];
  });
}

/** A press on the rubble. Five presses clear it. Anybody can dig, with no time to wait. */
export function digRubble(state: QuakeState): QuakeStep {
  if (state.rubble === null) return { state, events: [] };
  const digs = state.rubble.digs + 1;
  if (digs >= RUBBLE_DIGS) return { state: { ...state, rubble: null }, events: [{ kind: 'cleared' }] };
  return { state: { ...state, rubble: { ...state.rubble, digs } }, events: [{ kind: 'dug', left: RUBBLE_DIGS - digs }] };
}

/** The site that solid rubble blocks, or null. Quakes do no damage: only rubble blocks, and only movement. */
export function blockedSite(state: QuakeState): number | null {
  return state.rubble !== null && state.rubble.solid ? state.rubble.site : null;
}
