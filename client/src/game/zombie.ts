import {
  SURVIVOR_TEAM, ZOMBIE_REBOOT_HOLD_TICKS, TICK_MS, ZOMBIE_TEAM, ZOMBIE_TSUNAMI_RETURN_MS, zombieDayCycle, type DayCycle, type MoonPhase, type ZombieSnapshot,
} from '@calindra-strike/shared';
import { TSUNAMI_NAME } from './alarm.ts';
import type { BombRole } from './bomb.ts';

/** How long one uninterrupted hold at the terminal takes (ms), the length the progress bar fills over. */
export const REBOOT_HOLD_MS = ZOMBIE_REBOOT_HOLD_TICKS * TICK_MS;

const seconds = (ms: number): number => Math.max(0, Math.ceil(ms / 1000));

/**
 * A zombie's name on the tag over its head and on the Tab board, as the process table shows a dead process still listed.
 * Text only: the wire name, the chat and the kill feed keep the plain name.
 */
export function zombieName(name: string, zombie: boolean): string {
  return zombie ? `${name} <defunct>` : name;
}

/** What the viewer is doing in zombie process, as the badge over the HUD: null outside the mode or while no round plays. */
export function zombieRole(round: ZombieSnapshot | null, team: number): BombRole | null {
  if (!round) return null;
  if (team === ZOMBIE_TEAM) {
    return { side: 'attack', label: 'Fork Bomb', goal: 'Infecte todos antes do reinício' };
  }
  if (team !== SURVIVOR_TEAM) return null;
  const goal = round.phase === 'calm' ? 'Fique atento'
    : round.phase === 'survive' ? 'Sobreviva até o terminal abrir'
      : round.phase === 'reboot' ? 'Reinicie o sistema no terminal'
        : 'Vá até o ponto de saída';
  return { side: 'defend', label: 'Task Manager Force', goal };
}

/**
 * The status line over the HUD: the phase, its clock and who is at the terminal. Null while no round plays. The calm
 * shows no clock, because nothing is set to count down to yet.
 */
export function zombieStatus(round: ZombieSnapshot | null, now: number, viewerId: number, nameOf: (id: number) => string, useKey: string): string | null {
  if (!round) return null;
  if (round.phase === 'calm') return round.coughing ? 'Alguém está tossindo' : 'Tudo calmo por aqui';
  if (round.phase === 'survive') return `Terminal trancado · abre em ${seconds(round.until - now)} s`;
  if (round.phase === 'escape') return 'Sistema reiniciado · corra para a saída';
  const left = `${seconds(round.until - now)} s`;
  if (!round.reboot) return `Terminal aberto · segure ${useKey} nele para sudo reboot · ${left}`;
  const who = round.reboot.by === viewerId ? 'Você reinicia' : `${nameOf(round.reboot.by)} reinicia`;
  return `${who} o sistema · ${left}`;
}

/** The status line while a Tsunami de Zumbis is on its way or running, which stands over the round's own; null with none. */
export function tsunamiStatus(round: ZombieSnapshot | null, now: number): string | null {
  const wave = round?.tsunami;
  if (!wave || now >= wave.until) return null;
  return now < wave.hitsAt ? `${TSUNAMI_NAME} · chega em ${seconds(wave.hitsAt - now)} s` : `${TSUNAMI_NAME} · acaba em ${seconds(wave.until - now)} s`;
}

/**
 * A dead zombie's countdown once a wave hits: the server brings the ones already down back early, so the time they were
 * told at their death is too long. `sinceDeathMs` tells them from those who died during the wave, whose time is right.
 */
export function zombieRespawnLeft(leftMs: number, round: ZombieSnapshot | null, sinceDeathMs: number, now: number): number {
  const wave = round?.tsunami;
  if (!wave || now < wave.hitsAt || now - sinceDeathMs >= wave.hitsAt) return leftMs;
  return Math.min(leftMs, Math.max(0, wave.hitsAt + ZOMBIE_TSUNAMI_RETURN_MS - now));
}

