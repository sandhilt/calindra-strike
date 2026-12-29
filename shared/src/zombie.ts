import {
  TICK_MS, ZOMBIE_ESCAPE_REACH_UNITS, ZOMBIE_HEALTH, ZOMBIE_REBOOT_HOLD_TICKS, ZOMBIE_REBOOT_MS, ZOMBIE_SHARE, ZOMBIE_SURVIVE_MS, ZOMBIE_SWING_MULT,
  ZOMBIE_SPEED_MULT, ZOMBIE_TERMINAL_HEIGHT_UNITS, ZOMBIE_TERMINAL_REACH_UNITS,
} from './constants.ts';
import type { Vec3 } from './math.ts';
import type { PlayerState } from './sim.ts';
import { WEAPON, type WeaponId } from './weapons.ts';

/** The two sides of processo zumbi: Task Manager Force and Tsunami de zumbis. */
export const SURVIVOR_TEAM = 0;
export const ZOMBIE_TEAM = 1;

/** The siren and the speech: a round starts, or the terminal unlocks. */
export interface AlarmEvent { k: 'alarm'; what: 'round' | 'reboot' }

/**
 * What the survivors must do now: hold out until the terminal unlocks, reboot it, then board at the escape point on a map
 * that has one. `hold` is the reboot under way.
 */
export type ZombieObjective =
  | { phase: 'survive'; unlocksAtTick: number }
  | { phase: 'reboot'; hold: RebootHold | null }
  | { phase: 'escape' };
export interface RebootHold { by: number; doneAtTick: number }

/** `until`: server ms the phase ends (the unlock, then the end of the round). `reboot`: who holds the terminal and when it is done. */
export interface ZombieSnapshot { phase: ZombieObjective['phase']; until: number; reboot?: { by: number; doneAt: number } }

export interface ZombiePlaces { terminal: Vec3; escape?: Vec3 }
/** A survivor who can act: alive and not fallen. */
export interface SurvivorActor extends Vec3 { id: number; using: boolean; onGround: boolean }

export function startZombieObjective(tick: number): ZombieObjective {
  return { phase: 'survive', unlocksAtTick: tick + Math.round(ZOMBIE_SURVIVE_MS / TICK_MS) };
}

/** Server ms at which a round started at `now` runs out. A match clock that ends first cuts the round, and nobody scores it. */
export function zombieRoundEnd(now: number): number {
  return now + ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS;
}

export function inTerminalReach(terminal: Vec3, feet: Vec3): boolean {
  return Math.abs(feet.y - terminal.y) <= ZOMBIE_TERMINAL_HEIGHT_UNITS && Math.hypot(feet.x - terminal.x, feet.z - terminal.z) <= ZOMBIE_TERMINAL_REACH_UNITS;
}

const inEscapeReach = (escape: Vec3, feet: Vec3): boolean => Math.hypot(feet.x - escape.x, feet.y - escape.y, feet.z - escape.z) <= ZOMBIE_ESCAPE_REACH_UNITS;

/** One operator at a time: the current one while they keep holding, else the first survivor in place who holds USE. */
function stepHold(hold: RebootHold | null, terminal: Vec3, survivors: readonly SurvivorActor[], tick: number): RebootHold | null {
  const operates = (a: SurvivorActor): boolean => a.using && a.onGround && inTerminalReach(terminal, a);
  if (hold && survivors.some((a) => a.id === hold.by && operates(a))) return hold;
  const next = survivors.find(operates);
  return next ? { by: next.id, doneAtTick: tick + ZOMBIE_REBOOT_HOLD_TICKS } : null;
}

/** One tick of the objective. `won` when the survivors finished their last step. */
export function stepZombieObjective(objective: ZombieObjective, places: ZombiePlaces, survivors: readonly SurvivorActor[], tick: number): { objective: ZombieObjective; won: boolean } {
  switch (objective.phase) {
    case 'survive':
      return { objective: tick >= objective.unlocksAtTick ? { phase: 'reboot', hold: null } : objective, won: false };
    case 'reboot': {
      const hold = stepHold(objective.hold, places.terminal, survivors, tick);
      if (!hold || tick < hold.doneAtTick) return { objective: { phase: 'reboot', hold }, won: false };
      return places.escape ? { objective: { phase: 'escape' }, won: false } : { objective: { phase: 'reboot', hold }, won: true };
    }
    case 'escape': {
      const { escape } = places;
      return { objective, won: escape !== undefined && survivors.some((a) => inEscapeReach(escape, a)) };
    }
  }
}

