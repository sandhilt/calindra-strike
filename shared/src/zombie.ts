import {
  TICK_MS, ZOMBIE_CALM_TICKS, ZOMBIE_ESCAPE_HEALTH, ZOMBIE_ESCAPE_REACH_UNITS, ZOMBIE_ESCAPE_RESPAWN_TICKS, ZOMBIE_ESCAPE_ROUND_MS, ZOMBIE_ESCAPE_SHARE,
  ZOMBIE_HEALTH, ZOMBIE_REBOOT_HOLD_TICKS, ZOMBIE_REBOOT_MS, ZOMBIE_RESPAWN_TICKS, ZOMBIE_SHARE, ZOMBIE_SURVIVE_MS, ZOMBIE_SWING_MULT,
  ZOMBIE_SPEED_MULT, ZOMBIE_TERMINAL_HEIGHT_UNITS, ZOMBIE_TERMINAL_REACH_UNITS,
} from './constants.ts';
import type { Vec3 } from './math.ts';
import type { PlayerState } from './sim.ts';
import { WEAPON, type WeaponId } from './weapons.ts';

/** The two sides of zombie process: Task Manager Force and Fork Bomb. */
export const SURVIVOR_TEAM = 0;
export const ZOMBIE_TEAM = 1;

/** What a zombie reads of another player to tell whether they are still healthy. */
export interface PreySigns { readonly team: number; readonly alive: boolean; readonly coughing: boolean; readonly fallen: boolean }

/** A survivor the infection has not closed on: standing and not coughing. Every zombie, person or bot, knows where these are, through walls and at any distance. */
export const isHealthyPrey = (p: PreySigns): boolean => p.team === SURVIVOR_TEAM && p.alive && !p.coughing && !p.fallen;

/** The siren: a round starts, the terminal unlocks, or a Tsunami de Zumbis is on its way. */
export interface AlarmEvent { k: 'alarm'; what: 'round' | 'reboot' | 'tsunami' }

/**
 * What the survivors must do now: hold out until the terminal unlocks, reboot it, then board at the escape point on a map
 * that has one. `hold` is the reboot under way.
 */
export type ZombieObjective =
  | { phase: 'calm'; illAtTick: number; ill: number | null }
  | { phase: 'survive'; unlocksAtTick: number }
  | { phase: 'reboot'; hold: RebootHold | null }
  | { phase: 'escape' };
export interface RebootHold { by: number; doneAtTick: number }

/** `until`: the unlock, then the round deadline, in server ms. During calm it is 0. */
export interface ZombieSnapshot {
  phase: ZombieObjective['phase'];
  until: number;
  coughing?: true;
  /** Server ms the first zombie rose, when dusk began (`zombieDayCycle`). Absent while the day lasts. */
  dusk?: number;
  reboot?: { by: number; doneAt: number };
  /** A Tsunami de Zumbis on its way or running: when the wave hits and when it ends, in server ms. */
  tsunami?: { hitsAt: number; until: number };
}

/** `byAir`: the round is won when the helicopter takes off, not by reaching the escape point. */
export interface ZombiePlaces { terminal: Vec3; escape?: Vec3; byAir?: boolean }
/** A survivor who can act: alive and not fallen. */
export interface SurvivorActor extends Vec3 { id: number; using: boolean; onGround: boolean }

export function startZombieObjective(tick: number): ZombieObjective {
  return { phase: 'calm', illAtTick: tick + ZOMBIE_CALM_TICKS, ill: null };
}

export function riseZombieObjective(tick: number): ZombieObjective {
  return { phase: 'survive', unlocksAtTick: tick + Math.round(ZOMBIE_SURVIVE_MS / TICK_MS) };
}

/** Server ms at which the round runs out, measured from the first rise. */
export function zombieRoundEnd(riseAt: number, escape: Vec3 | undefined): number {
  return riseAt + (escape ? ZOMBIE_ESCAPE_ROUND_MS : ZOMBIE_SURVIVE_MS + ZOMBIE_REBOOT_MS);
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
    case 'calm':
      return { objective, won: false };
    case 'survive':
      return { objective: tick >= objective.unlocksAtTick ? { phase: 'reboot', hold: null } : objective, won: false };
    case 'reboot': {
      const hold = stepHold(objective.hold, places.terminal, survivors, tick);
      if (!hold || tick < hold.doneAtTick) return { objective: { phase: 'reboot', hold }, won: false };
      return places.escape ? { objective: { phase: 'escape' }, won: false } : { objective: { phase: 'reboot', hold }, won: true };
    }
    case 'escape': {
      const { escape, byAir } = places;
      return { objective, won: escape !== undefined && !byAir && survivors.some((a) => inEscapeReach(escape, a)) };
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
export function zombieOutcome(round: { phase: ZombieObjective['phase']; survivors: number; zombiesConnected: number; won: boolean; timedOut: boolean }): number | null | undefined {
  if (round.phase === 'calm') return undefined;
  if (round.zombiesConnected === 0) return null;
  if (round.survivors === 0) return ZOMBIE_TEAM;
  if (round.won) return SURVIVOR_TEAM;
  return round.timedOut ? ZOMBIE_TEAM : undefined;
}

/** How hard the horde of a map is. */
export interface HordeRules {
  /** Share of the round roster to seed with zombies. */
  readonly share: number;
  readonly health: number;
  readonly respawnTicks: number;
}

const TERMINAL_HORDE: HordeRules = { share: ZOMBIE_SHARE, health: ZOMBIE_HEALTH, respawnTicks: ZOMBIE_RESPAWN_TICKS };
const ESCAPE_HORDE: HordeRules = { share: ZOMBIE_ESCAPE_SHARE, health: ZOMBIE_ESCAPE_HEALTH, respawnTicks: ZOMBIE_ESCAPE_RESPAWN_TICKS };

export function hordeRules(map: { readonly escape?: unknown }): HordeRules {
  return map.escape ? ESCAPE_HORDE : TERMINAL_HORDE;
}

/** The target number of seeded zombies. One player alone is a survivor. */
export function zombieCount(players: number, horde: HordeRules): number {
  return players < 2 ? 0 : Math.max(1, Math.floor(horde.share * players));
}

export function drawFirstIll<T>(standing: readonly T[], random: () => number): T | undefined {
  return standing.length ? standing[Math.floor(random() * standing.length)] : undefined;
}

/** Leave one place for the first ill. Only bots may fill the rest of the horde. */
export function drawZombieHorde(players: readonly { id: number; bot: boolean }[], horde: HordeRules, random: () => number): number[] {
  const bots = players.filter((p) => p.bot);
  const count = Math.min(bots.length, Math.max(0, zombieCount(players.length, horde) - 1));
  return Array.from({ length: count }, () => bots.splice(Math.floor(random() * bots.length), 1)[0].id);
}

/** Whether a round puts this side back on its feet before the round ends: only the zombies of zombie process. */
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
export function becomeZombie(s: PlayerState, horde: HordeRules = TERMINAL_HORDE): void {
  s.health = horde.health;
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
  s.rooted = false;
  s.fallen = false;
}
