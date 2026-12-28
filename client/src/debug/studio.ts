import { ACTION_IDS, effectiveBindings, type Bindings } from '../game/bindings.ts';
import { DAY_CYCLE_MS, DAY_SLOT_MS, DAY_TRANSITION_MS, type DayPhase } from '@calindra-strike/shared';
import { formatCamParam, parseCamParam, type CameraKey } from './camera-path.ts';
import { clampSpeed, type SceneClock } from './scene-clock.ts';

/** **tremer a câmera**: how far the camera goes to each side in units, and how many times a second (tuning values). */
export const SHAKE_UNITS = 0.2;
export const SHAKE_HZ = 3;

/** How far the camera stands off its line at this moment of the shake, in units along its right. */
export function shakeOffset(seconds: number): number {
  return SHAKE_UNITS * Math.sin(2 * Math.PI * SHAKE_HZ * seconds);
}

export const SPEED_PRESETS: readonly number[] = [0.05, 0.1, 0.25, 0.5, 1, 1.5, 2];

/** The time keys of the debug views, which work with the panel hidden. */
export const TIME_KEYS = { pause: 'KeyP', step: 'Period', slower: 'BracketLeft', faster: 'BracketRight' } as const;

/** Applies a time key to the clock and says whether it was one. */
export function timeKey(clock: SceneClock, code: string): boolean {
  if (code === TIME_KEYS.pause) clock.paused = !clock.paused;
  else if (code === TIME_KEYS.step) clock.step();
  else if (code === TIME_KEYS.slower) clock.setSpeed(SPEED_PRESETS.findLast((s) => s < clock.speed) ?? SPEED_PRESETS[0]);
  else if (code === TIME_KEYS.faster) clock.setSpeed(SPEED_PRESETS.find((s) => s > clock.speed) ?? clock.speed);
  else return false;
  return true;
}

/** A key the player bound to a game action stays the game's: the studio's keys give way to it. */
export function boundToGame(bindings: Bindings, code: string): boolean {
  return ACTION_IDS.some((id) => effectiveBindings(bindings, id).includes(code));
}

/** A key pressed in a text field or a number box is text, not a command. */
export function typingIn(target: unknown): boolean {
  const element = target as { tagName?: string; type?: string } | null;
  return element?.tagName === 'TEXTAREA' || (element?.tagName === 'INPUT' && element.type !== 'checkbox' && element.type !== 'range');
}

/** The first-person gun over the studio's picture: as the explorer's rows say, always or never. */
export type StudioGun = 'auto' | 'show' | 'hide';

export const DAY_CYCLE_SECONDS = DAY_CYCLE_MS / 1000;

/** The second of the day cycle in the middle of a phase's steady light. */
export function phaseSeconds(phase: DayPhase): number {
  const before: Record<DayPhase, number> = { day: 0, afternoon: DAY_SLOT_MS.day, night: DAY_SLOT_MS.day + DAY_SLOT_MS.afternoon };
  return (before[phase] + (DAY_SLOT_MS[phase] - DAY_TRANSITION_MS) / 2) / 1000;
}

/** `tod=` on the URL: a phase by name, or a second of the day cycle. Null keeps the map's daylight. */
export function parseTod(text: string | null): number | null {
  if (text === 'day' || text === 'afternoon' || text === 'night') return phaseSeconds(text);
  const value = Number(text?.trim() || NaN);
  return Number.isFinite(value) && value >= 0 ? value % DAY_CYCLE_SECONDS : null;
}

/** What the viewer URL sets on the clock, in every debug view. */
export interface ClockStart {
  speed: number;
  paused: boolean;
  /** Scene seconds after which the clock pauses (`at=2`), or null. */
  at: number | null;
}

/** What the viewer URL sets on the explorer's studio rows. */
export interface StudioStart {
  /** `scene=1` opens the scenario explorer on its own; any other studio parameter does too. */
  scene: boolean;
  /** The camera path (`cam=`), the second to hold it at (`camt=`), and whether it plays (`play=1`), loops and flows. */
  keys: CameraKey[];
  camSeconds: number | null;
  play: boolean;
  loop: boolean;
  flow: boolean;
  /** `hud=0` hides the panel and the HUD. */
  clean: boolean;
  shake: boolean;
  tod: number | null;
  gun: StudioGun;
  /** `record=5` records that many seconds of the canvas and saves them. */
  recordSeconds: number | null;
}

export function parseClock(params: URLSearchParams): ClockStart {
  const speed = Number(params.get('speed')?.trim() || NaN);
  const at = Number(params.get('at')?.trim() || NaN);
  return { speed: Number.isFinite(speed) ? clampSpeed(speed) : 1, paused: params.get('pause') === '1', at: at >= 0 ? at : null };
}

export function parseStudio(params: URLSearchParams): StudioStart {
  const keys = parseCamParam(params.get('cam'));
  const camSeconds = Number(params.get('camt')?.trim() || NaN);
  const record = Number(params.get('record')?.trim() || NaN);
  const gun = params.get('gun');
  const start: StudioStart = {
    scene: false,
    keys,
    camSeconds: keys.length && camSeconds >= 0 ? camSeconds : null,
    play: keys.length > 0 && params.get('play') === '1',
    loop: params.get('loop') === '1',
    flow: params.get('flow') === '1',
    clean: params.get('hud') === '0',
    shake: params.get('shake') === '1',
    tod: parseTod(params.get('tod')),
    gun: gun === '1' ? 'show' : gun === '0' ? 'hide' : 'auto',
    recordSeconds: record > 0 ? record : null,
  };
  start.scene = params.get('scene') === '1' || keys.length > 0 || start.clean || start.shake || start.tod !== null || start.recordSeconds !== null;
  return start;
}

/** The scene the explorer shows, as far as a video shot has to set it up again. */
export interface SceneState {
  map: string;
  /** A forced climate and a held eclipse, or null for the clock's. */
  weather: string | null;
  eclipse: string | null;
  tod: number | null;
  gameMode: string | null;
  laptop: string | null;
  story: number | null;
  aura: string | null;
  carry: string | null;
  walk: boolean;
  gun: StudioGun;
  paused: boolean;
}

/** The query of a viewer URL that opens the explorer on this scene with the panel hidden, for a shot's `viewer`. */
export function viewerQuery(state: SceneState): string {
  const params = new URLSearchParams({ scene: '1', map: state.map, hud: '0' });
  const optional: Record<string, string | null> = {
    weather: state.weather,
    eclipse: state.eclipse,
    tod: state.tod === null ? null : String(Math.round(state.tod * 100) / 100),
    mode: state.gameMode,
    laptop: state.gameMode === 'defuse' ? state.laptop : null,
    story: state.gameMode === 'defuse' || state.carry === 'laptop' ? String(state.story ?? 0) : null,
    aura: state.aura,
    carry: state.carry,
    walk: state.walk ? '1' : null,
    gun: state.gun === 'show' ? '1' : state.gun === 'hide' ? '0' : null,
    pause: state.paused ? '1' : null,
  };
  for (const [key, value] of Object.entries(optional)) if (value !== null) params.set(key, value);
  return params.toString();
}

/** The whole URL query that brings the camera path back, for a harness or a note. */
export function pathQuery(keys: readonly CameraKey[], flow: boolean, loop: boolean): string {
  const params = [`cam=${formatCamParam(keys)}`, ...(flow ? ['flow=1'] : []), ...(loop ? ['loop=1'] : [])];
  return params.join('&');
}
