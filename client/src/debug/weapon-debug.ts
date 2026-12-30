import { parseDoors, type DoorsChoice } from './scenario-doors.ts';
import { parseEscape, type EscapeChoice } from './scenario-escape.ts';
import { parseHazard, type HazardPick } from './scenario-hazards.ts';
import { parseReward, parseSandbox, type RewardPick } from './scenario-rewards.ts';
import { specimenIndex } from '@calindra-strike/shared';
import { CORPSE_LIFE_SECONDS } from '../game/render/corpse-fall.ts';
import type { AuraMode } from './scenario-aura.ts';
import { parseBurn, type BurnMoment } from './scenario-burn.ts';
import { parseEruption, parseFloodAt, type EruptionChoice } from './scenario-eruption.ts';
import { PLAYER_COLORS, SPRINT_SPEED_MULT, STANCE, WEAPON, WEAPONS, jams, reloadTotalTicks, weaponDef, type WeaponDef, type WeaponId } from '@calindra-strike/shared';
import { type ScopeOverlay, scopeOverlay } from '../game/render/ads-view.ts';
import type { WeaponSkin } from '../game/render/weapons3d.ts';
import type { ViewPose } from '../game/render/viewmodel.ts';
import { WEATHER_IDS, type WeatherId } from '@calindra-strike/shared';
import { GAME_MODES, type GameMode } from '@calindra-strike/shared';
import { type EclipseChoice, type ExplorerStart } from './climate.ts';
import { parseClock, parseStudio, type ClockStart, type StudioStart } from './studio.ts';
import type { InspectView } from './model-inspect.ts';
import { parseOutfitSheet, type OutfitSheetStart } from './outfit-sheet.ts';
import { LAPTOP_STAGE_CHOICES, type LaptopStage } from './scenario-mode.ts';
import { parseCarrying, parseSpectate, type Carrying, type SpectateChoice } from './scenario-spectate.ts';