/** Damage breaks the hold of whoever is at the terminal: their three seconds start again. */
export function interruptReboot(objective: ZombieObjective, victim: number): ZombieObjective {
  return objective.phase === 'reboot' && objective.hold?.by === victim ? { phase: 'reboot', hold: null } : objective;
}

/**
 * Who wins the round this tick: a team, null when it counts for nobody, undefined while it goes on. A side with nobody
 * connected voids it. Otherwise the last survivor falling comes before the reboot, and the reboot before the clock.
 */
export function zombieOutcome(round: { survivors: number; zombiesConnected: number; won: boolean; timedOut: boolean }): number | null | undefined {
  if (round.zombiesConnected === 0) return null;
  if (round.survivors === 0) return ZOMBIE_TEAM;
  if (round.won) return SURVIVOR_TEAM;
  return round.timedOut ? ZOMBIE_TEAM : undefined;
}

/** How many of `players` are zombies when a round starts. One player alone is a survivor. */
export function zombieCount(players: number): number {
  return players < 2 ? 0 : Math.max(1, Math.floor(ZOMBIE_SHARE * players));
}

/**
 * The sides for a round, by player id. Bots become zombies before people do, so people fill the survivors first, and
 * whoever already is a zombie stays one, so a team only changes when the head count asks for it. The list order breaks ties.
 */
export function assignZombieSides(players: readonly { id: number; team: number; bot: boolean }[]): Map<number, number> {
  const rank = (p: { team: number; bot: boolean }): number => (p.bot ? 0 : 2) + (p.team === ZOMBIE_TEAM ? 0 : 1);
  const zombies = new Set(players.toSorted((a, b) => rank(a) - rank(b)).slice(0, zombieCount(players.length)).map((p) => p.id));
  return new Map(players.map((p) => [p.id, zombies.has(p.id) ? ZOMBIE_TEAM : SURVIVOR_TEAM]));
}

/** Whether a round puts this side back on its feet before the round ends: only the zombies of processo zumbi. */
export const respawnsInRound = (mode: string, team: number): boolean => mode === 'zumbi' && team === ZOMBIE_TEAM;

/** Whether a mode starts its players on the ground instead of in a glider over the map. */
export const spawnsOnFoot = (mode: string): boolean => mode === 'zumbi';

/** Only `becomeZombie` puts the hammer in the pistol's slot, so the packed state already tells both sides of the wire who is one. */
export const isZombieState = (s: { secondary: WeaponId }): boolean => s.secondary === WEAPON.HAMMER;

export function zombieSpeedMult(s: { secondary: WeaponId }): number {
  return isZombieState(s) ? ZOMBIE_SPEED_MULT : 1;
}

/** A claw comes slower than a swing of the hammer it is made with. */
export function zombieSwingMult(s: { secondary: WeaponId }): number {
  return isZombieState(s) ? ZOMBIE_SWING_MULT : 1;
}

/** Makes a standing player a zombie: the hammer in every slot, a zombie's health, no armour and nothing left of the infection. */
export function becomeZombie(s: PlayerState): void {
  s.health = ZOMBIE_HEALTH;
  s.armor = 0;
  s.primary = WEAPON.HAMMER;
  s.secondary = WEAPON.HAMMER;
  s.weapon = WEAPON.HAMMER;
  s.lastWeapon = WEAPON.HAMMER;
  s.mag.fill(0);
  s.reserve.fill(0);
  s.jam.fill(0);
  s.gold = false;
  s.shieldUp = false;
  s.reload = 0;
  s.zoom = 0;
  s.resumeZoom = 0;
  s.aiming = false;
  s.coughing = false;
  s.fallen = false;
}
