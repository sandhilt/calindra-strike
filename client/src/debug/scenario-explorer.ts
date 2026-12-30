import { clearFallSide, fallSpec } from '../game/render/corpse-fall.ts';
import { stationMusicBuffer } from '../game/music/audio-buffer.ts';
import * as THREE from 'three';
import { BTN, CollisionWorld, DEG, PLAYER_COLORS, type BombPoint, type GameMode, bombPlaces, ctfBases, defuseBases, SPRAY_RAINBOW_CHANCE, STANCE, STANCES, WEAPONS, applyCmd, eyePosition, getMaps, giveWeapon, magCapacity, onDuct, shellsToLoad, switchWeapon, TICK_MS, WEAPON, weaponDef, weaponSlot, type CarrapetaSnapshot, type Cmd, type MapDef, type PlayerState, type ShotInfo, type WeaponId } from '@calindra-strike/shared';
import { Sfx, type AmbientLoop } from '../game/audio.ts';
import { HAZARD_CHOICES, ScenarioHazards, type HazardPick } from './scenario-hazards.ts';
import { REWARD_CHOICES, ScenarioRewards, rewardCamera, type RewardPick } from './scenario-rewards.ts';
import { SPECIMEN_NAMES } from '@calindra-strike/shared';
import { ESCAPE_CHOICES, ScenarioEscape, showCardSpots, type EscapeChoice } from './scenario-escape.ts';
import { DOORS_CHOICES, explorerDoors, type DoorsChoice } from './scenario-doors.ts';
import { SILENT_WEATHER, weatherBedLevels } from '../game/weather-bed.ts';
import { actionBindingLabel, mouseBinding } from '../game/bindings.ts';
import { NearbyLoops, ambientEmitters, type Emitter } from '../game/nearby-loops.ts';
import { StationTracks } from '../game/station-tracks.ts';
import { ReloadPlayback } from '../game/reload-playback.ts';
import { Effects } from '../game/render/effects.ts';
import { ShotFx } from '../game/render/shot-fx.ts';
import { SUPPRESSED_FLASH_SCALE } from '../game/render/fx-tuning.ts';
import { Avatar, type AvatarPose } from '../game/render/avatar.ts';
import { CarrapetaView } from '../game/render/carrapeta.ts';
import { ADS_BLEND_SECONDS, type AimState } from '../game/render/ads-view.ts';
import { adsView, flyAim, flyShieldUp } from './scenario-ads.ts';
import { easeFov } from '../game/render/zoom.ts';
import { scopeElement } from '../ui/scope.ts';
import { stepBlend } from '../game/render/movement-pose.ts';
import { RAINBOW_PAINT } from '../game/render/spray-look.ts';
import { sinceRap } from '../game/render/jam-anim.ts';
import { jamNotice } from '../game/jam-notice.ts';
import { groundAt, TOUR_EYE_HEIGHT, tourPoints } from '../benchmark/tours.ts';
import { QUALITY, QUALITY_OPTIONS, renderPixelRatio, type Quality } from '../game/render/quality.ts';
import type { ViewModel } from '../game/render/viewmodel.ts';
import { applyShadowQuality, buildWorld, followShadow } from '../game/render/world.ts';
import { WORLD_FAR_UNITS, WORLD_NEAR_UNITS } from '../game/render/world-camera.ts';
import type { Settings } from '../settings.ts';
import { weaponPicker } from '../ui/weapon-picker.ts';
import { buttonRow, checkRow, choiceRow, group, rangeRow } from '../ui/controls.ts';
import { h } from '../ui/dom.ts';
import { lookBy, stepFly, type FlyInput, type FlyPose } from './fly-camera.ts';
import { forceJam, jamCue, jamPull, jamRules, jamStateOf, type JamCue, type JamMode } from './scenario-jam.ts';
import { AURA_CHOICES, STAND_IN_DISTANCE_UNITS, auraLook, edgeLook, standInSpot, type AuraMode, type EdgeLook } from './scenario-aura.ts';
import { BURN_CHOICES, BURN_STAND_IN_DISTANCE_UNITS, burnScene, type BurnMoment } from './scenario-burn.ts';
import { BurnView } from '../game/render/burning-view.ts';
import { BurnEdge } from '../game/render/burning-edge.ts';
import { burnEdgeLevel } from '../game/render/burning-look.ts';
import { BURN_CORPSE_SECONDS, batchPulse } from '../game/burning.ts';
import type { FollowedPlayer } from '../game/spectate/camera.ts';
import { CARRYING_CHOICES, SCENARIO_TEAMS, SPECTATE_CHOICES, STAND_IN_ID, carriedViews, carrierAt, carrierHidden, followedStandIn, spectatorPose, type Carrying, type SpectateChoice } from './scenario-spectate.ts';
import { LAPTOP_STAGE_CHOICES, MODE_PREVIEW_CHOICES, MODE_SCENE_HINT, bombViewFor, colleaguesAround, homeFlags, overlayFor, viewFacing, type LaptopStage, type ModePreview } from './scenario-mode.ts';
import { BombRenderer, type CarrierPose } from '../game/render/bomb.ts';
import { FlagsView } from '../game/render/flags.ts';
import { ColleaguesView } from '../game/render/colleagues.ts';
import { LunchTargetView } from '../game/render/lunch-target.ts';
import { arrivalPoses, arrivalView, planArrival } from './scenario-lunch.ts';
import { paintLaptopOverlay } from '../game/laptop/overlay.ts';
import { SCENARIOS } from '../game/laptop/scenarios.ts';
import { createLightning, createWeatherCycle, createWeatherMix, lightningAt, scheduledClimateOf, snowCoverAt, stepSnowCover, thunderDelaySeconds, weatherMix, type ClimateAt, type Lightning, type WeatherCycle, type WeatherMix, type WeatherPoolId } from '@calindra-strike/shared';
import { SKY_CHOICES, climateChoicesOf, climateFunction, climateOnMap, eclipseFormed, skyStateOf, skyViewAngles, type ClimateChoice, type ExplorerStart, type SkyChoice, type SkyState } from './climate.ts';
import { dayCycleAt, distanceFromVolcano, floodFrontUnits, type DayCycle } from '@calindra-strike/shared';
import { DAY_EXPOSURE, buildLooks, createLook, dimForSolarEclipse, mixLooks, viewHemiScale, type DayLook } from '../game/render/day-look.ts';
import { advanceCloudDrift, createCloudDrift } from '../game/render/cloud-drift.ts';
import { gradeForWeather } from '../game/render/weather-look.ts';
import { gradeForEruption } from '../game/render/eruption-look.ts';
import { SHEET_UNITS, createCraterGlow, createEruptionLava, type CraterGlow, type EruptionLava } from '../game/render/eruption-lava.ts';
import { VolcanoLife } from '../game/render/volcano-life-view.ts';
import { SmallEruptions } from '../game/render/volcano-life.ts';
import { ashSpot, eruptionBursts } from '../game/eruption-fx.ts';
import { LavaSplashes } from '../game/render/lava-splash-view.ts';
import { lavaBoxesOf, type LavaBox } from '../game/lava-splash.ts';
import { drainShareOf, floodSecondsOf, floodShare, eruptionBanner, sootCover } from '../game/eruption.ts';
import { FLOOD_END_MS, ERUPTION_CHOICES, explorerDrainClock, explorerEruption, explorerNeon, explorerSmokeShare, explorerTension, type EruptionChoice, type ExplorerEruption } from './scenario-eruption.ts';
import { flashLevel } from '../game/render/weather-motion.ts';

import type { RealFrame, SceneClock, SceneFrame } from './scene-clock.ts';
import { VIEW_FOV_DEGREES } from './camera-path.ts';
import { boundToGame, studioPress, typingIn, type StudioStart } from './studio.ts';
import { createStudio } from './studio-panel.ts';
import { createTimeControls } from './time-controls.ts';
import { viewerRequest } from './weapon-debug.ts';
import { castSpray, chooseRainbow, sprayReady, sprayRequested, standingPose, type RainbowMode } from './scenario-spray.ts';
import { lookDirection, shotPaths, spawnWalker, ticksDue, walkButtons, weaponRequest } from './scenario-walk.ts';

const DEFAULT_FOV = VIEW_FOV_DEGREES;
/** The keys that fly the camera, and the walker's movement buttons: moving takes the camera back from a path. */
const FLY_CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ControlLeft', 'ControlRight'];
const MOVE_BUTTONS = BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT | BTN.JUMP | BTN.DUCK;
const CLIMATE_HINT = 'só nos mapas com tempo, como a Forja';
const NO_CLIMATE_HINT = 'este mapa não tem clima: escolha a Forja para testar';
const MOUSE_YAW_DEGREES = 0.022;
/** Any simulation seed: the explorer is single-player, so its spread only needs to vary between shots. */
const WALK_SEED = 1;
const MELEE_SLOT = 3;
/** How far ahead of the camera the muzzle effects are drawn; the same as the match (`VIEWMODEL_MUZZLE_FX_DISTANCE_UNITS`). */
const MUZZLE_FX_DISTANCE_UNITS = 30;
/** The explorer shoots as the local player, so its tracers and shots carry the same shooter id as the match. */
const LOCAL_SHOOTER = -1;
const RAINBOW_CHOICES: readonly { v: RainbowMode; label: string }[] = [
  { v: 'random', label: `aleatório (${Math.round(SPRAY_RAINBOW_CHANCE * 100)}%)` },
  { v: 'always', label: 'sempre arco-íris' },
  { v: 'never', label: 'nunca arco-íris' },
];
const JAM_CHOICES: readonly { v: JamMode; label: string }[] = [
  { v: 'random', label: 'aleatório (match)' },
  { v: 'never', label: 'nunca' },
  { v: 'always', label: 'sempre' },
];
type Mode = 'fly' | 'walk';
/** How far in front of an objective the camera stands when the explorer goes to it, in units (tuning value: the whole laptop or backpack in view). */
const OBJECTIVE_VIEW_DISTANCE_UNITS = 90;
/** One game mode's objective in the scenery: where to look at it, how it moves, and how it goes away. */
interface ModeScene {
  /** Where the objective stands, so the camera can go and look at it. */
  spot(): { x: number; y: number; z: number };
  /** Where the camera stands to look at the objective, when the default view in front of `spot` does not show it. */
  view?(): { x: number; y: number; z: number; yaw: number; pitch: number };
  overview?(): FlyPose;
  update(now: number, seconds: number, dt: number): void;
  /** The view jumped (reset position): an objective placed from the view moves with it. */
  reset?(): void;
  setQuality?(): void;
  dispose(): void;
}
/** The stand-in holder never reads its id; the view only needs a held state to wear the aura. */
const STAND_IN_STATE: CarrapetaSnapshot = { kind: 'held', holder: 0, sinceMs: 0, frenzyUntilMs: 0 };
const STAND_IN_POSE: AvatarPose = { speed: 0, stance: STANCE.STAND, sprinting: false, sliding: false, lean: 0, dropping: false, onGround: true, pitch: 0, protect: false, reloading: false };