export interface ViewerRequest {
  weapon: WeaponId;
  skin: WeaponSkin;
  /** How full the magazine is, 0 to 1 (`ammo=0.5`), so the ammo indicator on the gun can be checked at each level. Full by default. */
  ammo: number;
  aim: boolean;
  /** Holds the run pose (`run=1`), the viewer's **correndo** row, so a sprint pose can be checked still. */
  run: boolean;
  reload: number | null;
  /** Holds the jammed pose (`jam=1`); a gun that cannot jam ignores it. */
  jam: boolean;
  /** Carries the shield in the other hand while the gun on show is in hand (`shield=1`), the viewer's **escudo** row. The shield itself and the two-gun Corvos ignore it. */
  shield: boolean;
  /** Opens the scenario explorer on the Forja in this climate (`weather=storm`); null keeps the weapon viewer. */
  weather: WeatherId | null;
  /** With a climate, holds the lightning flash at its peak (`flash=1`) for a still picture. */
  flash: boolean;
  /** Every door of the map open, shut or without power (`doors=`), in the scenario explorer. */
  doors: DoorsChoice | null;
  /** One moment of the base's escape held on the map (`escape=`), in the scenario explorer. */
  escape: EscapeChoice | null;
  /** One hazard of the base held at its height (`hazard=`), in the scenario explorer. */
  hazard: HazardPick | null;
  reward: RewardPick | null;
  /** The tank's creature for `reward=` (`creature=<index>`, the first when missing or unknown). */
  specimen: number;
  /** Opens the scenario explorer with a held eclipse in the sky (`eclipse=solar` or `eclipse=lunar`); null keeps the clock's sky. */
  eclipse: EclipseChoice | null;
  /** Opens the scenario explorer with this game mode's objective in the scene (`mode=defuse`); null keeps the weapon viewer. */
  gameMode: GameMode | null;
  /** With `mode=almoco` (or `lunch`), the restaurant to mark (`restaurant=2`, an index into the map's restaurants); null is the first one. */
  restaurant: number | null;
  /** Opens the hora de almoçar walk in (`lunch=arrival`): the colleagues come in from the far side and sit down one by one. Implies the lunch mode. */
  lunch: 'arrival' | null;
  /** Opens the explorer on the Vulcão's eruption (`eruption=cycle`, `warning`, `rising`, `flood` or `after`); null keeps the scene calm. */
  eruption: EruptionChoice | null;
  /** The flood second the `flood` still holds at (`floodAt=`), or null for the flood's own timing. */
  floodAt: number | null;
  /** With `mode=defuse`, the laptop's stage (`laptop=defusing`), and its story (`story=2`, an index). */
  laptop: LaptopStage | null;
  story: number | null;
  /** Opens the scenario explorer with a spectator camera (`spectate=chase`), what the stand-in carries (`carry=laptop`) and whether it walks (`walk=1`). */
  spectate: SpectateChoice | null;
  carry: Carrying | null;
  walk: boolean;
  /** The stand-in wears the vest (`vest=1`). */
  vest: boolean;
  aura: AuraMode | null;
  /** A stand-in on fire at one moment of a burn (`burn=prone`, `scenario-burn.ts`). */
  burn: BurnMoment | null;
  fall: number | null;
  /** With a mode, the map to open it on (`map=shopping`, an id). */
  map: string | null;
  /** The control panel shows unless `panel=0`, so a still of the gun can be taken without it. */
  panel: boolean;
  /** `fps=1` or `fps=0` sets the frame-time box at start; null keeps its default. */
  fps: boolean | null;
  /** The player colour, an index into `PLAYER_COLORS` (`color=3`), in place of the settings'; null keeps the settings'. */
  color: number | null;
  /** Opens the **modelo 3D** inspector on the weapon (`inspect=1`), from one of its fixed views (`view=left`). */
  inspect: boolean;
  /** With the inspector, starts with the gun animating (`animate=1`, the inspector's **animar** row), so a harness can hold a reload or a jam on it. */
  animate: boolean;
  /** With the animated inspector, starts with the gloves and sleeves on (`hands=1`, its **mãos** row), to look at what the hands do. */
  hands: boolean;
  view: InspectView | null;
  /** Opens the **trajes** view (`outfits=1`, `parseOutfitSheet`); null keeps the others. */
  outfits: OutfitSheetStart | null;
  /** The scene clock (`speed=0.25`, `pause=1`, `at=2`), in all three views. */
  clock: ClockStart;
  /** The explorer's studio (`scene=1`, `cam=`, `camt=`, `play=1`, `tod=night`, `hud=0`, `shake=1`, `gun=0`, `record=5`). */
  studio: StudioStart;
}

/** Where the scenario explorer opens for a viewer request: the Forja and its climate, or a game mode's objective, when the URL names one. */
/** Whether the viewer URL asks for the scenario explorer: a climate, a game mode, a spectator camera or something carried. */
export function opensScenario(request: ViewerRequest | null | undefined): boolean {
  // The **trajes** view has its own `vest=1`, which alone would open the explorer.
  return !!request && request.outfits === null && (request.weather !== null || request.eclipse !== null || request.gameMode !== null || request.lunch !== null || request.spectate !== null || request.carry !== null || request.vest || request.aura !== null || request.burn !== null || request.fall !== null || request.eruption !== null || request.doors !== null || request.escape !== null || request.hazard !== null || request.reward !== null || request.studio.scene);
}

