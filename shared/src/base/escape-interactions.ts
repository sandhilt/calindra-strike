import type { BaseEscape } from '../maps/base/escape.ts';
import type { Vec3 } from '../math.ts';
import type { AircraftState } from './aircraft.ts';
import { CALL_UNITS, callCivilian, countCivilians, type CiviliansState } from './civilians.ts';
import { CODE_RED_REACH_UNITS, activateCodeRed, type CodeRedActor, type CodeRedContext, type CodeRedState } from './code-red.ts';
import { inHelicopterReach, type HelicopterState } from './helicopter.ts';
import {
  PART_KINDS, PAD_REACH_UNITS, PICKUP_UNITS, TANK_REACH_UNITS, beginFill, carriedPart, beginPour, fuelReady, takeCan, takePart, type PresentPerson,
  type Holder, type PartKind, type SupplyState,
} from './helicopter-supplies.ts';
import { SATELLITE_REACH_UNITS, useSatellite, type SatelliteActor, type SatelliteState } from './satellite.ts';
import {
  TURRET_CONSOLE_REACH_UNITS, TURRET_RESTART_REACH_UNITS, restartTurret, toggleTurretConsole,
  type TurretActor, type TurretsState,
} from './turrets.ts';

/**
 * The escape's table of what USE does, the same shape as `interactions.ts` gives the barriers. A place answers what a press
 * would do now, or null. The nearest answer wins; a rival press nearer than any place wins too. The table reads only the
 * rule state that the wire carries (`escape-wire.ts`), so the client's prompts and the bots' choices match the server's.
 * Zombies use nothing here.
 */

/** Player ids are numbers in the game and strings in the rules. These two functions are the only place they convert. */
export const ruleId = (id: number): string => String(id);
export const gameId = (id: string): number => Number(id);

/** The rule state the table reads. `active` is set once the first zombie has risen; the timers are paused until then. */
export interface EscapeState {
  readonly tick: number;
  readonly active: boolean;
  readonly powered: boolean;
  /** The system has been rebooted for the round. Boarding needs it; a blackout does not clear it. */
  readonly rebooted: boolean;
  readonly turrets: TurretsState;
  readonly codeRed: CodeRedState;
  readonly satellite: SatelliteState;
  readonly supplies: SupplyState;
  readonly helicopter: HelicopterState;
  readonly civilians: CiviliansState;
  readonly aircraft: AircraftState;
}

/** A person as USE sees them: where they stand, who they are and whether they can use things (on foot, not down). */
export interface EscapeUser extends Vec3 {
  readonly id: string;
  readonly zombie: boolean;
  readonly alive: boolean;
  readonly able: boolean;
}

/** The places of the escape. `part` and `can` carry what they are; the rest name a map entry by its index. */
export type EscapeRef =
  | { readonly kind: 'console'; readonly index: number }
  | { readonly kind: 'turret'; readonly index: number }
  | { readonly kind: 'code-red'; readonly index: number }
  | { readonly kind: 'satellite' }
  | { readonly kind: 'part'; readonly part: PartKind }
  | { readonly kind: 'tank'; readonly index: number }
  | { readonly kind: 'can'; readonly id: number }
  | { readonly kind: 'pad' }
  | { readonly kind: 'civilian'; readonly id: number };

/** What a press does at the place. The pad has three answers, in order of need: repair, pour, last call. */
export type EscapeAnswer =
  | 'toggle-console'
  | 'restart-turret'
  | 'activate-code-red'
  | 'align-satellite'
  | 'take-part'
  | 'fill-can'
  | 'take-can'
  | 'repair'
  | 'pour'
  | 'last-call'
  | 'call-civilian';

export interface EscapeChoice {
  readonly ref: EscapeRef;
  readonly answer: EscapeAnswer;
  /** The part left at the player's feet and the USE label for the swap. */
  readonly swap?: { readonly part: PartKind; readonly prompt: string };
  /** Horizontal distance from the player to the place. */
  readonly distance: number;
}

export interface EscapePlace {
  readonly ref: EscapeRef;
  readonly at: Vec3;
  readonly reach: number;
}

/** The satellite's dish is aligned with the outcome of the call only; the outage timer drawn on a lock is thrown away here. */
const NO_DRAW = (): number => 0.5;

const holds = (holder: Holder, id: string): boolean => holder.kind === 'carried' && holder.by === id;

export const presentPerson = (user: EscapeUser): PresentPerson => ({ id: user.id, at: user, survivor: user.alive && !user.zombie, able: user.able });

/** Civilians the helicopter has not taken yet and that are not lost: the ones still on the base. */
export function civiliansOutside(civilians: CiviliansState): number {
  const counts = countCivilians(civilians);
  return counts.living - counts.aboard;
}

/** Boarding needs the system rebooted, the fuel full and every living civilian aboard. */
export function boardingReady(state: EscapeState): boolean {
  return state.rebooted && fuelReady(state.supplies) && civiliansOutside(state.civilians) === 0;
}

/** What Code Red reads from the rest of the escape. */
export function codeRedContext(state: EscapeState): CodeRedContext {
  return {
    firstZombieRisen: state.active,
    helicopterGone: state.helicopter.phase === 'gone',
    satelliteDown: state.satellite.status === 'down',
  };
}

export const codeRedActorOf = (user: EscapeUser): CodeRedActor => ({ id: user.id, x: user.x, y: user.y, z: user.z, isZombie: user.zombie, alive: user.alive });

function turretActor(user: EscapeUser): TurretActor {
  return { id: user.id, x: user.x, y: user.y, z: user.z, isZombie: user.zombie, alive: user.alive };
}

