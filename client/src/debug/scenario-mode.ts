import { DEFUSE_MS, GAME_MODES, LUNCH_COLLEAGUES, MODE_LABEL, PLANT_MS, fuseMs, type BombPoint, type GameMode } from '@calindra-strike/shared';
import type { BombView } from '../game/bomb.ts';
import type { LaptopOverlayScene } from '../game/laptop/overlay.ts';
import type { ColleagueView } from '../game/lunch.ts';
import type { FlagView } from '../game/flags.ts';

/**
 * The explorer's game-mode row: which mode's objective stands in the scenery. Each mode has an entry in
 * `MODE_SCENE_HINT`, a `Record`, so a new mode fails the typecheck until the explorer says what it shows.
 */
export type ModePreview = 'none' | GameMode;

export const MODE_PREVIEW_CHOICES: readonly { v: ModePreview; label: string }[] = [
  { v: 'none', label: 'nenhum' },
  ...GAME_MODES.map((v) => ({ v, label: MODE_LABEL[v] })),
];

/** What each mode puts in the scenery, shown under the row. Modes with no objects of their own say so. */
export const MODE_SCENE_HINT: Record<GameMode, string> = {
  ffa: 'sem objetos de cena: só o placar e o HUD da partida',
  tdm: 'sem objetos de cena: só o placar e o HUD da partida',
  ctf: 'as duas mochilas nas suas bases',
  defuse: 'o laptop do bug no ponto da partida, com a tela da etapa escolhida',
  almoco: 'o restaurante da rodada marcado e colegas por perto (só em mapas com restaurantes)',
  carrapeta: 'a Carrapeta Dourada caída à frente; a aura do portador fica na linha aura',
  lms: 'sem objetos de cena: só o placar e o HUD da partida',
  gincana: 'sem objetos de cena: só o placar e o HUD da partida',
  zumbi: 'sem objetos de cena: o terminal e os alarmes já são do mapa',
};

/** The laptop of the defusion mode, stage by stage: at home, being planted, ticking, being defused, and fixed. */
export type LaptopStage = 'home' | 'planting' | 'planted' | 'defusing' | 'fixed';

export const LAPTOP_STAGE_CHOICES: readonly { v: LaptopStage; label: string }[] = [
  { v: 'home', label: 'guardado' },
  { v: 'planting', label: 'plantando' },
  { v: 'planted', label: 'plantado' },
  { v: 'defusing', label: 'desarmando' },
  { v: 'fixed', label: 'bug corrigido' },
];

/** How long one pass of a stage takes before it starts over, in ms (tuning value: long enough to read the screen). */
export const STAGE_LOOP_MS = 8000;
/** Any player id: the preview has no roster, the laptop only needs to tell who plants and who defuses. */
const PREVIEW_ACTOR_ID = 0;
/** Which team attacks in the preview (only the laptop's own row reads it). */
const PREVIEW_ATTACKERS = 0;

/** How far into the stage's loop `now` is, 0 to 1. */
export function stageFraction(now: number, loopMs = STAGE_LOOP_MS): number {
  return (((now % loopMs) + loopMs) % loopMs) / loopMs;
}

/** The bomb as the match would send it for this stage at `now`, so the laptop renderer draws it the same way. */
export function bombViewFor(stage: LaptopStage, spot: BombPoint, variant: number, now: number): BombView {
  const at = { ...spot, variant, attackers: PREVIEW_ATTACKERS, blackFriday: false, plantByAt: 0 };
  const left = 1 - stageFraction(now);
  if (stage === 'home') return { ...at, state: 'home' };
  if (stage === 'planting') return { ...at, state: 'planting', carrier: PREVIEW_ACTOR_ID, doneAt: now + left * PLANT_MS };
  const explodeAt = now + left * fuseMs(false);
  if (stage === 'planted') return { ...at, state: 'planted', siteLabel: 'A', explodeAt, defuser: -1, defuseDoneAt: 0 };
  const defuseDoneAt = stage === 'fixed' ? now : now + left * DEFUSE_MS;
  return { ...at, state: 'planted', siteLabel: 'A', explodeAt, defuser: PREVIEW_ACTOR_ID, defuseDoneAt };
}

/**
 * The laptop overlay the defuser sees over the view: the running defuse, then the finished screen of "bug corrigido".
 * Null in the other stages, as in the match.
 */
export function overlayFor(stage: LaptopStage, variant: number, now: number): LaptopOverlayScene | null {
  if (stage === 'defusing') return { variant, progress: stageFraction(now), timeMs: now };
  if (stage === 'fixed') return { variant, progress: 1, timeMs: now };
  return null;
}

/** Where the camera stands to look at a point head on: `distance` units toward +z, at `eyeHeight` over `point`'s floor, looking down -z (yaw 0). */
export function viewFacing(point: { x: number; y: number; z: number }, distance: number, eyeHeight: number): { x: number; y: number; z: number; yaw: number; pitch: number } {
  return { x: point.x, y: point.y + eyeHeight, z: point.z + distance, yaw: 0, pitch: 0 };
}

/** Both backpacks at their bases, as the snapshot shows them at the start of a round. */
export function homeFlags(bases: readonly BombPoint[]): FlagView[] {
  return bases.map((base, team) => ({ ...base, team, state: 'home' }));
}

/** Ring the colleagues stand on around the target, in units (tuning value: inside the seat radius so they read as queueing). */
const COLLEAGUE_RING_UNITS = 70;

/** The match's colleagues waiting around the restaurant, the first one already seated, all facing it (an avatar faces -z at yaw 0). */
export function colleaguesAround(place: { x: number; y: number; z: number }): ColleagueView[] {
  return LUNCH_COLLEAGUES.map((name, i) => {
    const angle = (i / LUNCH_COLLEAGUES.length) * Math.PI * 2;
    const x = place.x + Math.sin(angle) * COLLEAGUE_RING_UNITS;
    const z = place.z + Math.cos(angle) * COLLEAGUE_RING_UNITS;
    return { name, kind: i === 0 ? 'seated' : 'waiting', leader: -1, x, y: place.y, z, yaw: Math.atan2(x - place.x, z - place.z) };
  });
}