export function scenarioStartOf(request: ViewerRequest | null | undefined): ExplorerStart {
  if (!request) return {};
  const mode: GameMode | null = request.lunch ? 'almoco' : request.gameMode;
  const climate: ExplorerStart = request.weather
    ? { map: request.map ?? 'forja', climate: request.weather, flash: request.flash }
    : {};
  const objective: ExplorerStart = mode
    ? {
      map: climate.map ?? request.map ?? undefined,
      mode,
      laptop: request.laptop ?? undefined,
      story: request.story ?? undefined,
      ...(request.restaurant !== null ? { restaurant: request.restaurant } : {}),
      ...(request.lunch !== null ? { lunch: request.lunch } : {}),
    }
    : {};
  const studio: ExplorerStart = request.studio.scene
    ? { ...(request.map ? { map: request.map } : {}), ...(request.studio.weapon === null ? {} : { weapon: request.weapon }) }
    : {};
  const scene: ExplorerStart = { ...studio, ...climate, ...objective };
  const base: ExplorerStart = request.eclipse ? { ...scene, eclipse: request.eclipse } : scene;
  const standIn: ExplorerStart = request.spectate !== null || request.carry !== null || request.vest
    ? { map: base.map ?? request.map ?? undefined, spectate: request.spectate ?? undefined, carry: request.carry ?? undefined, walking: request.walk }
    : {};
  if (request.aura !== null) standIn.aura = request.aura;
  if (request.burn !== null) standIn.burn = request.burn;
  if (request.fall !== null) standIn.fall = request.fall;
  if (request.vest) standIn.vest = true;
  if (request.aura !== null || request.burn !== null || request.fall !== null || request.vest) standIn.map = base.map ?? request.map ?? undefined;
  const eruption: ExplorerStart = request.eruption
    ? { map: request.map ?? 'forja-vulcao', eruption: request.eruption, ...(request.floodAt === null ? {} : { floodAt: request.floodAt }) }
    : {};
  const doors: ExplorerStart = request.doors ? { map: request.map ?? 'base', doors: request.doors } : {};
  const escape: ExplorerStart = request.escape ? { map: request.map ?? 'base', escape: request.escape } : {};
  const hazard: ExplorerStart = request.hazard ? { map: request.map ?? 'base', hazard: request.hazard } : {};
  const reward: ExplorerStart = request.reward ? { map: request.map ?? 'base', reward: request.reward, specimen: request.specimen } : {};
  return { ...base, ...standIn, ...eruption, ...doors, ...escape, ...hazard, ...reward };
}

export function parseGameMode(tag: string | null): GameMode | null {
  return GAME_MODES.find((mode) => mode === tag) ?? null;
}

export function parseLaptopStage(tag: string | null): LaptopStage | null {
  return LAPTOP_STAGE_CHOICES.find((choice) => choice.v === tag)?.v ?? null;
}

/** An index from the URL: a whole number from zero, or null. */
export function parseIndex(tag: string | null): number | null {
  const value = Number(tag?.trim() || NaN);
  return Number.isInteger(value) && value >= 0 ? value : null;
}

export function parseStory(tag: string | null): number | null {
  return parseIndex(tag);
}

export function parseLunch(tag: string | null): 'arrival' | null {
  return tag === 'arrival' ? 'arrival' : null;
}

export function parseWeather(tag: string | null): WeatherId | null {
  return WEATHER_IDS.find((id) => id === tag) ?? null;
}

export function parseEclipse(tag: string | null): EclipseChoice | null {
  return tag === 'solar' || tag === 'lunar' ? tag : null;
}

export const DEFAULT_VIEWER_WEAPON = WEAPON.MGL;

const normalizeTag = (tag: string): string => tag.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function weaponByTag(tag: string): WeaponId | undefined {
  const wanted = normalizeTag(tag);
  return WEAPONS.find((def) => normalizeTag(def.tag) === wanted)?.id;
}

