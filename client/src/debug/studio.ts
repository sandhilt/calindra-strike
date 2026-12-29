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

/** The longest recording `record=` may ask for, in seconds: the file is held in memory until it is saved. */
export const MAX_RECORD_SECONDS = 600;

/** What a key press says besides its key. */
export interface KeyModifiers {
  repeat: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

/**
 * Whether a press may be a studio or time key: never a held key's repeat, nor a browser shortcut such as Ctrl+P. With the mouse
 * locked Ctrl flies the camera down, and the game holds every key, so a modifier no longer marks a shortcut.
 */
export function studioPress(press: KeyModifiers, locked: boolean): boolean {
  return !press.repeat && !press.metaKey && (locked || !(press.ctrlKey || press.altKey));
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
  /** `layers=1` keeps the laptop's screen and the aura's edge glow on a clean picture, for a shot of them. */
  layers: boolean;
  shake: boolean;
  tod: number | null;
  gun: StudioGun;
  /** The `weapon=` tag as written, so the explorer takes the viewer's weapon only when the URL names one. */
  weapon: string | null;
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
  const asked = Number(params.get('record')?.trim() || NaN);
  const record = Number.isFinite(asked) && asked > 0 ? Math.min(asked, MAX_RECORD_SECONDS) : null;
  const gun = params.get('gun');
  const start: StudioStart = {
    scene: false,
    keys,
    camSeconds: keys.length && camSeconds >= 0 ? camSeconds : null,
    play: keys.length > 0 && params.get('play') === '1',
    loop: params.get('loop') === '1',
    flow: params.get('flow') === '1',
    clean: params.get('hud') === '0',
    layers: params.get('layers') === '1',
    shake: params.get('shake') === '1',
    tod: parseTod(params.get('tod')),
    gun: gun === '1' ? 'show' : gun === '0' ? 'hide' : 'auto',
    weapon: params.get('weapon'),
    recordSeconds: record,
  };
  start.scene = params.get('scene') === '1' || keys.length > 0 || start.clean || start.shake || start.tod !== null || start.gun !== 'auto' || start.recordSeconds !== null;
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
  vest: boolean;
  gun: StudioGun;
  /** The gun's tag while one is on screen. */
  weapon: string | null;
  paused: boolean;
  /** The laptop's screen and the aura's glow stay on the clean picture. */
  layers: boolean;
  /** A speed above 1, which a shot's `slow` cannot carry: the video's frame would be longer than the viewer takes in one. */
  speed: number | null;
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
    vest: state.vest ? '1' : null,
    gun: state.gun === 'show' ? '1' : state.gun === 'hide' ? '0' : null,
    weapon: state.weapon,
    pause: state.paused ? '1' : null,
    layers: state.layers ? '1' : null,
    speed: state.speed === null ? null : String(state.speed),
  };
  for (const [key, value] of Object.entries(optional)) if (value !== null) params.set(key, value);
  return params.toString();
}

/** The whole URL query that brings the camera path back, for a harness or a note. */
export function pathQuery(keys: readonly CameraKey[], flow: boolean, loop: boolean): string {
  const params = [`cam=${formatCamParam(keys)}`, ...(flow ? ['flow=1'] : []), ...(loop ? ['loop=1'] : [])];
  return params.join('&');
}