export type { ClimateChoice, ExplorerStart } from './climate.ts';
/** How often the weather bed is refreshed in ms, the HUD rate, not per frame. */
const BED_REFRESH_MS = 250;

const stationTracks = new StationTracks<AudioBuffer>((src) => fetch(src));
const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export function createScenarioExplorer(
  renderer: THREE.WebGLRenderer,
  initialQuality: Quality,
  settings: Settings,
  getGun: () => ViewModel,
  onLock: (locked: boolean) => void,
  resetStats: () => void,
  start: ExplorerStart,
  clock: SceneClock,
  studioStart: StudioStart,
  setClean: (clean: boolean, layers: boolean) => void,
) {
  const canvas = renderer.domElement;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(DEFAULT_FOV, 1, WORLD_NEAR_UNITS, WORLD_FAR_UNITS);  const maps = getMaps();
  const pressed = new Set<string>();
  const sunDir = new THREE.Vector3();
  const nothing = () => {};
  let map = maps.find((m) => m.id === start.map) ?? maps[0];
  let collision = new CollisionWorld(map);
  // The explorer's camera is the one visitor the security cameras can see, so their light can be tried in fly mode too.
  const visitor = [{ x: 0, y: 0, z: 0, aim: 0 }];
  const sightLine = (fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number): boolean => {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    const distance = Math.hypot(dx, dy, dz);
    return distance < 1 || !collision.trace(fromX, fromY, fromZ, dx / distance, dy / distance, dz / distance, distance);
  };
  let quality = initialQuality;
  let world = buildWorld(map, scene, QUALITY[quality]);
  let climate: ClimateChoice = climateOnMap(start.climate ?? 'auto', map.weather);
  let climateAt: ClimateAt = climateFunction(climate, map.weather);
  let escape: EscapeChoice = start.escape ?? 'calm';
  let escapeScene: ScenarioEscape | undefined;
  let hazard: HazardPick = start.hazard ?? 'none';
  let hazardScene: ScenarioHazards | undefined;
  let reward: RewardPick = start.reward ?? 'none';
  let rewardScene: ScenarioRewards | undefined;
  /** The creature drawn in the tank (index in SPECIMEN_NAMES); the recompensas row's tank picks set calm or agitated. */
  let specimen = start.specimen ?? 0;
  let doors: DoorsChoice = start.doors ?? 'rest';
  let doorStates = explorerDoors(map.barriers ?? [], doors, 0);
  const climateCycle: WeatherCycle = createWeatherCycle();
  const levels: WeatherMix = createWeatherMix();
  let snowCover: number | undefined;
  const strike: Lightning = createLightning();
  const strikeProbe: WeatherCycle = createWeatherCycle();
  const graded = createLook();
  let looks = buildLooks(map.theme);
  let dayLook: DayLook = looks.day;
  /** The **céu** row: the clock's sky or a held eclipse, and the sky it is drawn with each frame. */
  let sky: SkyChoice = start.eclipse ?? 'auto';
  const skyState: SkyState = { moon: 'full', lunar: 0, solar: 0, progress: 0, night: 0 };
  // When the held eclipse was picked: it forms from then. An eclipse opened by URL is already formed, for a still picture.
  let skyPickedAt = Number.NEGATIVE_INFINITY;
  const cloudDrift = createCloudDrift();
  let heardStrike = -1;
  let bedAt = 0;
  /** The scene clock's time of the frame on show, which everything that animates runs on; `realNow` is the page's, for sounds. */
  let sceneNow = performance.now();
  let realNow = sceneNow;
  /** The **ciclo do dia** of the studio, graded into the daylight base. */
  const todLook = createLook();
  const cycle: DayCycle = { phase: 'day', next: 'afternoon', blend: 0 };
  // `flash=1` on the viewer URL holds the lightning at its peak, so a still picture shows the flash.
  const holdFlash = start.flash ?? false;
  let pose: FlyPose;
  let showGun = false;
  let mode: Mode = 'fly';
  let weapon: WeaponId = start.weapon ?? WEAPON.RIFLE;
  let player: PlayerState;
  let carry = 0;
  let pendingWeapon = 0;
  let gunWeapon: WeaponId | undefined;
  let aimT = 0;
  /** The **campo de visão** row: the hip view. Aiming narrows the camera from it and never widens it. */
  let baseFov = DEFAULT_FOV;
  /** Mouse scale of the aim in hand, as the match slows the look behind a scope. */
  let aimSens = 1;
  /** The gun stands behind the scope overlay, so it is not drawn; `applyAim` decides it each frame. */
  let gunBehindScope = false;
  /** Flying runs no simulation, so the aim button is read from the keys held instead of from a player's state. */
  let flyAiming = false;
  /** The full-screen scope, the one the match HUD hangs over the view. */
  const scopeHost = scopeElement();
  /** Built on the first shot, so flying never pays for the pooled tracers and decals. */
  let effects: Effects | undefined;
  const reload = new ReloadPlayback();
  let soundsOn = false;
  let sfx: Sfx | undefined;
  let loops: NearbyLoops | undefined;
  let rainbowMode: RainbowMode = 'random';
  /** When the last spray landed, for the match's repeat guard. A miss does not start it, as in the match. */
  let lastSprayMs: number | null = null;
  let jamMode: JamMode = 'random';
  /** The amber line over the view while the walker's gun is jammed: the overlay the weapon viewer puts on the stage. */
  const jamLine = h('div', { class: 'jam-notice glass', role: 'status', hidden: true });
  /** The aura row: a stand-in holder in view and the first-person screen-edge glow. Built on first use, so the calm explorer costs nothing. */
  let aura: AuraMode = start.aura ?? 'none';
  let standIn: Avatar | undefined;
  let carrierCorpse: THREE.Object3D | undefined;
  let auraView: CarrapetaView | undefined;
  let auraElapsed = 0;
  const auraEdge = h('div', { class: 'carrapeta-aura hidden', 'aria-hidden': 'true' });
  /** The fire row: a stand-in on fire at a moment of a burn, and the first-person edge when the player burns. Built on first use. */
  let burn: BurnMoment = start.burn ?? 'none';
  let burnFire: BurnView | undefined;
  /** Where the cadáver's fall stops, so the fallen body is still for its fire (tuning value, seconds). */
  const CORPSE_STILL_SECONDS = 1.5;
  let corpseLit = false;
  let burnEdge: BurnEdge | undefined;
  /**
   * The spectator rows. The stand-in holder walks (or stands) ahead of the view; `spectate` puts the camera where a match spectator's
   * camera would be, and `carrying` hangs a backpack or the laptop on its back, drawn by the match's own views.
   */
  let spectate: SpectateChoice = start.spectate ?? 'own';
  let carrying: Carrying = start.carry ?? 'none';
  let carrierWalking = start.walking ?? false;
  let carrierVest = start.vest ?? false;
  let carrierCentre = { x: 0, z: 0, yaw: 0 };
  let carrierSeconds = 0;
  let carrierFlags: FlagsView | undefined;
  let carrierLaptop: BombRenderer | undefined;
  let carrierBases: ReturnType<typeof ctfBases> | undefined;
  const jamNote = h('small', { class: 'hint', text: '' });
  let shownJam: string | null = null;
  /** The game-mode row: the chosen mode's objective stands in the scenery. Built on first use, so the calm explorer costs nothing. */
  let preview: ModePreview = start.mode ?? 'none';
  let laptopStage: LaptopStage = start.laptop ?? 'planted';
  let laptopStory = Math.min(start.story ?? 0, SCENARIOS.length - 1);
  let activeScene: ModeScene | undefined;
  const modeNote = h('small', { class: 'hint', text: '' });
  /** The defusion laptop over the view, the same canvas the match HUD paints while somebody defuses. */
  const laptopOverlay = h('canvas', { class: 'defuse-overlay hidden', 'aria-hidden': 'true' });

  function resetPose() {
    jamNote.textContent = '';
    const point = tourPoints(map)[0] ?? { x: 0, z: 0 };
    const ground = groundAt(collision, point);
    pose = {
      x: point.x, z: point.z, y: (Number.isFinite(ground) ? ground : 0) + TOUR_EYE_HEIGHT,
      yaw: 0, pitch: 0,
    };
    aimAtSky();
    if (mode === 'walk') spawnPlayer();
    placeStandIn();
    activeScene?.reset?.();
  }

  /** The fire row stands its burning body closer than the aura's holder, so the flames read at the screen's scale. */
  function standInDistance(): number {
    return burn === 'none' ? STAND_IN_DISTANCE_UNITS : BURN_STAND_IN_DISTANCE_UNITS;
  }

  /** Puts the stand-in holder ahead of the view on the ground. Called when the view jumps: reset, map change, aura on, fire row. */
  function placeStandIn() {
    if (!standIn) return;
    const spot = standInSpot(pose, standInDistance());
    carrierCentre = { x: spot.x, z: spot.z, yaw: spot.yaw };
    carrierSeconds = 0;
    standIn.root.position.set(spot.x, floorUnder(spot.x, spot.z), spot.z);
    standIn.root.rotation.y = spot.yaw;
  }

  /** The stand-in is in the scene while the aura, the carry or a spectator camera needs it, and only then. */
  function syncStandIn() {
    const wanted = (map.rewards && reward === 'companion') || start.fall !== undefined || aura !== 'none' || burn !== 'none' || carrying !== 'none' || spectate !== 'own' || carrierVest;
    standIn?.setVest(carrierVest);
    if (!wanted) {
      standIn?.root.removeFromParent();
      return;
    }
    if (standIn?.root.parent) return;
    if (!standIn) {
      standIn = new Avatar('portador', PLAYER_COLORS[(settings.color + 1) % PLAYER_COLORS.length]);
      standIn.update(0, STAND_IN_POSE);
      standIn.setVest(carrierVest);
    }
    scene.add(standIn.root);
    placeStandIn();
  }

  function setSpectate(next: SpectateChoice) {
    spectate = next;
    syncStandIn();
  }

  function setCarrierVest(next: boolean) {
    carrierVest = next;
    syncStandIn();
  }

  function setCarrying(next: Carrying) {
    carrying = next;
    syncStandIn();
  }

  /** The carried backpack or laptop are built when the carry needs them and dropped with the map, so a plain explorer builds neither. */
  function dropCarryViews() {
    for (const view of [carrierFlags, carrierLaptop]) {
      view?.group.removeFromParent();
      view?.dispose();
    }
    carrierFlags = undefined;
    carrierLaptop = undefined;
    carrierBases = undefined;
  }

  /**
   * Walks the stand-in along its path, animates its legs and puts its carry on its back, and returns where it stands for the
   * spectator camera. Null while it is out of the scene. The first-person view hides it and its load, as the match does.
   */
  function updateCarrier(now: number, dt: number): FollowedPlayer | null {
    if (!standIn?.root.parent) return null;
    carrierSeconds += dt;
    const spot = carrierAt(carrierCentre, carrierSeconds, carrierWalking);
    const y = floorUnder(spot.x, spot.z);
    standIn.root.position.set(spot.x, y, spot.z);
    standIn.root.rotation.y = spot.yaw;
    standIn.update(dt, { ...STAND_IN_POSE, speed: spot.speed, stance: burnScene(burn).stance });
    const hidden = carrierHidden(spectate) || !!carrierCorpse?.parent || burn === 'self';
    standIn.root.visible = !hidden;
    const bases = (carrierBases ??= ctfBases(map, floorUnder));
    if (carrying.startsWith('flag') && !carrierFlags) {
      carrierFlags = new FlagsView(bases, SCENARIO_TEAMS);
      scene.add(carrierFlags.group);
    }
    if ((carrying !== 'laptop' || carrierCorpse?.parent) && carrierLaptop) {
      carrierLaptop.group.removeFromParent();
      carrierLaptop.dispose();
      carrierLaptop = undefined;
    }
    if (carrying === 'laptop' && !carrierLaptop && !carrierCorpse?.parent) {
      carrierLaptop = new BombRenderer(QUALITY[quality].laptopScreenRefreshMs);
      scene.add(carrierLaptop.group);
    }
    const views = carriedViews(carrying, bases, { x: spot.x, y, z: spot.z }, laptopStory);
    carrierFlags?.update(views.flags, now, (id) => (id === STAND_IN_ID && !hidden ? standIn?.backMount : undefined));
    carrierLaptop?.update(views.bomb, now, carrierSeconds, camera.position, () => ({ x: spot.x, y, z: spot.z, yaw: spot.yaw, firstPerson: hidden }));
    return followedStandIn(spot, y);
  }

  /** The **erupção** row: the Vulcão's lava plane and banner, built on the first eruption and only on the map that erupts. */
  let eruption: EruptionChoice = start.eruption ?? 'none';
  let eruptionState: ExplorerEruption | null = null;
  const eruptionFloodAt = start.floodAt ?? null;
  let eruptionLava: EruptionLava | undefined;
  let eruptionLavaMap: MapDef | undefined;
  let eruptionGlow: CraterGlow | undefined;
  let eruptionPhase = '';
  let eruptionKey = '';
  const eruptionBox = h('div', { class: 'event-banner hidden', role: 'status', 'aria-hidden': 'true' });

  function setEruption(next: EruptionChoice) {
    eruption = next;
    eruptionKey = '';
    eruptionPhase = '';
  }

  /** The Vulcão's vent: the crater the lava heats and the blocks and embers come from. */
  function ventOf(current: MapDef): { x: number; y: number; z: number } | undefined {
    const vent = current.props.find((prop) => prop.kind === 'volcanoSmoke');
    return vent?.kind === 'volcanoSmoke' ? { x: vent.x, y: vent.y, z: vent.z } : undefined;
  }

  /**
   * The lava splashes of the **erupção** row: shots into a pool, or onto the floor inside the flood's front. The floor ones land
   * ahead of the camera, so a few show on screen, and the rate is a tuning value of the explorer.
   */
  let lavaSplashes: LavaSplashes | undefined;
  const EXPLORER_SPLASHES_PER_S = 1.5;
  /** Where the floor spots land: this far ahead of the camera, spread this far either side (units, tuning values). */
  const LOOK_SPOT_REACH_UNITS = 260;
  const LOOK_SPOT_SPREAD_UNITS = 160;
  let splashCarry = 0;
  function floorSpotNearLook(seconds: number): { x: number; y: number; z: number } | null {
    const dir = camera.getWorldDirection(new THREE.Vector3());
    const flat = Math.hypot(dir.x, dir.z);
    if (flat < 1e-6) return null;
    const b = map.bounds;
    const front = floodFrontUnits(b, seconds);
    for (let tries = 0; tries < 8; tries++) {
      const x = camera.position.x + (dir.x / flat) * LOOK_SPOT_REACH_UNITS + (Math.random() - 0.5) * 2 * LOOK_SPOT_SPREAD_UNITS;
      const z = camera.position.z + (dir.z / flat) * LOOK_SPOT_REACH_UNITS + (Math.random() - 0.5) * 2 * LOOK_SPOT_SPREAD_UNITS;
      if (distanceFromVolcano(b, x, z) <= front) return { x, y: SHEET_UNITS, z };
    }
    return null;
  }
  function poolSpot(boxes: readonly LavaBox[]): { x: number; y: number; z: number } {
    const box = boxes[Math.floor(Math.random() * boxes.length)];
    return { x: box.minX + Math.random() * (box.maxX - box.minX), y: box.maxY, z: box.minZ + Math.random() * (box.maxZ - box.minZ) };
  }
  function spawnExplorerSplashes(dt: number) {
    lavaSplashes?.update(dt);
    const boxes = lavaBoxesOf(map);
    if (boxes.length === 0 || !eruptionState?.view) return;
    splashCarry = Math.min(splashCarry + dt * EXPLORER_SPLASHES_PER_S, 4);
    const share = QUALITY[quality].lavaSplash;
    if (!lavaSplashes && share > 0) {
      lavaSplashes = new LavaSplashes(share);
      scene.add(lavaSplashes.root);
    }
    const seconds = floodSecondsOf(eruptionState.view, eruptionState.at);
    while (splashCarry >= 1) {
      splashCarry -= 1;
      const floor = seconds !== null && Math.random() < 0.5 ? floorSpotNearLook(seconds) : null;
      const at = floor ?? poolSpot(boxes);
      if (lavaSplashes) lavaSplashes.splash(at);
      else getEffects().moltenSparks(new THREE.Vector3(at.x, at.y, at.z));
    }
  }

  function dropEruptionViews() {
    lavaSplashes?.dispose();
    lavaSplashes = undefined;
    eruptionLava?.mesh.removeFromParent();
    eruptionLava?.dispose();
    eruptionLava = undefined;
    eruptionLavaMap = undefined;
    eruptionGlow?.sprite.removeFromParent();
    eruptionGlow?.dispose();
    eruptionGlow = undefined;
  }

  /**
   * Lava, glow, banner and particles follow the row: the lava and the crater glow only on the map that erupts, dropped again
   * on any other map or on none. The particles are the match's plan (`eruptionBursts`), spawned on the explorer's effects.
   */
  function syncEruption(now: number, dt: number) {
    if (sfx) sfx.setEruptionTension(explorerTension(eruptionState));
    const wanted = map.erupts === true && eruption !== 'none';
    const vent = wanted ? ventOf(map) : undefined;
    if (!wanted || eruptionLavaMap !== map) dropEruptionViews();
    if (wanted && !eruptionLava) {
      eruptionLava = createEruptionLava(map, QUALITY[quality]);
      eruptionLavaMap = map;
      scene.add(eruptionLava.mesh);
      if (vent && QUALITY[quality].eruptionFx > 0) {
        eruptionGlow = createCraterGlow(new THREE.Vector3(vent.x, vent.y, vent.z));
        scene.add(eruptionGlow.sprite);
      }
    }
    // No eruption, or the soot after it, has no banner: the box hides and empties, so no old words are left up.
    const banner = wanted && eruptionState ? eruptionBanner(eruptionState.view, eruptionState.at, false) : null;
    eruptionBox.classList.toggle('hidden', !banner);
    if (!banner) {
      eruptionKey = '';
      eruptionBox.replaceChildren();
    }
    // The grates are told first: with no eruption they go back to quiet, or they would stay hot and flowing.
    const drains = explorerDrainClock(wanted ? eruptionState : null, now);
    world.setDrains(drains);
    if (!wanted || !eruptionLava || !eruptionState) return;
    eruptionLava.setFlood(floodSecondsOf(eruptionState.view, eruptionState.at), drainShareOf(drains.sinceFloodMs));
    eruptionGlow?.setShare(eruptionState.mood.glow);
    // The banner's words change once a second, so the box is only rebuilt when they do; the phase plays its sound once.
    const key = banner ? `${banner.title}|${banner.subtitle}|${banner.compact}` : '';
    if (key !== eruptionKey && banner) {
      eruptionKey = key;
      eruptionBox.dataset.skin = 'eruption';
      eruptionBox.dataset.tone = banner.tone;
      eruptionBox.classList.toggle('compact', banner.compact);
      eruptionBox.replaceChildren(h('b', { class: 'eruption-big', text: banner.title }), h('span', { class: 'eruption-sub', text: banner.subtitle }));
    }
    const phase = eruptionState.view?.phase ?? 'quiet';
    if (phase !== eruptionPhase) {
      eruptionPhase = phase;
      if (eruption === 'cycle' && sfx) {
        if (phase === 'warning') sfx.eruptionSiren();
        else if (phase === 'flood') sfx.eruptionRoar();
      }
    }
    spawnExplorerSplashes(dt);
    const share = QUALITY[quality].eruptionFx;
    if (vent && share > 0) {
      const fx = getEffects();
      for (const burst of eruptionBursts(eruptionState.mood, dt, share, Math.random)) {
        if (burst.at === 'crater') {
          fx.burst(new THREE.Vector3(vent.x, vent.y, vent.z), burst.colour, burst.count);
        } else {
          const spot = ashSpot(camera.position, Math.random);
          fx.burst(new THREE.Vector3(spot.x, spot.y, spot.z), burst.colour, burst.count);
        }
      }
    }
  }

  /**
   * The living volcano runs on the Vulcão whatever the **erupção** row says: its small eruptions and particles, and the
   * flood's bubbles and fountain while the row shows the eruption. Its clock starts when the explorer does.
   */
  let volcanoLife: VolcanoLife | undefined;
  let volcanoLifeMap: MapDef | undefined;
  let lifeStartMs: number | undefined;
  let smallEruptions: SmallEruptions | undefined;
  function dropVolcanoLife() {
    volcanoLife?.dispose();
    volcanoLife = undefined;
    volcanoLifeMap = undefined;
  }

  function syncVolcanoLife(now: number, dt: number) {
    const vent = map.erupts === true ? ventOf(map) : undefined;
    if (!vent || QUALITY[quality].volcanoLife <= 0) {
      dropVolcanoLife();
      return;
    }
    if (volcanoLifeMap !== map) {
      volcanoLife?.dispose();
      volcanoLife = new VolcanoLife(map, new THREE.Vector3(vent.x, vent.y, vent.z), QUALITY[quality]);
      volcanoLifeMap = map;
      scene.add(volcanoLife.root);
    }
    lifeStartMs ??= now;
    smallEruptions ??= new SmallEruptions(0);
    const state = eruptionState;
    const eruptionNow = state?.at ?? 0;
    volcanoLife?.update(dt, {
      nowMs: eruptionNow,
      eruption: state?.view ?? null,
      flood: state ? floodShare(state.view, state.at) : 0,
      lavaY: SHEET_UNITS,
      embers: levels.embers,
      small: smallEruptions.at(now - lifeStartMs),
      camera,
      viewportHeightPx: renderer.domElement.height,
    });
  }

  /** The aura row. The stand-in is built on first use and kept in the scene only while the aura is on. */
  function setAura(next: AuraMode) {
    aura = next;
    if (next === 'none') {
      auraView?.dispose();
      auraView = undefined;
    }
    syncStandIn();
    syncEdge();
  }

  /** The fire row. The stand-in is kept in the scene while it burns, and its fire is drawn by the match's own view. */
  function setBurn(next: BurnMoment) {
    const prev = burn;
    burn = next;
    placeStandIn();
    if (next === 'none') {
      burnFire?.dispose();
      burnFire = undefined;
      burnEdge?.dispose();
      burnEdge = undefined;
    }
    syncStandIn();
    // The cadáver is a real fall, as in a match: its fire is registered once, and leaving it drops the body and its fire.
    if (prev === 'corpse' && next !== 'corpse') {
      burnFire?.dispose();
      burnFire = undefined;
      carrierCorpse?.removeFromParent();
      carrierCorpse = undefined;
    }
    fallBurningCorpse();
  }

  /** The cadáver's fall, from the row, the URL or a map change, with its fire still to be lit. */
  function fallBurningCorpse() {
    corpseLit = false;
    if (burn === 'corpse') fallCarrier(null, CORPSE_STILL_SECONDS);
  }

  function updateBurn(dt: number) {
    if (burn === 'none' || !standIn) return;
    const moment = burnScene(burn);
    const gun = getGun();
    burnFire ??= new BurnView(scene, gun.scene, gun.camera, QUALITY[quality].burning);
    burnFire.begin();
    if (burn === 'corpse' && carrierCorpse?.parent && !corpseLit) {
      burnFire.addCorpse(carrierCorpse, BURN_CORPSE_SECONDS);
      corpseLit = true;
    }
    if (moment.level > 0 && standIn.root.visible) burnFire.claim(standIn.root, moment.level, moment.stature, moment.tilt, 0, auraElapsed);
    burnFire.end(dt, auraElapsed);
    const pulse = batchPulse(auraElapsed, moment.screen > 0.5);
    burnFire.setScreen(moment.screen, pulse);
    // As in a match, but the explorer draws the gun's view whenever the player burns, so only the tier decides.
    const edge = burnEdgeLevel(moment.screen, QUALITY[quality].burning.screenTongues, true);
    if (edge > 0) burnEdge ??= new BurnEdge(renderer.domElement.parentElement ?? document.body);
    burnEdge?.set(edge, pulse);
  }

  /**
   * The volcano's and the fire's views hold the tier they were built on. The volcano's go and the next frame builds the new
   * tier's; the fire is replaced at once, so its burning corpse keeps its time.
   */
  function rebuildTierViews() {
    dropEruptionViews();
    dropVolcanoLife();
    const old = burnFire;
    if (!old) return;
    const gun = getGun();
    burnFire = new BurnView(scene, gun.scene, gun.camera, QUALITY[quality].burning);
    old.handOver(burnFire);
    old.dispose();
  }

  /** The screen-edge glow, as the first-person view shows it. Its classes change only here, on the aura or the tier. */
  function syncEdge() {
    const look: EdgeLook = edgeLook(aura, QUALITY[quality]);
    auraEdge.classList.toggle('hidden', look === 'off');
    auraEdge.classList.toggle('frenzy', look === 'frenzy');
  }

  /** The floor under a point, or 0 where the map has none: the bases of the modes are authored at their walking height. */
  function floorUnder(x: number, z: number): number {
    const ground = groundAt(collision, { x, z });
    return Number.isFinite(ground) ? Math.max(0, ground) : 0;
  }

  /** debug defusion: the laptop where the match puts it for this stage (at home, or at the site once it leaves the base). */
  function buildDefuseScene(): ModeScene {
    const places = bombPlaces(map, defuseBases(map, floorUnder), 0);
    const [site, otherSite] = places.sites;
    const plantSpot = site;
    const renderer3d = new BombRenderer(QUALITY[quality].laptopScreenRefreshMs);
    scene.add(renderer3d.group);
    const planter = (spot: BombPoint): CarrierPose => ({ ...spot, yaw: 0, firstPerson: false });
    let overlayAt = 0;
    return {
      spot: () => (laptopStage === 'home' ? places.home : plantSpot),
      overview: otherSite && (() => ({
        x: (site.x + otherSite.x) / 2,
        y: site.y + Math.hypot(site.x - otherSite.x, site.z - otherSite.z) + 2 * Math.max(site.radius, otherSite.radius),
        z: (site.z + otherSite.z) / 2,
        yaw: 0,
        pitch: -Math.PI / 2,
      })),
      update(now, seconds) {
        const spot = laptopStage === 'home' ? places.home : plantSpot;
        renderer3d.update(bombViewFor(laptopStage, spot, laptopStory, now), now, seconds, camera.position, () => planter(spot), places);
        const screen = overlayFor(laptopStage, laptopStory, now);
        laptopOverlay.classList.toggle('hidden', screen === null);
        // Repainted at the tier's laptop refresh rate, as the 3D screen is, so a weak tier does not redraw it every frame.
        // Throttled on the page clock, so a change of stage still paints while the scene is paused.
        if (screen && realNow >= overlayAt) {
          overlayAt = realNow + QUALITY[quality].laptopScreenRefreshMs;
          paintLaptopOverlay(laptopOverlay, screen);
        }
      },
      setQuality: () => renderer3d.setScreenRefreshMs(QUALITY[quality].laptopScreenRefreshMs),
      dispose() {
        renderer3d.dispose();
        laptopOverlay.classList.add('hidden');
      },
    };
  }

  /** Eu Entrego: both backpacks on their stands. */
  function buildCtfScene(): ModeScene {
    const bases = ctfBases(map, floorUnder);
    const flags = new FlagsView(bases, SCENARIO_TEAMS);
    scene.add(flags.group);
    const views = homeFlags(bases);
    return {
      spot: () => bases[0],
      update: (now) => flags.update(views, now, () => undefined),
      dispose: () => flags.dispose(),
    };
  }

  /**
   * Hora de almoçar: the restaurant of the request (the first by default) marked as for a round, and the colleagues around it.
   * With `lunch=arrival` they walk in from the far side and sit down one by one (`planArrival`), timed from when the scene starts.
   */
  function buildLunchScene(): ModeScene | undefined {
    const index = Math.min(start.restaurant ?? 0, map.restaurants.length - 1);
    const place = map.restaurants[index];
    if (!place) return undefined;
    const target = new LunchTargetView();
    const colleagues = new ColleaguesView(map.festive === true);
    scene.add(target.group, colleagues.group);
    const around = colleaguesAround(place);
    const plan = start.lunch === 'arrival' ? planArrival(map, index) : null;
    let begunAt: number | null = null;
    return {
      spot: () => place,
      ...(plan ? { view: () => arrivalView(plan, place, TOUR_EYE_HEIGHT) } : {}),
      update(_now, seconds, dt) {
        target.update({ ...place, rush: false, side: 'attack' }, seconds);
        if (!plan) {
          colleagues.update(around, dt);
          return;
        }
        begunAt ??= seconds;
        colleagues.place(arrivalPoses(plan, seconds - begunAt), dt);
      },
      dispose() {
        target.group.removeFromParent();
        target.dispose();
        colleagues.group.removeFromParent();
        colleagues.dispose();
      },
    };
  }

  /** Carrapeta Dourada: the golden top lying ahead of the view, as after a holder falls. */
  function buildCarrapetaScene(): ModeScene {
    const view = new CarrapetaView(scene);
    let at = standInSpot(pose);
    const state = (): CarrapetaSnapshot => ({ kind: 'dropped', rerollAtMs: 0, x: at.x, y: floorUnder(at.x, at.z), z: at.z, frenzyUntilMs: 0 });
    return {
      spot: () => ({ x: at.x, y: floorUnder(at.x, at.z), z: at.z }),
      update: (_now, seconds) => view.update(state(), undefined, seconds, QUALITY[quality], false),
      reset: () => { at = standInSpot(pose); },
      dispose: () => view.dispose(),
    };
  }

  const MODE_SCENES: Partial<Record<GameMode, () => ModeScene | undefined>> = {
    defuse: buildDefuseScene,
    ctf: buildCtfScene,
    almoco: buildLunchScene,
    carrapeta: buildCarrapetaScene,
  };

  /** Turns the camera to the sun (the moon, for a lunar eclipse) when a held eclipse is chosen, so the eclipse fills the view. A camera move only. */
  function aimAtSky() {
    if (sky === 'auto') return;
    pose = { ...pose, ...skyViewAngles((sky === 'lunar' ? looks.night : looks.day).sunDir, baseFov) };
  }

  /** Puts the camera in front of the objective, looking at it, so choosing a mode shows it at once. */
  function goToObjective() {
    const spot = activeScene?.spot();
    if (!spot) return;
    pose = { ...pose, ...(activeScene?.view?.() ?? viewFacing(spot, OBJECTIVE_VIEW_DISTANCE_UNITS, TOUR_EYE_HEIGHT)) };
    if (mode === 'walk') spawnPlayer();
  }

  /** Swaps the objective for the chosen mode's. Modes with no objects of their own leave the scenery as it is. */
  function setPreview(next: ModePreview) {
    preview = next;
    activeScene?.dispose();
    activeScene = next === 'none' ? undefined : MODE_SCENES[next]?.();
    modeNote.textContent = next === 'none' ? '' : MODE_SCENE_HINT[next] + (MODE_SCENES[next] && !activeScene ? ': este mapa não tem o que mostrar' : '');
    const overview = mode === 'fly' ? activeScene?.overview?.() : undefined;
    if (overview) pose = overview;
    else goToObjective();
  }

  /** Drops the walker where the camera stands, so switching modes keeps the place. */
  function spawnPlayer() {
    player = spawnWalker(collision, pose.x, pose.z, pose.yaw, weapon, pose.y);
    carry = 0;
  }

  const gunShown = () => spectate === 'own' && studio.gun !== 'hide' && (studio.gun === 'show' || showGun || mode === 'walk' || burn === 'self');

  function setMode(next: Mode) {
    if (next === mode) return;
    mode = next;
    pendingWeapon = 0;
    reload.end();
    if (mode === 'walk') spawnPlayer();
    jamNote.textContent = '';
    showJamNotice();
  }

  /** Runs the walker through the game's own movement, one command per simulation tick. */
  function stepWalk(now: number, dt: number) {
    const due = ticksDue(carry, dt);
    carry = due.carry;
    // The cab clock advances one tick per simulated command and ends on the frame's clock, the one the cab is drawn with.
    collision.liftTick = Math.round(now / TICK_MS) - due.ticks;
    collision.barriers = doorStates;
    const buttons = walkButtons(pressed, settings.bindings);
    const rules = jamRules(jamMode);
    for (let i = 0; i < due.ticks; i++) {
      collision.liftTick += 1;
      collision.snowCover = snowCover ?? 0;
      const cmd: Cmd = { seq: player.tick, buttons, yaw: pose.yaw, pitch: pose.pitch, weapon: pendingWeapon, interp: 0 };
      pendingWeapon = 0;
      // Read before the forced jam of sempre, so the jam shows up as a change of this command.
      const before = jamStateOf(player);
      jamPull(jamMode, player, cmd);
      const shot = applyCmd(collision, player, cmd, WALK_SEED, rules);
      const cue = jamCue(before, player);
      if (cue) playJam(cue);
      if (shot) fire(shot);
    }
    showJamNotice();
    weapon = player.weapon;
    syncReload(player);
    // The camera sits at the eye the shots leave from, so a lean moves the view with the shot.
    const eye = eyePosition(player);
    pose = { ...pose, x: eye.x, y: eye.y, z: eye.z };
  }

  /** The jam sounds as the local player hears them in a match: plain, not positional. */
  function playJam(cue: JamCue) {
    const s = audio();
    if (cue === 'jam') s.jam();
    else if (cue === 'jamClear') s.jamClear();
    else s.jamRap();
  }

  /** The debug button: jams the walker's gun in hand now. Only andar has a walker to jam. */
  function jamNow() {
    if (mode !== 'walk') {
      jamNote.textContent = 'só em andar';
      return;
    }
    const refusal = forceJam(player);
    jamNote.textContent = refusal ?? '';
    if (refusal === null) {
      audio().jam();
      showJamNotice();
    }
  }

  /** The amber line while the walker's gun is jammed, as in a match. Set only on a change, so it costs nothing per frame. */
  function showJamNotice() {
    // The line shows for any jammed gun: the rule only decides whether trigger pulls roll jams.
    const text = mode === 'walk' ? jamNotice(settings.bindings, { weaponJam: true, alive: true, raps: player.jam[player.weapon] }) : null;
    if (text === shownJam) return;
    shownJam = text;
    jamLine.hidden = text === null;
    jamLine.textContent = text ?? '';
  }

  function selectWeapon(id: WeaponId) {
    jamNote.textContent = '';
    weapon = id;
    if (mode !== 'walk') return;
    if (id === WEAPON.HAMMER) switchWeapon(player, MELEE_SLOT);
    else giveWeapon(player, id);
  }

  /** Where a shot's tracer and flash leave the gun, as the client places them: the muzzle where it is drawn, aimed or not. */
  function muzzlePoint(): THREE.Vector3 {
    const gun = getGun();
    return gun.pointInWorld(gun.muzzleWorld(new THREE.Vector3()), camera, MUZZLE_FX_DISTANCE_UNITS);
  }

  /** Plays the reload sounds at the tick they come due, the way the client plays the local player's reload. */
  function syncReload(p: PlayerState) {
    if (p.reload === 0) {
      reload.end();
      return;
    }
    const def = weaponDef(p.weapon);
    if (!reload.active) reload.begin(def, shellsToLoad(def, p.mag[def.id], p.reserve[def.id]), p.tick);
    for (const cue of reload.due(p.tick)) audio().reload(p.weapon, cue);
  }

  const shotFx = new ShotFx();
  function getEffects(): Effects {
    if (!effects) {
      // Barrel smoke heats and cools on the scene clock, as the rest does.
      effects = new Effects(scene, () => sceneNow / 1000);
      effects.setQuality(quality);
    }
    return effects;
  }

  function fallCarrier(shooter: { x: number; z: number } | null, holdAtSeconds?: number) {
    if (!standIn?.root.parent || carrierCorpse?.parent) return;
    auraView?.update(null, undefined, auraElapsed, QUALITY[quality], false);
    const corpse = standIn.corpse();
    const victim = corpse.obj.position;
    const spec = fallSpec({
      yaw: corpse.yaw, victim, killer: shooter, headshot: false,
      speed: carrierAt(carrierCentre, carrierSeconds, carrierWalking).speed,
      rand: holdAtSeconds === undefined ? Math.random() : 0.75,
      rollRand: holdAtSeconds === undefined ? Math.random() : 0.25,
    });
    getEffects().corpse(corpse, clearFallSide(spec, corpse.yaw, victim, (...ray) => collision.trace(...ray)), holdAtSeconds);
    carrierCorpse = corpse.obj;
    standIn.root.visible = false;
  }

  function holdCarrierFall() {
    if (start.fall !== undefined && standIn) {
      // An oblique view shows the knee bend and whether the body meets the floor.
      standIn.root.rotation.y += 0.65;
      pose = { ...pose, pitch: -0.21 };
      fallCarrier(pose, start.fall);
    }
  }

  /** The shot as the client plays its own: kick, shot, tracers and each impact with its sound. */
  function fire(shot: ShotInfo) {
    const def = weaponDef(shot.weapon);
    const paths = shotPaths(collision, shot);
    shotFx.play(def, shot.dirs.length, sceneNow, (start, end) => {
      playRound(shot, start, paths.slice(start / 3, end / 3));
    });
  }

  function playRound(shot: ShotInfo, start: number, paths: ReturnType<typeof shotPaths>) {
    const fx = getEffects();
    const gun = getGun();
    gun.fire(shot.heavy, shot.weapon);
    audio().shot(shot.weapon, null, shot.heavy);
    const eye = new THREE.Vector3(shot.ox, shot.oy, shot.oz);
    const muzzle = muzzlePoint();
    const def = weaponDef(shot.weapon);
    if (weaponSlot(def) !== MELEE_SLOT) {
      fx.muzzleFlash(muzzle, def.suppressed ? SUPPRESSED_FLASH_SCALE : 1);
      const dir = new THREE.Vector3().fromArray(shot.dirs, start);
      fx.gun.fire(LOCAL_SHOOTER, shot.weapon, muzzle, dir, player.vx, player.vz, gun.ejectionSide(), gun.secondPistolFired());
    }
    const pattern = fx.gun.projectile(LOCAL_SHOOTER, shot.weapon);
    paths.forEach((path, pellet) => {
      const end = new THREE.Vector3(path.end.x, path.end.y, path.end.z);
      if (pellet < pattern.pelletsPerShot) fx.projectile(muzzle, end, eye, pattern);
      for (const impact of path.impacts) {
        const at = new THREE.Vector3(impact.at.x, impact.at.y, impact.at.z);
        const normal = new THREE.Vector3(impact.normal.x, impact.normal.y, impact.normal.z);
        fx.impact(at, normal, impact.surface);
        audio().impact(impact.surface, impact.at);
        if (onDuct(map, at.x, at.y, at.z)) {
          fx.gun.leak(at, normal);
          audio().ductHiss(impact.at);
        }
      }
    });
  }

  /**
   * The spray key, as in the match: the wall in front of the walker in andar, or of the camera's feet in voar.
   * Placed and painted like a match spray, and played with its sound; no charges, only the match's repeat guard.
   */
  function spray() {
    const now = performance.now();
    if (!sprayReady(lastSprayMs, now)) return;
    const hit = castSpray(collision, mode === 'walk' ? player : standingPose(pose), rainbowMode, Math.random);
    if (!hit) return;
    lastSprayMs = now;
    const fx = getEffects();
    const paint = hit.rainbow ? RAINBOW_PAINT : PLAYER_COLORS[settings.color];
    fx.spray(new THREE.Vector3(hit.x, hit.y, hit.z), new THREE.Vector3(hit.nx, hit.ny, hit.nz), pose.yaw, paint);
    audio().spray({ x: hit.x, y: hit.y, z: hit.z }, false);
  }

  /**
   * The aim button over the camera: the field of view, the scope overlay and the mouse scale the match holds for the gun in hand.
   * Walking, the state is the simulation's own (so a scoped gun cycles its levels and the shield toggles); flying, the button
   * alone decides. With no gun on show there is nothing to aim, so the explorer keeps its own view.
   */
  function applyAim(dt: number) {
    const shown = gunShown();
    const def = weaponDef(mode === 'walk' ? player.weapon : weapon);
    flyAiming = shown && mode === 'fly' && (walkButtons(pressed, settings.bindings) & BTN.ATTACK2) !== 0;
    const aim: AimState = mode === 'walk' ? { zoom: player.zoom, aiming: player.aiming, blend: aimT } : flyAim(def, flyAiming, aimT);
    const view = shown ? adsView(def, aim, baseFov) : { fov: baseFov, overlay: 'none' as const, sensitivity: 1, hidden: false };
    aimSens = view.sensitivity;
    gunBehindScope = view.hidden;
    scopeHost.classList.toggle('on', view.overlay !== 'none');
    const fov = easeFov(camera.fov, view.fov, dt);
    if (fov === camera.fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  /** Drives the held weapon's pose from the walker, so the sway, sprint, ADS and reload match the match. */
  function animateGun(gun: ViewModel, p: PlayerState, dt: number) {
    const def = weaponDef(p.weapon);
    aimT = stepBlend(aimT, p.aiming, dt, ADS_BLEND_SECONDS);
    gun.update({
      speed: Math.hypot(p.vx, p.vz),
      stance: p.stance,
      sprinting: p.sprinting,
      sliding: p.slide > 0,
      firing: p.attackHeld,
      onGround: p.onGround,
      dt,
      lookDX: 0,
      lookDY: 0,
      reloadElapsed: reload.elapsed(p.tick),
      reloadShells: reload.shells,
      deployFrac: p.deploy > 0 ? 1 - p.deploy / def.deployTicks : -1,
      rounds: { mag: p.mag[p.weapon], capacity: magCapacity(def, p.halvedAmmo), reserve: p.reserve[p.weapon] },
      jammed: p.jam[p.weapon] > 0,
      jamRap: sinceRap(p.tick, p.jamRapAt),
      aim: aimT,
      shieldUp: p.shieldUp,
      lean: p.lean,
      hidden: gunBehindScope,
    });
  }

  /** The gun at rest while flying: it only answers the aim button, so a pose from walking does not stay on screen. */
  function animateIdle(gun: ViewModel, dt: number) {
    const def = weaponDef(weapon);
    aimT = stepBlend(aimT, flyAim(def, flyAiming, aimT).aiming, dt, ADS_BLEND_SECONDS);
    gun.update({
      speed: 0,
      stance: STANCE.STAND,
      sprinting: false,
      sliding: false,
      firing: false,
      onGround: true,
      dt,
      lookDX: 0,
      lookDY: 0,
      reloadElapsed: -1,
      reloadShells: 0,
      deployFrac: -1,
      aim: aimT,
      shieldUp: flyShieldUp(def, flyAiming),
      lean: 0,
      hidden: gunBehindScope,
    });
  }

  function orientSun() {
    const { x, y, z } = map.theme.sunDir;
    sunDir.set(x, y, z).normalize();
  }

  /** Created on first use, so the audio context starts from a click or key press. */
  function audio(): Sfx {
    if (!sfx) {
      sfx = new Sfx(settings.volume, settings.soundPack);
      sfx.setMusicVolume(settings.musicVolume);
    }
    return sfx;
  }

  /** A track decoded after the explorer closed must not reopen an audio context, so it decodes in a throwaway one. */
  async function decodeTrack(data: ArrayBuffer): Promise<AudioBuffer> {
    if (sfx) return sfx.ctx.decodeAudioData(data);
    const ctx = new AudioContext();
    try {
      return await ctx.decodeAudioData(data);
    } finally {
      void ctx.close();
    }
  }

  function startLoop(at: Emitter): AmbientLoop | undefined {
    if (at.kind === 'noise') return audio().ambientLoop(at.voice, at);
    if (settings.musicVolume === 0) return undefined;
    const track = stationTracks.get(at.station);
    if (track.kind === 'ready') return audio().trackLoop(track.buffer, at, at.station, performance.now(), stationTracks.bpmOf(at.station));
    if (track.kind === 'idle') void stationTracks.load(at.station, decodeTrack, (station) => stationMusicBuffer(audio().ctx, station));
    return undefined;
  }

  function restartLoops() {
    loops?.dispose();
    loops = soundsOn ? new NearbyLoops(ambientEmitters(map.props), startLoop) : undefined;
  }

  function setSounds(on: boolean) {
    soundsOn = on;
    if (on) audio().resume();
    else sfx?.setWeatherBed(SILENT_WEATHER);
    restartLoops();
  }

  function disposeWorld() {
    world.sun.shadow.dispose();
    world.dispose();
  }

  function selectEscape(next: EscapeChoice) {
    escape = next;
    escapeScene?.dispose();
    escapeScene = map.rescue ? new ScenarioEscape(map.rescue, escape, QUALITY[quality]) : undefined;
    if (escapeScene) scene.add(escapeScene.group);
    showCardSpots(world, map);
    world.setAlert(escape !== 'calm');
  }
  selectEscape(escape);

  function selectHazard(next: HazardPick) {
    hazard = next;
    hazardScene?.dispose();
    hazardScene = map.hazards ? new ScenarioHazards(map.hazards, hazard, QUALITY[quality]) : undefined;
    if (hazardScene) scene.add(hazardScene.group);
  }
  selectHazard(hazard);

  function selectReward(next: RewardPick) {
    reward = next;
    if (map.rewards && next !== 'none') {
      if (!rewardScene) {
        rewardScene = new ScenarioRewards(map.rewards, QUALITY[quality]);
        scene.add(rewardScene.group);
      }
      const frame = rewardCamera(next, map.rewards);
      if (frame) pose = frame;
      if (mode === 'walk') spawnPlayer();
      if (reward === 'companion') placeStandIn();
    } else {
      rewardScene?.dispose();
      rewardScene = undefined;
    }
    syncStandIn();
  }

  function selectDoors(next: DoorsChoice) {
    doors = next;
    doorStates = explorerDoors(map.barriers ?? [], doors, Math.round(sceneNow / TICK_MS), doorStates);
  }

  function selectClimate(next: ClimateChoice) {
    audio().resume();
    climate = next;
    climateAt = climateFunction(next, map.weather);
  }

  /**
   * Lights the explorer for now: the map's daylight, or the night for a lunar eclipse, with the sky's eclipse, and on a
   * climate map the weather graded over it. A strike flashes the light and its thunder plays once, once a click started the audio. It only
   * writes values, and runs every frame, so the sky and the weather are the same on every map.
   */
  function applyLight(now: number) {
    skyStateOf(sky, now, skyState, eclipseFormed(now - skyPickedAt));
    let base = dayLook;
    if (studio.tod !== null) {
      dayCycleAt(studio.tod * 1000, cycle);
      mixLooks(todLook, looks[cycle.phase], looks[cycle.next], cycle.blend);
      base = todLook;
    }
    mixLooks(graded, base, looks.night, skyState.night);
    // The light comes from where the sky puts it: the night's moon side at night, so the shadows match the moon.
    sunDir.copy(graded.sunDir);
    dimForSolarEclipse(graded, skyState.solar);
    if (map.weather) {
      const struck = lightningAt(now, strike, climateAt, strikeProbe);
      const flash = holdFlash ? levels.lightning : struck ? flashLevel(strike.sinceMs) * levels.lightning : 0;
      // A strike counts as heard only once the audio runs, so the first click's frame does not swallow it.
      if (struck && levels.lightning > 0 && strike.strike !== heardStrike && sfx?.ctx.state === 'running') {
        heardStrike = strike.strike;
        const delay = thunderDelaySeconds(strike.distanceUnits, strike.sinceMs);
        if (delay !== null) sfx.thunder(strike.distanceUnits, strike.azimuth, delay);
      }
      gradeForWeather(graded, levels, flash);
      world.setWeather(levels, snowCover ?? 0);
      world.setClouds(levels.cloud, advanceCloudDrift(cloudDrift, levels.wind, now));
      if (soundsOn && realNow >= bedAt) {
        bedAt = realNow + BED_REFRESH_MS;
        audio().setWeatherBed(weatherBedLevels(true, false, levels));
      }
    }
    eruptionState = map.erupts === true ? explorerEruption(eruption, now, eruptionFloodAt) : null;
    if (eruptionState) gradeForEruption(graded, eruptionState.mood);
    if (map.erupts === true) {
      const mood = eruptionState?.mood ?? null;
      const at = eruptionState?.at ?? 0;
      world.setVolcano({
        eruption: eruptionState?.view ?? null, nowMs: at, lastFloodEndMs: at >= FLOOD_END_MS ? FLOOD_END_MS : 0,
        time: now / 1000, flood: mood?.flood ?? 0, glow: mood?.glow ?? 0, soot: sootCover(true, mood), neon: explorerNeon(eruptionState, reducedMotion), smoke: explorerSmokeShare(eruptionState), viewportHeightPx: renderer.domElement.height }, camera);
    }
    world.setSky(skyState.moon, skyState.lunar, skyState.solar, skyState.progress);
    world.applyLook(graded);
    renderer.toneMappingExposure = graded.exposure;
    // The first-person gun is lit by the same grade, so it greys under the cloud like the yard does.
    getGun().setLighting(graded.hemiSky, graded.hemiGround, graded.sun, graded.sunIntensity, viewHemiScale(map.theme, graded, dayLook));
  }

  function selectMap(next: MapDef) {
    if (next === map) return;
    shotFx.clear();
    // Thunder queued by the old map's storm must not rumble over the next map's sky.
    sfx?.silenceWeather();
    disposeWorld();
    rewardScene?.dispose();
    rewardScene = undefined;
    map = next;
    snowCover = undefined;
    effects?.clear();
    carrierCorpse = undefined;
    collision = new CollisionWorld(map);
    doorStates = explorerDoors(map.barriers ?? [], doors, 0);
    selectEscape(escape);
    selectHazard(hazard);
    dropCarryViews();
    world = buildWorld(map, scene, QUALITY[quality]);
    looks = buildLooks(map.theme);
    dayLook = looks.day;
    renderer.toneMappingExposure = DAY_EXPOSURE;
    if (!map.weather) sfx?.setWeatherBed(SILENT_WEATHER);
    orientSun();
    resetPose();
    fallBurningCorpse();
    setPreview(preview);
    selectReward(reward);
    studio.mapChanged();
    restartLoops();
    resetStats();
    climate = climateOnMap(climate, map.weather);
    climateAt = climateFunction(climate, map.weather);
    syncClimateRow();
  }

  function resize() {
    const { innerWidth: width, innerHeight: height, devicePixelRatio } = window;
    renderer.setPixelRatio(renderPixelRatio(QUALITY[quality], devicePixelRatio));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function selectQuality(next: Quality) {
    if (next === quality) return;
    quality = next;
    syncEdge();
    applyShadowQuality(world.sun, QUALITY[quality]);
    world.setQuality(QUALITY[quality]);
    escapeScene?.setQuality(QUALITY[quality]);
    hazardScene?.setQuality(QUALITY[quality]);
    rewardScene?.setQuality(QUALITY[quality]);
    effects?.setQuality(quality);
    rebuildTierViews();
    activeScene?.setQuality?.();
    carrierLaptop?.setScreenRefreshMs(QUALITY[quality].laptopScreenRefreshMs);
    resize();
    resetStats();
  }

  const locked = () => document.pointerLockElement === canvas;
  canvas.addEventListener('click', async () => {
    audio().resume();
    if (locked() || document.pointerLockElement) return;
    try {
      await canvas.requestPointerLock({ unadjustedMovement: true });
    } catch {
      if (listeners.signal.aborted) return;
      try {
        await canvas.requestPointerLock();
      } catch {
        return;
      }
    }
    if (listeners.signal.aborted && locked()) document.exitPointerLock();
  }, options);

  document.addEventListener('pointerlockchange', () => {
    pressed.clear();
    pendingWeapon = 0;
    // Leaving the mouse drops a raised scope, so the panel never opens behind a scope or with a slowed mouse.
    if (!locked() && mode === 'walk') player.zoom = 0;
    onLock(locked());
  }, options);
  document.addEventListener('mousemove', (event) => {
    // A raised scope turns as slowly as it does in a match: the aim's own mouse scale.
    if (!locked()) return;
    if (!studio.playing && (event.movementX || event.movementY)) studio.release();
    pose = lookBy(pose, event.movementX, event.movementY, settings.sensitivity * aimSens * MOUSE_YAW_DEGREES * DEG);
  }, options);
  // The aim button is the right one: its menu would cover the view and break the hold.
  window.addEventListener('contextmenu', (event) => {
    if (locked()) event.preventDefault();
  }, options);
  window.addEventListener('keydown', (event) => {
    if (event.metaKey || (event.ctrlKey && !locked())) return;
    // The studio's keys work with or without the mouse, except while typing and for a key the player bound to the game.
    if (studioPress(event, locked()) && !typingIn(event.target) && !boundToGame(settings.bindings, event.code) && studio.hotkey(event.code)) {
      event.preventDefault();
      return;
    }
    if (!locked()) return;
    event.preventDefault();
    pressed.add(event.code);
    if (mode === 'walk') pendingWeapon = weaponRequest(event.code, settings.bindings) || pendingWeapon;
    if (!event.repeat && sprayRequested(event.code, settings.bindings)) spray();
  }, options);
  window.addEventListener('mousedown', (event) => {
    if (!locked()) return;
    if (mode === 'walk') audio().resume();
    const code = mouseBinding(event.button);
    pressed.add(code);
    if (mode === 'walk') pendingWeapon = weaponRequest(code, settings.bindings) || pendingWeapon;
    if (sprayRequested(code, settings.bindings)) spray();
  }, options);
  window.addEventListener('mouseup', (event) => pressed.delete(mouseBinding(event.button)), options);
  window.addEventListener('keyup', (event) => pressed.delete(event.code), options);
  window.addEventListener('blur', () => pressed.clear(), options);

  const axis = (positive: boolean, negative: boolean): FlyInput['forward'] =>
    positive === negative ? 0 : positive ? 1 : -1;
  const either = (left: string, right: string) => pressed.has(left) || pressed.has(right);
  const sprayKey = actionBindingLabel(settings.bindings, 'spray');
  const aimKey = actionBindingLabel(settings.bindings, 'aim');
  let gunToggle: HTMLElement;
  /** The **clima** row of a pool, locked on a map without weather, so nobody picks a climate that cannot show. */
  function climateRowOf(pool: WeatherPoolId | undefined): HTMLElement {
    const row = choiceRow<ClimateChoice>('clima', climateChoicesOf(pool), () => climate, selectClimate, nothing, pool ? CLIMATE_HINT : NO_CLIMATE_HINT);
    for (const button of row.querySelectorAll('button')) button.disabled = !pool;
    return row;
  }
  /** The **portas** row, hidden on a map without doors. */
  const doorsRow = choiceRow<DoorsChoice>('portas', DOORS_CHOICES, () => doors, taking(selectDoors), nothing, 'todas as portas, cortinas e grades do mapa; em andar elas também bloqueiam a passagem');
  doorsRow.hidden = !map.barriers;
  /** The **fuga** row, hidden on a map without an escape by air. */
  const escapeRow = choiceRow<EscapeChoice>('fuga', ESCAPE_CHOICES, () => escape, taking(selectEscape), nothing, 'OOM Killer, helicóptero, antena, tanques, peças e aeronaves caídas em um momento da fuga');
  escapeRow.hidden = !map.rescue;
  /** The **perigos** row, hidden on a map without hazards. */
  const hazardRow = choiceRow<HazardPick>('perigos', HAZARD_CHOICES, () => hazard, taking(selectHazard), nothing, 'um perigo da base no auge, no lugar mais perto da câmera; aqui nada machuca');
  hazardRow.hidden = !map.hazards;
  const rewardRow = choiceRow<RewardPick>('recompensas', REWARD_CHOICES, () => reward, taking(selectReward), nothing, 'vá até a recompensa para ver como ela aparece na base');
  rewardRow.hidden = !map.rewards;
  const specimenRow = choiceRow<number>('criatura', SPECIMEN_NAMES.map((label, v) => ({ v, label })), () => specimen, taking((v) => { specimen = v; }), nothing, 'a criatura do tanque nesta rodada, com o nome na plaqueta; a recompensa "ser em repouso" ou "ser agitado" a deixa calma ou agitada');
  specimenRow.hidden = !map.rewards;
  let climateRow: HTMLElement;
  /** Rebuilds the **clima** row for the map now: the climates of its pool only. */
  function syncClimateRow() {
    const next = climateRowOf(map.weather);
    climateRow.replaceWith(next);
    climateRow = next;
    doorsRow.hidden = !map.barriers;
    escapeRow.hidden = !map.rescue;
    hazardRow.hidden = !map.hazards;
    rewardRow.hidden = !map.rewards;
    specimenRow.hidden = !map.rewards;
  }
  const fallButton = h('button', {
    class: 'btn', type: 'button', text: 'derrubar o portador', onclick: () => fallCarrier(camera.position),
  });
  const time = createTimeControls(clock, 'estúdio: tempo');
  const studio = createStudio({
    canvas,
    camera,
    scene,
    distanceAhead: (eye, d, max) => collision.trace(eye.x, eye.y, eye.z, d.x, d.y, d.z, max)?.t ?? max,
    sceneState: () => ({
      map: map.id,
      weather: map.weather && climate !== 'auto' ? climate : null,
      eclipse: sky === 'auto' ? null : sky,
      gameMode: preview === 'none' ? null : preview,
      laptop: laptopStage,
      story: laptopStory,
      aura: aura === 'none' ? null : aura,
      carry: carrying === 'none' ? null : carrying,
      walk: carrierWalking,
      vest: carrierVest,
      // The gun as it is on screen: a walker always holds one, and the shot's viewer opens flying.
      gun: gunShown() ? 'show' : studio.gun === 'hide' ? 'hide' : 'auto',
      weapon: gunShown() ? weaponDef(weapon).tag : null,
    }),
    quality: () => quality,
    showScene,
    setClean,
    timeChanged: () => time.redraw(),
  }, clock, studioStart);
  /** A row that moves the view takes the camera back from a path first. */
  function taking<T>(set: (v: T) => void): (v: T) => void {
    return (v) => {
      studio.release();
      set(v);
    };
  }
  /** The laptop repaints its screen on the scene clock, so a paused scene rebuilds it to show another stage or story. */
  function rebuildLaptop() {
    if (preview === 'defuse') {
      activeScene?.dispose();
      activeScene = MODE_SCENES.defuse?.();
    }
    carrierLaptop?.group.removeFromParent();
    carrierLaptop?.dispose();
    carrierLaptop = undefined;
  }
  /** A pasted shot's `viewer` query names its scene: set it up as that URL opens it, then draw the rows that say so. */
  function showScene(query: string) {
    const request = viewerRequest('?viewer&' + query);
    if (!request) return;
    setMode('fly');
    const next = maps.find((m) => m.id === request.map);
    if (next) selectMap(next);
    selectClimate(climateChoicesOf(map.weather).find((c) => c.v === request.weather)?.v ?? 'auto');
    sky = request.eclipse ?? 'auto';
    skyPickedAt = Number.NEGATIVE_INFINITY;
    laptopStage = request.laptop ?? 'planted';
    laptopStory = Math.min(request.story ?? 0, SCENARIOS.length - 1);
    carrierWalking = request.walk;
    setSpectate('own');
    setAura(request.aura ?? 'none');
    setCarrying(request.carry ?? 'none');
    setCarrierVest(request.vest);
    resetPose();
    setPreview(request.gameMode ?? 'none');
    rebuildLaptop();
    if (request.studio.weapon !== null) selectWeapon(request.weapon);
    drawScenarioRows();
  }
  const scenarioRows = h('div');
  function drawScenarioRows() {
    gunToggle = checkRow('mostrar arma', 'arma em primeira pessoa', () => showGun, (v) => {
      showGun = v;
      resetStats();
    }, nothing);
    climateRow = climateRowOf(map.weather);
    scenarioRows.replaceChildren(group(
      'cenário',
      choiceRow('mapa', maps.map((v) => ({ v, label: v.name })), () => map, taking(selectMap), nothing),
      choiceRow<Mode>('movimento', [{ v: 'fly', label: 'voar' }, { v: 'walk', label: 'andar' }], () => mode, taking(setMode), nothing),
      weaponPicker('arma', WEAPONS, weapon, (id) => {
        // Picking a gun shows it, as the checkbox would, so the choice is seen at once.
        showGun = true;
        const box = gunToggle.querySelector('input');
        if (box) box.checked = true;
        resetStats();
        selectWeapon(id);
      }, undefined, () => weapon, true),
      choiceRow<JamMode>('defeitos', JAM_CHOICES, () => jamMode, (v) => {
        jamMode = v;
      }, nothing, 'só em andar: aleatório segue a chance da partida, sempre trava cada puxada'),
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'travar a arma agora', onclick: jamNow })),
      jamNote,
      choiceRow('gráficos', QUALITY_OPTIONS, () => quality, selectQuality, nothing),
      climateRow,
      doorsRow,
      escapeRow,
      hazardRow,
      rewardRow,
      specimenRow,
      choiceRow<SkyChoice>('céu', SKY_CHOICES, () => sky, taking((v) => {
        sky = v;
        skyPickedAt = sceneNow;
        aimAtSky();
      }), nothing, 'eclipse solar escurece o dia no meio do sol; eclipse lunar põe a lua de sangue na noite'),
      checkRow('sons do cenário', 'ambientes, fontes e a música das caixas', () => soundsOn, setSounds, nothing),
      rangeRow('campo de visão', { min: 40, max: 110, step: 1 }, () => baseFov, taking((v) => {
        baseFov = v;
      }), (v) => `${v}°`, nothing),
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'voltar ao início', onclick: taking(resetPose) })),
      gunToggle,
      choiceRow<EruptionChoice>('erupção', ERUPTION_CHOICES, () => eruption, taking(setEruption), nothing, 'o Vulcão: aviso, lava subindo, lava cobrindo e depois (fuligem); tocar erupção repete a sequência com o som. Só no Vulcão'),
      choiceRow<AuraMode>('aura', AURA_CHOICES, () => aura, setAura, nothing, 'um portador de Carrapeta à frente, com a aura da partida; Batata Quente põe o vermelho'),
      choiceRow<BurnMoment>('fogo', BURN_CHOICES, () => burn, setBurn, nothing, 'um portador em chamas, em um momento do fogo: pegando, correndo, agachado, deitado, cadáver ou saindo da lava; eu põe a borda de fogo na primeira pessoa'),
      checkRow('colete', 'o portador veste o colete, como quem tem armadura', () => carrierVest, setCarrierVest, nothing),
      choiceRow<SpectateChoice>('câmera de espectador', SPECTATE_CHOICES, () => spectate, taking(setSpectate), nothing, 'segue o portador como na partida: 1ª pessoa, 3ª pessoa travada, 3ª pessoa livre (o mouse orbita) ou visão geral. Câmera livre é o movimento voar. Minha volta a voar ou andar'),
      choiceRow<boolean>('portador', [{ v: false, label: 'parado' }, { v: true, label: 'andando' }], () => carrierWalking, (v) => {
        carrierWalking = v;
        carrierSeconds = 0;
      }, nothing, 'o boneco que as câmeras seguem: parado ou andando em volta'),
      buttonRow(fallButton),
      choiceRow<Carrying>('carregando', CARRYING_CHOICES, () => carrying, setCarrying, nothing, 'o portador leva nas costas a mochila do Eu Entrego ou o laptop do debug defusion'),
      choiceRow<ModePreview>('modo de jogo', MODE_PREVIEW_CHOICES, () => preview, taking(setPreview), nothing, 'o objetivo do modo na cena: laptop, mochilas, restaurante ou Carrapeta'),
      modeNote,
      choiceRow<LaptopStage>('laptop', LAPTOP_STAGE_CHOICES, () => laptopStage, (v) => {
        laptopStage = v;
        rebuildLaptop();
      }, nothing, 'só em debug defusion: a etapa do bug, com a tela sobre a vista ao desarmar'),
      choiceRow('história', SCENARIOS.map((s, i) => ({ v: i, label: s.title })), () => laptopStory, (v) => {
        laptopStory = v;
        rebuildLaptop();
      }, nothing, 'a história que o laptop conta, no debug defusion e no laptop carregado (carregando: laptop)'),
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'ir até o objetivo', onclick: taking(goToObjective) })),
      choiceRow<RainbowMode>('spray', RAINBOW_CHOICES, () => rainbowMode, (v) => {
        rainbowMode = v;
      }, nothing, 'cor do spray colocado com a tecla de spray'),
      buttonRow(h('button', { class: 'btn', type: 'button', text: 'limpar sprays', onclick: () => effects?.clearSprays() })),
      h('small', { class: 'hint', text: `Clique no cenário para entrar. Voar: WASD move, Espaço sobe, Ctrl desce e Shift acelera. Andar: WASD anda, Espaço pula, Ctrl agacha, Shift corre, clique esquerdo atira (numa arma travada, bate nela) e R recarrega. ${aimKey} mira nos dois modos: fecha o campo de visão da arma, abre a luneta das armas que têm uma e levanta o escudo. ${sprayKey} pinta a parede à frente, nos dois modos. Esc volta ao painel.` }),
    ));
  }

  const controls = h('div', {}, [time.element, studio.element, scenarioRows]);

  orientSun();
  resetPose();
  syncStandIn();
  syncEdge();
  holdCarrierFall();
  fallBurningCorpse();
  if (start.mode) setPreview(start.mode);
  if (reward !== 'none') selectReward(reward);
  drawScenarioRows();
  resize();
  studio.start();
  return {
    controls,
    /** Draws the time rows again, after a key changed the clock. */
    timeChanged: () => time.redraw(),
    overlays: [jamLine, auraEdge, laptopOverlay, scopeHost, eruptionBox],
    resize,
    /** `frame` is the scene clock's, `real` the page's: the free camera, the camera path and the sounds keep real time. */
    update(frame: SceneFrame, real: RealFrame) {
      const { now, dt } = frame;
      sceneNow = now;
      realNow = real.now;
      if (map.weather) {
        weatherMix(climateAt(now, climateCycle), levels);
        snowCover = climate === 'auto' ? snowCoverAt(map, now, 0)
          : stepSnowCover(snowCover ?? 0, levels.snow, levels.rain, levels.heat, snowCover === undefined ? Infinity : dt);
      }
      shotFx.update(now);
      auraElapsed += dt;
      if (!carrierCorpse?.parent) carrierCorpse = undefined;
      const followed = updateCarrier(now, dt);
      // A spectator camera does not walk or fly: the stand-in does, and the mouse only turns the free chase.
      const spectating = followed !== null && spectate !== 'own';
      if (spectating) {
        // The camera is placed below, from the stand-in.
      } else if (mode === 'walk') stepWalk(now, dt);
      else if (locked()) {
        pose = stepFly(pose, {
          forward: axis(pressed.has('KeyW'), pressed.has('KeyS')),
          right: axis(pressed.has('KeyD'), pressed.has('KeyA')),
          up: axis(pressed.has('Space'), either('ControlLeft', 'ControlRight')),
          fast: either('ShiftLeft', 'ShiftRight'),
        }, real.dt);
      }
      // Moving by hand takes the camera back from a path.
      const moving = mode === 'walk'
        ? (walkButtons(pressed, settings.bindings) & MOVE_BUTTONS) !== 0
        : FLY_CODES.some((code) => pressed.has(code));
      if (locked() && moving) studio.release();
      const path = studio.pathFrame(real.elapsed);
      // Flying, the camera stays where the path left it.
      if (path && mode === 'fly') {
        pose = path.pose;
        baseFov = path.fov ?? baseFov;
      }
      const eye: FlyPose = path?.pose ?? ((spectating && spectatorPose(spectate, followed, collision, map.bounds, pose)) || pose);
      camera.position.set(eye.x, eye.y, eye.z);
      camera.rotation.set(eye.pitch, eye.yaw, 0, 'YXZ');
      applyAim(real.dt);
      if (path?.fov !== undefined && path.fov !== camera.fov) {
        camera.fov = path.fov;
        camera.updateProjectionMatrix();
      }
      studio.frame(camera, real.elapsed);
      followShadow(world.sun, eye.x, eye.z, sunDir);
      world.sky.position.copy(camera.position);
      applyLight(now);
      syncEruption(now, dt);
      syncVolcanoLife(now, dt);
      const facing = camera.getWorldDirection(new THREE.Vector3());
      escapeScene?.update(dt, camera.position);
      hazardScene?.update(dt, camera.position);
      rewardScene?.update(reward, dt, camera.position, followed ?? undefined, specimen);
      world.setBlackout(doors === 'dark' ? 1 : 0, dt, now / 1000);
      world.setBarriers(doorStates, Math.round(now / TICK_MS), doors !== 'dark');
      world.setNitrogen(undefined, dt, now / 1000);
      world.update(dt, Math.round(now / TICK_MS), camera.position, { x: facing.x, z: facing.z, seconds: dt });
      if (world.watching()) {
        // Walking, the visitor is the walker in their own stance; flying, a standing figure under the camera.
        const feet = mode === 'walk' ? player : { x: eye.x, y: eye.y - STANCES[STANCE.STAND].eye, z: eye.z, stance: STANCE.STAND };
        visitor[0].x = feet.x;
        visitor[0].y = feet.y;
        visitor[0].z = feet.z;
        visitor[0].aim = STANCES[feet.stance].aimBody;
        world.watch(visitor, sightLine);
      }
      if (sfx) {
        const f = lookDirection(eye.yaw, eye.pitch);
        sfx.setListener(camera.position.x, camera.position.y, camera.position.z, f.x, f.y, f.z);
      }
      loops?.update(real.dt, camera.position);
      effects?.update(dt, (x, y, z) => Math.max(0, collision.groundBelow(x, y, z, 0)));
      activeScene?.update(now, auraElapsed, dt);
      fallButton.disabled = !standIn?.root.parent || !!carrierCorpse?.parent;
      const look = auraLook(aura);
      if (look.wearing && standIn) {
        auraView ??= new CarrapetaView(scene);
        auraView.update(STAND_IN_STATE, standIn.root.visible ? standIn.root : undefined, auraElapsed, QUALITY[quality], look.frenzy);
      }
      updateBurn(dt);
      if (spectate !== 'own' || (!gunShown() && gunWeapon === undefined)) return;
      const gun = getGun();
      gun.setQuality(quality);
      if (gunWeapon !== weapon) {
        gun.setWeapon(weapon);
        gunWeapon = weapon;
      }
      if (gun.camera.aspect !== camera.aspect) {
        gun.camera.aspect = camera.aspect;
        gun.camera.updateProjectionMatrix();
      }
      if (mode === 'walk') animateGun(gun, player, dt);
      else animateIdle(gun, dt);
    },
    draw() {
      // The first-person edge fire stands in the gun's scene, so it is drawn with the gun when a burn is on screen.
      const edgeFire = burn === 'self' || burn === 'leave';
      if (gunShown()) getGun().renderScopeLens(renderer, scene, camera);
      renderer.render(scene, camera);
      if (gunShown() || edgeFire) getGun().render(renderer);
    },
    dispose() {
      studio.dispose();
      setClean(false, false);
      shotFx.clear();
      listeners.abort();
      jamLine.remove();
      auraEdge.remove();
      scopeHost.remove();
      activeScene?.dispose();
      activeScene = undefined;
      laptopOverlay.remove();
      dropCarryViews();
      auraView?.dispose();
      auraView = undefined;
      burnFire?.dispose();
      burnFire = undefined;
      burnEdge?.dispose();
      burnEdge = undefined;
      dropEruptionViews();
      dropVolcanoLife();
      eruptionBox.remove();
      effects?.clear();
      standIn?.root.removeFromParent();
      standIn?.dispose();
      standIn = undefined;
      if (locked()) document.exitPointerLock();
      onLock(false);
      loops?.dispose();
      loops = undefined;
      sfx?.dispose();
      sfx = undefined;
      escapeScene?.dispose();
      hazardScene?.dispose();
      rewardScene?.dispose();
      disposeWorld();
    },
  };
}