export function viewerRequest(search: string): ViewerRequest | null {
  const params = new URLSearchParams(search);
  if (!params.has('viewer')) return null;

  const reload = Number(params.get('reload')?.trim() || NaN);
  const fall = Number(params.get('fall')?.trim() || NaN);
  const aura = params.get('aura');
  const ammo = Number(params.get('ammo')?.trim() || NaN);
  const weapon = weaponByTag(params.get('weapon') ?? '') ?? DEFAULT_VIEWER_WEAPON;
  return {
    weapon,
    skin: params.get('skin') === 'carrapeta' ? 'carrapeta' : 'standard',
    ammo: Number.isFinite(ammo) ? Math.min(1, Math.max(0, ammo)) : 1,
    aim: params.get('aim') === '1',
    run: params.get('run') === '1',
    reload: Number.isFinite(reload) ? Math.min(1, Math.max(0, reload)) : null,
    jam: params.get('jam') === '1' && jams(weaponDef(weapon)),
    shield: params.get('shield') === '1',
    weather: parseWeather(params.get('weather')),
    eclipse: parseEclipse(params.get('eclipse')),
    flash: params.get('flash') === '1',
    doors: parseDoors(params.get('doors')),
    escape: parseEscape(params.get('escape')),
    hazard: parseHazard(params.get('hazard')),
    reward: parseReward(params.get('reward')) ?? parseSandbox(params.get('sandbox')),
    specimen: specimenIndex(Number(params.get('creature') ?? 0)),
    gameMode: parseGameMode(params.get('mode')),
    laptop: parseLaptopStage(params.get('laptop')),
    story: parseStory(params.get('story')),
    restaurant: parseIndex(params.get('restaurant')),
    lunch: parseLunch(params.get('lunch')),
    eruption: parseEruption(params.get('eruption')),
    floodAt: parseFloodAt(params.get('floodAt')),
    spectate: parseSpectate(params.get('spectate')),
    burn: parseBurn(params.get('burn')),
    carry: parseCarrying(params.get('carry')),
    walk: params.get('walk') === '1',
    vest: params.get('vest') === '1',
    aura: aura === 'gold' || aura === 'frenzy' ? aura : null,
    fall: fall >= 0 && fall < CORPSE_LIFE_SECONDS ? fall : null,
    map: params.get('map'),
    panel: params.get('panel') !== '0',
    fps: params.get('fps') === null ? null : params.get('fps') === '1',
    color: parseColor(params.get('color')),
    inspect: params.get('inspect') === '1',
    animate: params.get('animate') === '1',
    hands: params.get('hands') === '1',
    view: parseInspectView(params.get('view')),
    outfits: parseOutfitSheet(params),
    clock: parseClock(params),
    studio: parseStudio(params),
  };
}

/** The magazine the viewer shows at a fraction of full: rounds left, and what it holds when full. */
export function ammoRounds(def: WeaponDef, fraction: number): { mag: number; capacity: number } {
  return { mag: Math.round(fraction * def.mag), capacity: def.mag };
}

/** A player colour by its index, or null when the value is missing or not one of `PLAYER_COLORS`. */
export function parseColor(value: string | null): number | null {
  if (!value?.trim()) return null;
  const index = Number(value);
  return Number.isInteger(index) && index >= 0 && index < PLAYER_COLORS.length ? index : null;
}

/** A fixed view of the model inspector by its key (`left`, `top`, ...), or null. */
export function parseInspectView(value: string | null): InspectView | null {
  return INSPECT_VIEW_KEYS.find((key) => key === value) ?? null;
}

const INSPECT_VIEW_KEYS: readonly InspectView[] = ['perspective', 'left', 'right', 'top', 'bottom', 'front', 'back'];

/** The reload of the weapon on show: ticks since it began (-1 when none), and how it plays. */
export interface ReloadScrub {
  elapsed: number;
  playing: boolean;
  speed: number;
  loop: boolean;
}

/** Ticks of one full reload, 0 for a weapon that has none. A shotgun reload loads `shells` rounds. */
export function reloadTotal(def: WeaponDef, shells: number): number {
  return def.reloadTiming ? reloadTotalTicks(def.reloadTiming, shells) : 0;
}

export function startReload(r: ReloadScrub): void {
  r.elapsed = 0;
  r.playing = true;
}

/** Holds the reload at `progress` (0..1), paused, so one pose can be looked at as long as needed. */
export function scrubTo(r: ReloadScrub, progress: number, total: number): void {
  r.elapsed = Math.min(1, Math.max(0, progress)) * total;
  r.playing = false;
}

/** Plays the reload forward at `speed` times the game's pace; at the end it starts over or stops. */
export function stepReload(r: ReloadScrub, dtSeconds: number, total: number): void {
  if (!r.playing || r.elapsed < 0 || total <= 0) return;
  r.elapsed += dtSeconds * 60 * r.speed;
  if (r.elapsed < total) return;
  if (r.loop) r.elapsed %= total;
  else {
    r.elapsed = -1;
    r.playing = false;
  }
}