/** How far the hold at the terminal has come, 0 to 1, or -1 when nobody holds it. */
export function rebootProgress(round: ZombieSnapshot | null, now: number): number {
  if (!round?.reboot) return -1;
  const left = Math.min(REBOOT_HOLD_MS, Math.max(0, round.reboot.doneAt - now));
  return 1 - left / REBOOT_HOLD_MS;
}

/** The sign of a sensed survivor weakens over this distance and stops there, never going out (units and opacity, tuning). */
export const SENSE_FADE_UNITS = 1400;
const SENSE_FADE_FAR = 0.45;

/** How strong the sign of a sensed survivor shows: full up close, down to `SENSE_FADE_FAR` from `SENSE_FADE_UNITS` on. */
export function senseFade(distanceUnits: number): number {
  return 1 - (1 - SENSE_FADE_FAR) * Math.min(1, distanceUnits / SENSE_FADE_UNITS);
}

/** The viewer's own infection, as the meter under the crosshair shows it. */
export interface InfectionHud {
  /** 0 to 100. */
  readonly percent: number;
  readonly stage: 'meter' | 'cough' | 'fallen';
  readonly label: string;
}

/**
 * The viewer's own meter: null for a clean one, so the bar only appears once a claw has landed. `inf` is the snapshot
 * field ([percent, until]); the stage comes from the player's own state, which the server packs with it.
 */
export function infectionHud(inf: readonly [number, number] | undefined, now: number, me: { readonly coughing: boolean; readonly fallen: boolean }): InfectionHud | null {
  if (!inf) return null;
  const [percent, until] = inf;
  if (me.fallen) return { percent: 100, stage: 'fallen', label: `caído · vira zumbi em ${seconds(until - now)} s` };
  if (me.coughing) return { percent: 100, stage: 'cough', label: `tossindo · você cai em ${seconds(until - now)} s` };
  if (percent <= 0) return null;
  return { percent, stage: 'meter', label: `fork() em ${Math.round(percent)}% (infecção)` };
}

/**
 * The sky of a zombie process round: the day wears down to night from the first rise (`zombieDayCycle`), with no
 * eclipse and this full moon, since the server draws no eclipse in this mode.
 */
export const ZOMBIE_MOON: MoonPhase = 'full';

export function zombieSkyCycle(round: ZombieSnapshot, now: number): DayCycle {
  return zombieDayCycle(round.dusk ?? null, now);
}

/** What the player is standing at in zombie process, as the client reads it from its own copy of the map. */
export interface ZombieReach {
  readonly alive: boolean;
  readonly zombie: boolean;
  readonly fallen: boolean;
  /** The first ill: the cough roots them where they stand (`rooted` in the player's own state). */
  readonly rooted: boolean;
  readonly round: ZombieSnapshot | null;
  /** The viewer stands within reach of the reboot terminal. */
  readonly atTerminal: boolean;
  /** The antidote cabinet in reach and whether it holds a dose; `at` is -1 when none is in reach. */
  readonly antidote: { readonly at: number; readonly ready: boolean; readonly inMs: number };
  /** The viewer's own meter, 0 to 100. */
  readonly percent: number;
  readonly useKey: string;
}

/**
 * The line over the ammo telling the player what USE does where they stand: the terminal first, then the cabinet. Null
 * when USE does nothing there. A zombie is told nothing: it works neither.
 */
export function zombiePrompt(reach: ZombieReach): string | null {
  if (!reach.round || !reach.alive || reach.zombie || reach.fallen) return null;
  if (reach.rooted) return 'Você está tossindo e não consegue sair do lugar';
  if (reach.atTerminal) {
    if (reach.round.phase === 'survive') return 'Terminal trancado · aguarde o alarme';
    if (reach.round.phase === 'reboot') return `segura ${reach.useKey} · sudo reboot`;
  }
  if (reach.antidote.at < 0) return null;
  if (!reach.antidote.ready) return `wait() (antídoto) em preparo · ${seconds(reach.antidote.inMs)} s`;
  if (reach.percent >= 100) return 'wait() (antídoto) não cura mais: a infecção fechou';
  if (reach.percent <= 0) return 'wait() pronto · nada a curar';
  return `${reach.useKey} · chama o wait() (antídoto)`;
}