function satelliteActor(user: EscapeUser): SatelliteActor {
  return { id: user.id, x: user.x, y: user.y, z: user.z, isZombie: user.zombie, alive: user.alive, falling: false };
}

/** Every place of the escape that could apply to someone, with where it is and how far its reach goes. */
export function escapePlaces(table: BaseEscape, state: EscapeState): EscapePlace[] {
  const places: EscapePlace[] = [];
  table.consoles.forEach((def, index) =>
    places.push({ ref: { kind: 'console', index }, at: def, reach: TURRET_CONSOLE_REACH_UNITS }));
  table.turrets.forEach((def, index) => {
    if (state.turrets.turrets[index]?.jam === 'ready') {
      places.push({ ref: { kind: 'turret', index }, at: def, reach: TURRET_RESTART_REACH_UNITS });
    }
  });
  table.codeRedPosts.forEach((def, index) => places.push({ ref: { kind: 'code-red', index }, at: def, reach: CODE_RED_REACH_UNITS }));
  places.push({ ref: { kind: 'satellite' }, at: table.satellite, reach: SATELLITE_REACH_UNITS });
  for (const part of PART_KINDS) {
    const holder = state.supplies.parts[part];
    if (holder.kind === 'floor') places.push({ ref: { kind: 'part', part }, at: holder.at, reach: PICKUP_UNITS });
  }
  table.fuelTanks.forEach((at, index) => places.push({ ref: { kind: 'tank', index }, at, reach: TANK_REACH_UNITS }));
  for (const can of state.supplies.cans) {
    if (can.holder.kind === 'floor') places.push({ ref: { kind: 'can', id: can.id }, at: can.holder.at, reach: PICKUP_UNITS });
  }
  places.push({ ref: { kind: 'pad' }, at: table.helicopterPad, reach: PAD_REACH_UNITS });
  state.civilians.civilians.forEach((civilian) => {
    if (civilian.status === 'wait') places.push({ ref: { kind: 'civilian', id: civilian.id }, at: civilian.at, reach: CALL_UNITS });
  });
  return places;
}

function padAnswer(table: BaseEscape, state: EscapeState, user: EscapeUser): EscapeAnswer | null {
  const { helicopter, supplies } = state;
  const pad = table.helicopterPad;
  if (helicopter.phase === 'broken' && helicopter.repair === null
    && holds(supplies.parts[helicopter.part], user.id) && inHelicopterReach(pad, user)) return 'repair';
  if (beginPour(supplies, pad, presentPerson(user), helicopter.phase === 'ok').kind === 'done') return 'pour';
  if (helicopter.phase === 'ok' && helicopter.takeOffAtTick === null && boardingReady(state) && user.alive && !user.zombie
    && inHelicopterReach(pad, user)) return 'last-call';
  return null;
}

/** What a press at this place would do for this person now, or null when nothing applies. */
export function escapeAnswer(ref: EscapeRef, table: BaseEscape, state: EscapeState, user: EscapeUser): EscapeAnswer | null {
  switch (ref.kind) {
    case 'console': {
      const def = table.consoles[ref.index];
      return toggleTurretConsole(table.turrets, def, state.turrets, turretActor(user), state.powered).kind === 'ok' ? 'toggle-console' : null;
    }
    case 'turret':
      return restartTurret(table.turrets, state.turrets, ref.index, turretActor(user)).kind === 'ok' ? 'restart-turret' : null;
    case 'code-red': {
      const post = table.codeRedPosts[ref.index];
      const result = activateCodeRed([post], state.codeRed, codeRedActorOf(user), codeRedContext(state), state.tick);
      return result.kind === 'ok' ? 'activate-code-red' : null;
    }
    case 'satellite': {
      const result = useSatellite(table.satellite, state.satellite, satelliteActor(user), { random: NO_DRAW, helicopterGone: state.helicopter.phase === 'gone' });
      return result.kind === 'ok' ? 'align-satellite' : null;
    }
    case 'part':
      return takePart(state.supplies, ref.part, presentPerson(user)).kind === 'done' ? 'take-part' : null;
    case 'tank':
      return beginFill(state.supplies, table.fuelTanks[ref.index], presentPerson(user)).kind === 'done' ? 'fill-can' : null;
    case 'can':
      return takeCan(state.supplies, presentPerson(user)).kind === 'done' ? 'take-can' : null;
    case 'pad': {
      const answer = padAnswer(table, state, user);
      return answer;
    }
    case 'civilian':
      return callCivilian(state.civilians, ref.id, presentPerson(user), state.tick).kind === 'done' ? 'call-civilian' : null;
  }
}

/**
 * The nearest place whose answer applies to this person. A rival USE action nearer than any place wins: `rival` is its
 * distance, or Infinity when there is none. Zombies, the dead and people who cannot use things get nothing.
 */
export function escapeChoice(table: BaseEscape, state: EscapeState, user: EscapeUser, rival = Infinity): EscapeChoice | null {
  if (user.zombie || !user.alive || !user.able) return null;
  const reachable = escapePlaces(table, state)
    .map((place) => ({ place, distance: Math.hypot(user.x - place.at.x, user.z - place.at.z) }))
    .filter(({ place, distance }) => distance < place.reach)
    .sort((a, b) => a.distance - b.distance);
  for (const { place, distance } of reachable) {
    if (distance >= rival) return null;
    const answer = escapeAnswer(place.ref, table, state, user);
    if (!answer) continue;
    const part = answer === 'take-part' ? carriedPart(state.supplies, user.id) : undefined;
    const choice = { ref: place.ref, answer, distance };
    return part ? { ...choice, swap: { part, prompt: 'troca a peça que está carregando' } } : choice;
  }
  return null;
}