/** Shots to fire this frame to hold `def`'s cadence while the trigger is down; `carry` keeps the fraction between frames. */
export function autoFireShots(carry: { ticks: number }, dtSeconds: number, fireTicks: number): number {
  carry.ticks += dtSeconds * 60;
  const shots = Math.floor(carry.ticks / fireTicks);
  carry.ticks -= shots * fireTicks;
  return shots;
}

/** What the viewer shows for the weapon on show while "mirando" is on: whether the weapon aims, and the overlay at the given blend. */
export function previewAim(def: WeaponDef, aiming: boolean, blend: number): { aiming: boolean; overlay: ScopeOverlay } {
  const on = aiming && def.ads !== undefined;
  return { aiming: on, overlay: scopeOverlay(def, { zoom: 0, aiming: on, blend }) };
}

const PREVIEW_WALK_SPEED = 250;

export function previewMovementSpeed(walking: boolean, running: boolean): number {
  if (running) return PREVIEW_WALK_SPEED * SPRINT_SPEED_MULT;
  return walking ? PREVIEW_WALK_SPEED : 0;
}

/**
 * Every animation the first-person gun can play, as the debug views offer them: a one-shot or held trigger (`fire`, `burst`), the
 * hammer's heavy swing (`heavy`), the reload, the draw, the aim, and a jam with its rap. One weapon plays only some of them.
 */
export type WeaponAnimation = 'fire' | 'burst' | 'heavy' | 'reload' | 'draw' | 'aim' | 'jam' | 'rap';

/** The animations `def` can play, from its own table row, so a row of the debug panel is enabled only where the game would play it. */
export function availableAnimations(def: WeaponDef): readonly WeaponAnimation[] {
  const out: WeaponAnimation[] = [];
  if (def.fireTicks > 0) out.push('fire', 'burst');
  if (def.heavy) out.push('heavy');
  if (def.reloadTiming) out.push('reload');
  if (def.deployTicks > 0) out.push('draw');
  if (def.ads || def.shield) out.push('aim');
  if (jams(def)) out.push('jam', 'rap');
  return out;
}

/** The draw (**sacar**) of the weapon on show: ticks since it began, -1 when none is playing. */
export interface DrawScrub {
  elapsed: number;
}

/** Plays the draw forward by `dtSeconds`; it ends (-1) after `deployTicks`. */
export function stepDraw(elapsed: number, dtSeconds: number, deployTicks: number): number {
  if (elapsed < 0) return -1;
  const next = elapsed + dtSeconds * 60;
  return next < deployTicks ? next : -1;
}

/** The `deployFrac` the viewmodel takes: how far the draw has come (0..1), -1 when it is not playing. */
export function deployFracOf(elapsed: number, deployTicks: number): number {
  return elapsed >= 0 && deployTicks > 0 ? Math.min(1, elapsed / deployTicks) : -1;
}

/** What the movement rows of the debug panel hold on the first-person gun, besides the aim. */
export interface MotionHold {
  walking: boolean;
  running: boolean;
  sliding: boolean;
  prone: boolean;
  airborne: boolean;
  /** -1 (left), 0 or 1 (right). */
  lean: number;
}

export const NO_MOTION: MotionHold = { walking: false, running: false, sliding: false, prone: false, airborne: false, lean: 0 };

/** The `ViewPose` fields the movement rows decide. A slide or a lie-down ends a sprint, as in a match. */
export function motionPose(m: MotionHold): Pick<ViewPose, 'speed' | 'stance' | 'sprinting' | 'sliding' | 'onGround' | 'lean'> {
  const sprinting = m.running && !m.sliding && !m.prone;
  return {
    speed: previewMovementSpeed(m.walking, sprinting),
    stance: m.prone ? STANCE.PRONE : STANCE.STAND,
    sprinting,
    sliding: m.sliding,
    onGround: !m.airborne,
    lean: m.lean,
  };
}
