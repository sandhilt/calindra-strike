import { clearFallSide, fallSpec } from './render/corpse-fall.ts';
import { stationMusicBuffer } from './music/audio-buffer.ts';
import {
  BTN,
  ZOMBIE_TEAM,
  ZOMBIE_TSUNAMI_WARNING_MS,
  antidoteAt,
  inTerminalReach,
  RF_COUGH,
  RF_FALLEN,
  type AlarmEvent,
  type InfectionEvent,
  type ZombieSnapshot,
  IDLE_WARNING_LEAD_MS,
  isActiveCommand, waitsOutRound,
  type Readiness,
  isTeamMode,
  PLAYER_RADIUS,
  type SpectatorInfo,
  type Cmd,
  CMDS_PER_PACKET_MAX,
  VOTE_OPTION_COUNT,
  CollisionWorld,
  DEG,
  LEAN_OFFSET_UNITS,
  type GameEvent,
  type GameMode,
  INTERP_DELAY_MS,
  liftClockTick,
  magCapacity,
  MODE_LABEL,
  type CarrapetaSnapshot,
  respawnTicksOf,
  type MapDef,
  bombPlaces,
  ctfBases,
  defuseBases,
  type MatchInfo,
  PLAYER_COLORS,
  radioLine,
  radioMenuById,
  teamPair, type TeamPair,
  zpcQuoteAt,
  zpcSeries,
  ZPC_BALANCE_STEP_DEFAULT_MS,
  LUNCH_COLLEAGUES,
  ZOOM_SENSITIVITY_RATIO,
  PROTOCOL_VERSION,
  type PlayerState,
  hasPlayerPoints, type EliminationSnapshot,
  RF_ALIVE,
  RF_DROP,
  RF_GROUND,
  RF_PROTECT,
  RF_RELOAD,
  RF_SLIDE,
  RF_SPRINT,
  RF_ZOOM,
  RF_AIM,
  RF_GOLD,
  RF_SHIELD,
  RF_SHIELD_UP,
  RF_VEST,
  shieldRaised,
  priceOf,
  type BuyRefusal,
  type ResultRow,
  type RosterEntry,
  type SpectatorEntry,
  STAND_EYE,
  STAMINA_MAX,
  STANCE,
  STANCES,
  type ServerMsg,
  type ShotInfo,
  type VoteInfo,
  type DayCycle,
  type DayPhase,
  dayCycleAt,
  eclipseAt,
  moonPhaseAt,
  type Eclipse,
  type MoonPhase,
  dayCycleTarget,
  cycleWeaponSlot,
  ANTIDOTE_COOLDOWN_SECONDS,
  TICK_MS,
  TICK_RATE,
  WEAPON,
  type WeaponDef,
  type WeaponCategory,
  type WeaponId,
  applyCmd,
  snowCoverAt,
  refillReserve,
  bombStandBox,
  clamp,
  computeSpread,
  copyState,
  createPlayerState,
  encodeCmd,
  getMap,
  waterSurfaceAt,
  liftAt,
  rayHitbox,
  recoilOffset,
  shellsToLoad,
  stanceFromFlags,
  unpackState,
  weaponDef,
  weaponSlot,
  useChoice,
  USE_HEIGHT_UNITS,
  liftCab,
  type BaseEvent,
  type BaseHarmEvent,
  type AircraftKind,
  AIRCRAFT_KINDS,
  AIRCRAFT_SPECS,
  type BarrierBox,
  type BaseHazards,
  type EscapeEvent,
  type EscapeRows,
  type EscapeView,
  type HazardEvent,
  type HazardRows,
  type HazardState,
  type BaseRewards,
  type RewardEvent,
  type RewardRows,
  type RewardState,
  escapeChoice,
  escapeStateOf,
  readEscape,
  ruleId,
  type BaseRefusal,
  type BaseSnapshot,
  type BaseTable,
  type BaseUser,
  type BaseWorld,
  type CardId,
  type Lift,
  type LiftOrder,
  type UseChoice,
  SPECIMEN_NAMES,
} from '@calindra-strike/shared';
import { baseTableOf, baseViewOf, lowestFloorOf, type BaseView } from './base/sync.ts';
import { escapeAnswerLine, missingLine, pickUseLine, type UseLine } from './base/escape-prompts.ts';
import { fieldRadioLine } from './base/radio-desk.ts';
import { RadioDeskSync } from './base/radio-desk-sync.ts';
import { CODE_RED_VOICE, CodeRedVoice } from './base/code-red-voice.ts';
import { EscapeSync } from './base/escape-sync.ts';
import { escapeRideCameraPose } from './base/escape-camera.ts';
import { activeHarms, CrowdGate, crowdShare, escapeNotice, HARM_CAUSE, HARM_SHOW_MS, type HarmIcon, type HarmShown, NOTICE_COLOUR, type EscapeNotice } from './base/escape-texts.ts';
import { viewerUnderwater } from './base/underwater.ts';
import { BaseHandProps } from './render/base-hand-props.ts';
import { EscapeScene } from './render/base-escape-scene.ts';
import { crawlRoofsOf } from './render/civilian-pose.ts';
import { turretRound } from './render/base-turrets.ts';
import { HazardsView } from './render/base-hazards.ts';
import { RewardsView } from './render/base-rewards.ts';
import { HazardBodyLook } from './render/hazard-body.ts';
import {
  HazardSync, hazardMetersOf, hazardPicturesOf, hazardQuakeOffset, hazardSolidsOf, hazardStateOf, hulksOf, tickAt,
} from './base/hazard-sync.ts';
import type { BodyHazard } from '@calindra-strike/shared';
import {
  FIRE_CRACKLE_SECONDS, FLOOD_RUSH_SECONDS, geigerRate, HAZARD_METER_COLOUR, hazardCountdownLine, hazardMeterLabel, hazardNotice,
  hazardSound, hazardSpot, hazardUseLine, mineWarning, roomSpot, type HazardSound,
} from './base/hazard-texts.ts';
import { RewardSync, rewardHud } from './base/reward-sync.ts';
import { rewardPrompt } from './base/reward-prompts.ts';
import {
  armingLine, findChime, FIND_CHIME_REPEAT_SECONDS, rewardChips, rewardNotice, rewardSound, rewardSpot, sandboxBanner, type RewardSound,
} from './base/reward-texts.ts';
import { CAB_NOTICE_MS, cabLine, callLine, canCallCab, inCabOf, LIFT_ANSWER_WINDOW_MS, LIFT_CALL_REACH_UNITS, usePrompt, zombiePanelLine, type CallState } from './base/prompts.ts';
import { accessGranted, askingName, BLACKOUT_CAPTION, blackoutCountdown, brokenText, CARD_META, cardPicked, deniedText, liftRefusalText, POWER_BACK_CAPTION, spotName, stopName } from './base/texts.ts';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Settings } from '../settings.ts';
import { Hud, type BaseHud, type FeedInvolvement, type LeaderRow, type Marker, type ScoreRow, type SpectatorBar } from '../ui/hud.ts';
import { formatCountdown } from '../ui/countdown.ts';
import { AMBIENT_VOICES, DROWN_GURGLE_SECONDS, Sfx, type RotorLoop } from './audio.ts';
import { trainHornAt, trainPose, TRAIN_ENGINE_OFFSET_UNITS, type ToyTrain, type TrainPose } from './render/toy-train.ts';
import { NearbyLoops, ambientEmitters, SAME_FLOOR_UNITS } from './nearby-loops.ts';
import { DogBarks, dogHunts } from './dog-barks.ts';
import { HazardLoops, hazardSourcesOf } from './hazard-loops.ts';
import { StationTracks } from './station-tracks.ts';
import { radioMenuKey, type OpenRadioMenu, type RadioKeyResult } from './radio-menu.ts';
import { buttonKeepsKey, isBackKey, numberedMenuItem } from './weapon-menu.ts';
import { ARMOR_BOUGHT_NOTICE, BUY_ARMOR_CODE, ZPC_CHART_POINTS, ZPC_CHART_STEP_MS, ZPC_HUD_REFRESH_MS, armorOffer, armorRefusal, buyHint, spendableZpc, offeredWeapons, buyCursorRow, buyMenuKey, buyMenuPage, buyNavKey, buyRows, groupedBuyKey, rebuyRefusal, refusalText, type BuyChoice, type BuyCursor, type BuyMenuView } from './zpc.ts';
import { RADIO_VOICE, createSpeaker } from './speech.ts';
import { killCallOf } from './streak-tier.ts';
import { type Bindings, actionBindingLabel, mouseBinding } from './bindings.ts';
import { Input } from './input.ts';
import { ReloadPlayback } from './reload-playback.ts';
import type { Connection } from './net.ts';
import { BLACK_FRIDAY_PITCH, BLACK_FRIDAY_TAG, DEFUSE_BANNER_MS, useRefusal, beepIntervalMs, bombMessage, bombRole, bombStatus, bombView, carryNotice, defuseBannerScene, defuseProgress, fuseUrgency, plantProgress, scoreUnit, type BombView, type DefuseBanner } from './bomb.ts';
import { flagViews, flagMessage, flagStatus, flagAlerts, type FlagView, type FlagViewer } from './flags.ts';
import { DEATH_BANNER_MS, deathBannerFaded } from './death-banner.ts';
import { dropPanelAltitude } from './drop-panel.ts';
import { leadBanner } from './lead-banner.ts';
import { EXPRESS_BANNER, expressStatus, expressTag } from './express.ts';
import { ERUPTION_FLOOD_HEIGHT_UNITS } from '@calindra-strike/shared';
import { eruptionTension, floodEndedAt, neonLevel } from './eruption-timeline.ts';
import { eruptionBanner, eruptionBannerMs, eruptionCalmBanner, eruptionIdle, eruptionMood, eruptionViewOf, drainShareOf, floodSecondsOf, floodShare, quakeOffset, sootCover, type EruptionMood, type EruptionView } from './eruption.ts';
import { SHEET_UNITS, createCraterGlow, createEruptionLava, type CraterGlow, type EruptionLava } from './render/eruption-lava.ts';
import { VolcanoLife } from './render/volcano-life-view.ts';
import { LavaSplashes } from './render/lava-splash-view.ts';
import { SPLASHES_PER_ROUND, firstLavaHit, impactInLava, lavaBoxesOf, type Vec3 } from './lava-splash.ts';
import { GURGLE_SECONDS, lavaBubbling, nearestLavaDrain } from './lava-gurgle.ts';
import { floodReaches } from '@calindra-strike/shared';
import { nearestFieldRadio, radioWantsHelicopter } from '@calindra-strike/shared';
import { weatherVolumeFromWelcome } from '@calindra-strike/shared';
import { SMALL_ERUPTION_HEARD_UNITS, SmallEruptions } from './render/volcano-life.ts';
import type { VolcanoFrame } from './render/world.ts';
import { ashSpot, eruptionBursts } from './eruption-fx.ts';
import { eruptionSmoke } from './eruption-timeline.ts';
import { gradeForEruption } from './render/eruption-look.ts';
import { DrainCue } from './render/lava-drain-look.ts';
import { roundBanner, roundEndsMatch, roundJustEnded } from './round-banner.ts';
import { isFallen } from './fallen.ts';
import { roundClockSeconds } from './round-clock.ts';
import { BombRenderer, type CarrierPose } from './render/bomb.ts';
import { DeliveryTargetView } from './render/delivery-target.ts';
import { FlagsView, paintsSides } from './render/flags.ts';
import { ColleaguesView } from './render/colleagues.ts';
import { signCanvas } from './render/store-signs.ts';
import { followersOf, followersText, lunchAnnouncement, LUNCH_RUSH_PITCH, LUNCH_RUSH_TAG, lunchMessage, lunchRole, lunchStatus, lunchView, type LunchView } from './lunch.ts';
import { LunchTargetView, type LunchTarget } from './render/lunch-target.ts';
import { MODE_BRIEFS, briefKey, keepsModeBrief } from './mode-brief.ts';
import { CARRAPETA_GOLD, CARRAPETA_SYMBOL, carrapetaFeed, carrapetaRole, carrapetaStatus, compareScoreRows, weaponAmmo } from './carrapeta.ts';
import { CarrapetaView } from './render/carrapeta.ts';
import { BurnView } from './render/burning-view.ts';
import { BurnEdge } from './render/burning-edge.ts';
import { burnEdgeLevel, burnLean, burnStature, type BurnLean } from './render/burning-look.ts';
import { BURN_CORPSE_SECONDS, BURN_FADE_SECONDS, BURN_GROW_SECONDS, BURN_SCREEN_FADE_SECONDS, BURN_SCREEN_GROW_SECONDS, batchPulse, burnsAt, floodAt, stepLevel } from './burning.ts';
import type { Stance } from '@calindra-strike/shared';
import { friendlyFireMarker } from './friendly-fire.ts';
import { AirdropView } from './render/airdrop.ts';
import { LootView } from './render/loot.ts';
import { lootHint } from './loot-hint.ts';
import { JAM_TAUNT, jamNotice } from './jam-notice.ts';
import { SHIELD_SPARK_HEIGHT_UNITS, blockCue, shieldSpark } from './shield-view.ts';
import { sinceRap } from './render/jam-anim.ts';
import { SuppliesView } from './render/supply.ts';
import { SUPPLY_LOOKS, supplyKindOfEvent } from './render/supply-look.ts';
import { Avatar, playerLook, uniformLook, type AvatarLook } from './render/avatar.ts';
import { camoFor } from './render/uniforms.ts';
import type { GroundAt } from './render/debris-sim.ts';
import { Wader } from './wading.ts';
import { Effects } from './render/effects.ts';
import { remoteShotOrigin, ShotFx } from './render/shot-fx.ts';
import { SUPPRESSED_FLASH_SCALE, TURRET_ROUND } from './render/fx-tuning.ts';
import { FPS_HINT_TEXT, FpsHintWatch } from './fps-hint.ts';
import { LightRt, readGpuFacts } from './render/light-rt.ts';
import { QUALITY, renderPixelRatio, type Quality } from './render/quality.ts';
import { DAY_EXPOSURE, type DayLook, buildLooks, createLook, dimForSolarEclipse, lookAt, viewHemiScale } from './render/day-look.ts';
import { easeShelter, gradeForWeather, shelterWeather } from './render/weather-look.ts';
import { advanceCloudDrift, createCloudDrift } from './render/cloud-drift.ts';
import { fogVisibility } from './render/fog-visibility.ts';
import { flashLevel } from './render/weather-motion.ts';
import { RtGovernor } from './render/rt-governor.ts';
import { AUTO_RT_START, INTEGRATED_RT_START, RT, resolveRtChoice, rtLabel, type RtLevel } from './render/rt-levels.ts';
import { INTEGRATED_GPU_TIP, lightRtSupported } from './render/rt-support.ts';
import { surfaceOf } from './surface.ts';
import { Panting } from './panting.ts';
import { weatherBedLevels } from './weather-bed.ts';
import { NO_OUTFIT, lavaDrains, onDuct, type OutfitId } from '@calindra-strike/shared';
import { avatarsNeedRebuild, sidesRepainted } from './look-rebuild.ts';
import { AntidoteView } from './render/antidote.ts';
import { hazardEdges, HazardEdgeOverlay, NO_EDGES } from './hazard-edges.ts';
import { SickOverlay, sickView, DOWN_EYE_SHARE, DOWN_ROLL_RAD, type Sickness, type SickView } from './sick-view.ts';
import { CoughChoir, type Cougher } from './cough-choir.ts';
import { ZombieTalkCues } from './zombie-talk.ts';
import { ZombieTalkBubble } from './render/zombie-talk-bubble.ts';
import { isHealthyPrey, spawnsOnFoot, talkHeard, type ZombieTalkRow } from '@calindra-strike/shared';
import { infectionHud, rebootProgress, senseFade, ZOMBIE_MOON, zombiePrompt, zombieRespawnLeft, zombieRole, zombieSkyCycle, zombieStatus, tsunamiStatus } from './zombie.ts';
import { ALARM_SECONDS, ALARM_SPEECH, ALARM_WAILS, alarmCaption, alarmTitle } from './alarm.ts';
import { createLightning, createWeatherCycle, createWeatherMix, lightningAt, roundClimateAt, scheduledClimateOf, thunderDelaySeconds, weatherMix, type Lightning, type WeatherCycle, type WeatherMix, type WeatherPoolId } from '@calindra-strike/shared';
import { lootFromRow, type LootSpot } from '@calindra-strike/shared';
import { pistolLoading, type PistolHand } from './render/dual-pistols.ts';
import { PodiumScene } from './render/podium.ts';
import { DesertWeatherCall, GALE_CALL, GaleCall } from './weather-call.ts';
import { FollowedViewTracker } from './render/follow-view.ts';
import { BOT_FIRING_HOLD_SECONDS, visualSprint } from './render/run-pose.ts';
import { armReplay, interpolate, playerSnap, replayAt, ReplayHistory, sampleReplay, showDeathVignette, type Replay, type Snap } from './spectate/replay.ts';
import { bombActivity } from './spectate/activity.ts';
import { spectatorRows } from './spectate/board.ts';
import { type CameraMode, type FollowedPlayer, type Pose, NO_FREE_KEYS, chasePose, eyePose, freeKeysFrom, mouseLooks, nextCameraMode, overviewPose, stepFreeCam } from './spectate/camera.ts';
import { type SpectatorAction, scrollsPage, spectatorAction, stepTarget } from './spectate/controls.ts';
import { canRunSpectatorAction, canWatchEliminationRound, deathLookTarget, deathSpectateTargets, defaultWatchTeam, type DeathLookCandidate } from './spectate/death.ts';
import { ViewModel } from './render/viewmodel.ts';
import { weaponSkin, type WeaponSkin } from './render/weapons3d.ts';
import { weaponIcon } from './render/weapon-icons.ts';
import { isLavaKill } from './lava-kill.ts';
import { LEAN_ROLL_RAD, SPRINT_FOV_KICK_DEG, movementEye, stepBlend } from './render/movement-pose.ts';
import { easeFov } from './render/zoom.ts';
import { RAINBOW_PAINT } from './render/spray-look.ts';
import { ADS_BLEND_SECONDS, type AimState, aimFovFor, aimSensitivityScale, crosshairFor, csToVertical, gunHidden, scopeOverlay, type ScopeOverlay, watchedFov } from './render/ads-view.ts';
import { saveScreenshot } from '../screenshot.ts';
import { unloadGuard } from './unload-guard.ts';
import { type WorldView, applyShadowQuality, buildWorld, followShadow } from './render/world.ts';
import { WORLD_FAR_UNITS, WORLD_NEAR_UNITS } from './render/world-camera.ts';

const DEFUSE_DEATH_CAM_MS = 2_000;
// Typing rhythm of the bug keyboard while planting or defusing, in ms between keystrokes.
const KEYSTROKE_MIN_MS = 55;
const KEYSTROKE_JITTER_MS = 90;

/** One per page, so the performance suggestion shows at most once however many matches are joined. */
const performanceHint = new FpsHintWatch();

/** The sense mark floats over the head of whoever it is on (units above the feet). */
const SENSE_MARK_UNITS = 84;

interface Remote {
  id: number;
  /** Height of the body the security cameras aim at, from the stance last seen (units above the feet). */
  watchAim: number;
  avatar: Avatar;
  buf: Snap[];
  visible: boolean;
  last: THREE.Vector3;
  speed: number;
  step: number;
  ground: boolean;
  dropping: boolean;
  sliding: boolean;
  /** The run pose drawn last frame (visualSprint); feeds its hysteresis. */
  running: boolean;
  /** Elapsed time of the last shot or hammer swing, for the bot run pose. */
  firedAt: number;
  reload: ReloadPlayback;
  wader: Wader;
  /** Zombie process: the server ms this player was first seen coughing, 0 while it is not. */
  coughAt: number;
  /** Burn level 0 to 1 and the fire's tilt and stature (`stepRemoteBurn`). */
  burn: number;
  burnTilt: BurnLean;
  burnHeight: number;
  /** The ice block and the tremble a hazard leaves on the figure (`HazardBodyLook`). */
  hazardLook: HazardBodyLook;
}

export interface Welcome {
  spectator: SpectatorInfo | null;
  id: number;
  time: number;
  roster: RosterEntry[];
  spectators: SpectatorEntry[];
  match: MatchInfo;
  maxPlayers: number;
  token: string;
  ready: Readiness;
  idleKickMs: number | null;
  idleKickWarmupMs: number | null;
  /** WEATHER_VOLUME_MAX from the server; absent from a server that predates it (the default applies). */
  weatherVolumeMax?: number;
}

export interface PodiumData {
  mode: GameMode;
  featured: ResultRow[]; // who stands on the podium (TDM: best of the winning team)
  results: ResultRow[]; // full ranking, including both teams
  myId: number;
  winner: number; // TDM winning team, -1 draw / FFA
  teams: number[];
  myTeam: number;
  /** The realms the two sides played as in this match, team 0 first. */
  sides: TeamPair;
  colorFor: (r: ResultRow) => string;
  vote: VoteInfo | null;
}

export type TeamPanel =
  | { kind: 'player'; team: number; canSwitch: boolean; sides: TeamPair }
  | { kind: 'spectator' };

export interface UiHooks {
  /** Asks the shell to swap this spectator connection for a player one. */
  joinGame(): void;
  showClickToPlay(show: boolean): void;
  showMenu(show: boolean, panel?: TeamPanel | null): void;
  showPodium(data: PodiumData | null, next: string): void;
  /** The ZupoCoin buy menu, or null to hide it. */
  showBuy(view: BuyMenuView | null): void;
  /** In an economy match the loadout selectors are locked and name the buy key; null unlocks them. */
  setLoadoutLock(buyKey: string | null): void;
  updateVotes(counts: number[], mine: number): void;
  updatePodiumCountdown(seconds: number): void;
  /** Seconds left to confirm "pronto" before the server kicks the player, null once confirmed. */
  updateReadyCountdown(seconds: number | null): void;
  disconnected(reason: string, code: number): void;
}

const v3 = new THREE.Vector3();
const v3b = new THREE.Vector3();
/** How long the calm line stays on the banner once the flood is over, in ms (tuning value). */
const ERUPTION_CALM_MS = 4000;
const fogDepthV = new THREE.Vector3();
const fogFwdV = new THREE.Vector3();
const paneAt = new THREE.Vector3();
const fxPoint = new THREE.Vector3();
const shotOrigin = new THREE.Vector3();
/** A face this upright is a floor: a round that ends on one may end in the flood's sheet. */
const FLOOR_NORMAL_Y = 0.5;
const shotMuzzle = new THREE.Vector3();
const shotEnd = new THREE.Vector3();
const fxDir = new THREE.Vector3();

/** Shooter key of the local player in the per-shooter gun effects; remote players use their id. */
const LOCAL_SHOOTER = -1;
/** Units in front of the camera where a viewmodel point is re-created in the world scene. */
const VIEWMODEL_MUZZLE_FX_DISTANCE_UNITS = 30;
const VIEWMODEL_MAGAZINE_FX_DISTANCE_UNITS = 22;
/** Half-width of the floor probe under a magazine or casing. */
const DEBRIS_PROBE_HALF_SIZE_UNITS = 2;
/** The kill feed line when the light starts heading for a phase. */
const DAY_PHASE_NOTICE: Readonly<Record<DayPhase, string>> = { day: 'amanheceu', afternoon: 'fim de tarde', night: 'anoitecendo…' };

const stationTracks = new StationTracks<AudioBuffer>((src) => fetch(src));

/** How often the weather bed (rain hiss, wind) is updated, in ms: the HUD rate, not per frame. */
/** A roof this far above the viewer still shelters them (units, tuning value). */
const ROOF_REACH_UNITS = 600;
/** Reward sounds with no place in the world: only the player who made them hears them. */
const OWN_REWARD_SOUNDS: ReadonlySet<RewardSound> = new Set(['deploy', 'pickup', 'beep', 'denied', 'click']);
const WEATHER_BED_REFRESH_MS = 250;

export class ClientGame {
  readonly renderer: THREE.WebGLRenderer;
  readonly input: Input;
  readonly hud: Hud;
  readonly sfx: Sfx;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(74, 1, WORLD_NEAR_UNITS, WORLD_FAR_UNITS);
  private readonly effects: Effects;
  private readonly view: ViewModel;
  private readonly podium = new PodiumScene();
  private readonly shotFx = new ShotFx();
  private readonly muzzleLight = new THREE.PointLight('#ffcf8a', 0, 420, 0);
  private world: WorldView | null = null;
  private nearbyLoops: NearbyLoops | null = null;
  private toyTrain: ToyTrain | undefined;
  private heardTrainHornAt = -Infinity;
  private readonly trainHornPose: TrainPose = { x: 0, y: 0, z: 0, yaw: 0 };
  private collision!: CollisionWorld;
  private map!: MapDef;
  private readonly panting = new Panting();
  private mapIndex = -1;
  private dayLooks: Record<DayPhase, DayLook> | null = null;
  private readonly dayLook = createLook();
  private readonly dayCycle: DayCycle = { phase: 'day', next: 'afternoon', blend: 0 };
  /** Zombie process: the sky last lit was a round's, so the pause after it holds that look (`updateDayLight`). */
  private zombieSky = false;
  private dayLit = false;
  private readonly eclipse: Eclipse = { kind: null, depth: 0, progress: 0 };
  private readonly cloudDrift = createCloudDrift();
  private moonShown: MoonPhase | null = null;
  /** The weather of the map now: graded into the look every frame, handed to the world and the sound. */
  private readonly weatherCycle: WeatherCycle = createWeatherCycle();
  private readonly predictionWeatherCycle: WeatherCycle = createWeatherCycle();
  private readonly predictionWeatherLevels: WeatherMix = createWeatherMix();
  private readonly galeCall = new GaleCall();
  private readonly desertWeatherCall = new DesertWeatherCall();
  private readonly weatherLevels: WeatherMix = createWeatherMix();
  /** On the base, how far the viewer is under a roof (`easeShelter`), and when it was last eased. */
  private shelter = 0;
  private shelterAt = 0;
  private readonly lightning: Lightning = createLightning();
  private readonly lightningProbe: WeatherCycle = createWeatherCycle();
  private lightningHeard = -1;
  private weatherBedAt = 0;
  private screenshotPending = false;
  private dayAnnounced: DayPhase | null = null;

  readonly myId: number;
  private readonly names = new Map<number, { name: string; personal: string; team: number; bot: boolean; outfit: OutfitId; wave: boolean }>();
  private myVote = -1;
  private voteCounts: number[] = [];
  private teamScores = [0, 0];
  private readonly online = new Set<number>();
  private readonly scores = new Map<number, { kills: number; deaths: number; ping: number; streak: number; hs: number; points: number }>();
  match: MatchInfo;

  private readonly me: PlayerState = createPlayerState();
  private readonly serverState: PlayerState = createPlayerState();
  private prev = new THREE.Vector3();
  private spectator: SpectatorInfo | null;
  /** Until 'ready' is sent the player stays out of the world. */
  private ready: Readiness;
  private readonly idleKickMs: number | null;
  private readonly idleKickWarmupMs: number | null;
  /** Phase the idle clock last ran in: the server restarts it when the match starts. */
  private idlePhase: MatchInfo['phase'] | null = null;
  /** Local mirror of the server's idle clock, only to warn before the kick. */
  private lastActiveAt = performance.now();
  private idleWarned = false;
  private lastCmdYaw = 0;
  private lastCmdPitch = 0;
  private followedId = -1;
  private cameraMode: CameraMode = 'first';
  private roundWatchTeam: 0 | 1 | null = null;
  private activeWatchTeam = -1;
  /** Where the spectator camera stood last frame: the start of the free camera and the view while nobody can be followed. */
  private spectatorPose: Pose = { x: 0, y: 700, z: 0, yaw: 0, pitch: -0.6 };
  private readonly heldKeys = new Set<string>();
  private readonly followedView = new FollowedViewTracker();
  private viewColorFor = -1;
  private alive = false;
  private pending: Cmd[] = [];
  private outbox: Cmd[] = [];
  private seq = 0;
  private correction = new THREE.Vector3();
  private eye = STAND_EYE;
  private spectatorEye = STAND_EYE;
  private eyeTargetId = -1;
  private punch = 0;
  /** Linear 0..1 blend of the aim down sights of the player on screen (me, or the followed player), shared by the gun, the overlay and the crosshair. */
  private aimT = 0;
  private readonly aimView: AimState = { zoom: 0, aiming: false, blend: 0 };
  private stepAcc = 0;
  private readonly localWader = new Wader();
  private readonly localReload = new ReloadPlayback();

  private readonly remotes = new Map<number, Remote>();
  /** The other players in the latest snapshot's `ps` rows, which hold only living players. Read for the fallen fade. */
  private readonly aliveRemotes = new Set<number>();
  private flags: FlagView[] = [];
  private expressUntil = 0;
  /** The volcano now: its phase and the server time it ends, or null while quiet (`er` and the eruption events). */
  private eruption: EruptionView | null = null;
  /** The server time the last flood ended, so the soot clears from it. 0 before any flood on this map. */
  private lastFloodEndMs = 0;
  /** Whether the lava grates' hiss has played for the current flood's end. */
  private readonly drainCue = new DrainCue();
  private eruptionKey = '';
  private eruptionSecond = -1;
  private lava: EruptionLava | undefined;
  /** The crater's vent, where the lava blocks and the embers come from. */
  private crater: THREE.Vector3 | undefined;
  private craterGlow: CraterGlow | undefined;
  /** The living volcano's particles (not built on performance) and the small eruptions, read from the match seed. */
  private volcanoLife: VolcanoLife | undefined;
  private lavaSplashes: LavaSplashes | undefined;
  private smallEruptions: SmallEruptions | undefined;
  private smallHeard = -1;
  private readonly reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  private flagRenderer?: FlagsView;
  private deliveryIndex?: number;
  private readonly deliveryView = new DeliveryTargetView();
  private flagBaseSpots: readonly { x: number; y: number; z: number }[] = [];
  /** The last leader the server announced in this match, in the mode's own key space (a team index in team modes). */
  private leadHolder: number | null = null;
  private lunch: LunchView | null = null;
  private colleaguesView?: ColleaguesView;
  private lunchTargetView?: LunchTargetView;
  /** The live match whose mode was last explained (`briefKey`). */
  private briefed: string | null = null;
  private carrapeta: CarrapetaSnapshot | null = null;
  private carrapetaView?: CarrapetaView;
  /** The fire on burning bodies and the first-person screen's edge (`updateBurn`), built when the first fire is needed. */
  private burnView?: BurnView;
  private burnEdge?: BurnEdge;
  /** The first-person fire this frame: its level (0 to 1) and the lava pulse, for the edge drawn after the view is known. */
  private burnScreen = 0;
  private burnPulse = 0;
  /** The local player's burn level, 0 to 1, and the time until the next crackle. */
  private localBurn = 0;
  private burnCrackleIn = 0;
  private announcedCarrapeta = false;
  private announcedFrenzy = false;
  /** The `endsAt` of the round last announced: it changes once per round. */
  private announcedLunchRound = 0;
  private bomb: BombView | null = null;
  private announcedBombRound = '';
  private bombBases!: ReturnType<typeof defuseBases>;
  private bombRenderer?: BombRenderer;
  private nextBombBeepAt = 0;
  private defuseVariant = 0;
  private defuseBanner: DefuseBanner | null = null;
  private lastButtons = 0;
  private nextKeystrokeAt = 0;
  private readonly airdrops = new Map<number, AirdropView>();
  /** The loot bags of LMS and Gincana: the view draws them, the list feeds the USE hint. */
  private lootView: LootView | null = null;
  private lootSpots: readonly LootSpot[] = [];
  private suppliesView: SuppliesView | null = null;
  private antidoteView: AntidoteView | null = null;
  /** Per antidote cabinet of the map: whether it holds a dose now (zombie process). */
  private antidoteReady: boolean[] = [];
  /** Per antidote cabinet: the server ms it holds its next dose, 0 while it holds one. */
  private antidoteAgainAt: readonly number[] = [];
  /** Zombie process: the round the server last sent (`zu`), null while none plays. */
  private zombieRound: ZombieSnapshot | null = null;
  /** Zombie process: the viewer's own meter (`inf`), absent until a claw lands. */
  private infection: [percent: number, until: number] | undefined;
  /** The base's places and state, from each snapshot; null on a map without base systems (see `base/sync.ts`). */
  private baseTable: BaseTable | null = null;
  private base: BaseView | null = null;
  /** The floor under the whole map, the clamp for bodies and debris (`lowestFloorOf`). */
  private lowestFloor = 0;
  /** Where each card kind was last seen, from the cards on the floor and from denials: the spot a missing card names. */
  private readonly cardSeen = new Map<CardId, number>();
  /** The last lift order the player sent and when: a refusal that follows it is the cab's, not a door's. */
  private liftOrder: { order: LiftOrder; at: number } | null = null;
  /** The refusal of the last lift order, shown in the cab for a while. */
  private cabRefusal: { text: string; until: number } | null = null;
  /** Server ms the blackout ends at, from the last snapshot's countdown; 0 while the power is on. */
  private blackoutEndsAt = 0;
  /** The escape by helicopter on the base: its snapshots, its scene, the crowd rule of its sounds, and the harm shown last. */
  private readonly escape = new EscapeSync();
  /** The base's two-way radio: the desk's lines, the caption, the static and the station's duck. Made with the sound. */
  private desk: RadioDeskSync | null = null;
  private escapeScene?: EscapeScene;
  /** The console radar's blips from the last snapshot: the zombies a living human near a console may see on it, absent otherwise. */
  private radarBlips: readonly (readonly [number, number])[] | null = null;
  private readonly escapeCrowd = new CrowdGate();
  private harmShown: { readonly icon: string; readonly word: string; readonly until: number } | null = null;
  /** Every harm on show, one per icon, so two kinds of harm read together beside the health bar. */
  private readonly harmsShown = new Map<HarmIcon, HarmShown>();
  /** The base's hazards: the snapshots' rows aged to the clock, their view, the rule state read from them, and the rubble that blocks. */
  private readonly hazards = new HazardSync();
  private hazardsView?: HazardsView;
  private hazardState: HazardState | null = null;
  private hazardSolids: readonly BarrierBox[] = [];
  private hazardsShown = false;
  /** The crowd rule of the hazards' sounds, the timers of the ones that repeat, and the Geiger counter's next click. */
  private readonly hazardCrowd = new CrowdGate();
  private readonly hazardTimers = new Map<string, number>();
  /** The base's rewards: their snapshot aged to the clock, their view, the find that chimed last, and the crowd rule of their sounds. */
  private readonly rewards = new RewardSync();
  private rewardsView?: RewardsView;
  /** Seconds until the hidden find's chime may sound again (`chimeFind`). */
  private findChimeIn = 0;
  /** The viewer's dog barks while a zombie is in its reach (`dog-barks.ts`). */
  private readonly dogBarks = new DogBarks(Math.random);
  /** The continuous sounds of the hazards that run: sprinklers in a sealed room, a leak, a loose cable (`hazard-loops.ts`). */
  private readonly hazardLoops = new HazardLoops((source) => this.sfx.ambientLoop(source.voice, source));
  private readonly rewardCrowd = new CrowdGate();
  private geigerDue = 0;
  private rotorLoop?: RotorLoop;
  /** Whether each passing aircraft was in the air at the last frame, so its sound starts once per pass. */
  private flying: Record<AircraftKind, boolean> = { jet: false, heli: false };
  /** Zombie process: the server ms the viewer's own cough began, 0 while they are not coughing. */
  private myCoughAt = 0;
  /** The server ms the viewer fell infected, 0 while they are not on the floor. */
  private myFallAt = 0;
  /** Who got up as a zombie, and the server ms they did. */
  private readonly risenAt = new Map<number, number>();
  private sickOverlay?: SickOverlay;
  private hazardEdgeOverlay?: HazardEdgeOverlay;
  /** What the free hand shows on a map with card doors: built with the map. */
  private handProps?: BaseHandProps;
  private readonly choir = new CoughChoir();
  /** Zombie process: the line on the air (`zt`), its cues, and the caption that shows it over the speaker. */
  private talkRow: ZombieTalkRow | null = null;
  private readonly talkCues = new ZombieTalkCues();
  private readonly talkBubble = new ZombieTalkBubble();
  /** Whether each supply stand of the map is full, from the last snapshot. */
  private supplyFull: boolean[] = [];

  private clockOffset = 0;
  private rtt = 0;
  private gotPong = false;
  private accum = 0;
  private lastFrame = 0;
  private tickCount = 0;
  private running = true;
  private raf = 0;
  private lastPing = 0;
  private fps = 0;
  private fpsAcc = 0;
  private fpsN = 0;
  private appliedQuality: Quality | null = null;
  private lastBeep = -1;

  private elimination?: EliminationSnapshot;
  /** Round wins per winner (player id or team index) this match, counted from the pauses seen; a late joiner misses earlier ones. */
  private readonly roundWins = new Map<number, number>();
  private history?: ReplayHistory;
  private replay: Replay = { kind: 'off' };
  private deathAt = 0;
  /** Replays turned off for the rest of this match with Shift and the skip key. Never saved. */
  private replaysMuted = false;
  /** The respawn delay the server announced with the kill, when it is longer than the mode's usual one. */
  private deathWaitMs: number | undefined;
  private deathPos = new THREE.Vector3();
  private killerId = -1;
  /** The player the death camera is turned to, kept while they stay in view. */
  private deathLookId = -1;
  private scoreboardOpen = false;
  /** The spectators the Tab board lists, from the welcome and every spectators message. */
  private spectators: SpectatorEntry[] = [];
  private controlLabels: ReturnType<typeof matchControlLabels>;
  private chatOpen = false;
  private radioMenu: OpenRadioMenu = null;
  /** The ZupoCoin balance from the server's wallet events; null until the first one, and always in a match without the economy. */
  private wallet: number | null = null;
  private buyOpen = false;
  private buyUntil: number | null = null;
  /** The server's reason for the last purchase it refused, shown in the open menu. */
  private buyNotice = '';
  private buyCategory: WeaponCategory | null = null;
  /** The keyboard position on the current buy menu page. */
  private buyCursor: BuyCursor = { row: 0, gold: false };
  /** The last offer this player bought in the match, for the rebuy key; null until a purchase. */
  private lastBought: BuyChoice | null = null;
  /** Set when the rebuy key asked the server, so its answer shows as a line even with the menu closed. */
  private rebuyAsked = false;
  private economyHudAt = 0;
  private readonly speakRadio = createSpeaker(RADIO_VOICE, 'radio');
  private readonly speakCodeRed = createSpeaker(CODE_RED_VOICE, 'radio');
  private readonly codeRedVoice = new CodeRedVoice();
  private podiumActive = false;
  /** The graphics card can run the light ray-marched lighting; cleared for good if it ever throws. */
  private lightRtAvailable = false;
  private lightRt: LightRt | null = null;
  private lightRtLevel: RtLevel = 'off';
  /** What `auto` runs: lowered by the frame-time governor and kept for the rest of the match. */
  private rtCeiling: RtLevel = AUTO_RT_START;
  private integratedGpu = false;
  private toldAboutGpu = false;
  private readonly rtGovernor = new RtGovernor();
  private inLift = false;
  private menuOpen = false;
  private elapsed = 0;

  constructor(
    private readonly container: HTMLElement,
    private readonly net: Connection,
    private settings: Settings,
    welcome: Welcome,
    private readonly ui: UiHooks,
  ) {
    this.spectator = welcome.spectator;
    this.ready = welcome.spectator ? { kind: 'confirmed' } : welcome.ready;
    this.idleKickMs = welcome.spectator ? null : welcome.idleKickMs;
    this.idleKickWarmupMs = welcome.spectator ? null : welcome.idleKickWarmupMs;
    this.myId = welcome.id;
    this.match = welcome.match;
    this.syncLoadoutLock();
    this.clockOffset = welcome.time - performance.now();

    this.renderer = new THREE.WebGLRenderer({ antialias: QUALITY[settings.quality].antialias, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = DAY_EXPOSURE;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.autoClear = true;
    const facts = readGpuFacts(this.renderer);
    this.lightRtAvailable = lightRtSupported(facts);
    this.integratedGpu = facts.integrated;
    if (facts.integrated) this.rtCeiling = INTEGRATED_RT_START;
    container.append(this.renderer.domElement);
    this.renderer.domElement.tabIndex = -1;

    this.controlLabels = matchControlLabels(settings.bindings);
    this.input = new Input(this.renderer.domElement, settings.bindings);
    this.input.sensitivity = settings.sensitivity;
    this.input.onPress = (code) => this.onBoundPress(code);
    this.input.onKey = (code, down, e) => this.onKey(code, down, e);
    this.hud = new Hud(container, settings.bindings);
    this.sfx = new Sfx(settings.volume, settings.soundPack);
    this.desk = new RadioDeskSync(this.sfx);
    this.sfx.setMusicVolume(settings.musicVolume);
    this.sfx.setWeatherVolume(weatherVolumeFromWelcome(welcome.weatherVolumeMax));
    this.sfx.setAnnouncer(settings.announcer);
    this.effects = new Effects(this.scene);
    this.view = new ViewModel(PLAYER_COLORS[settings.color], settings.quality);
    this.view.setLeftHanded(settings.leftHanded);
    this.applyQuality();
    this.scene.add(this.camera, this.muzzleLight, this.talkBubble.sprite);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, { size: QUALITY[settings.quality].envMapPx }).texture;
    this.view.setEnvironment(env);
    this.podium.scene.environment = env;
    this.podium.scene.environmentIntensity = 0.4;
    pmrem.dispose();
    if (import.meta.env.DEV) (window as unknown as { __game: ClientGame }).__game = this;

    this.spectators = welcome.spectators;
    this.setRoster(welcome.roster);
    this.loadMap(this.match.map);

    net.onMessage((m) => this.onMessage(m));
    net.onClose((code, reason) => {
      if (!this.running) return;
      this.running = false;
      this.clearReplay();
      this.hud.setDeathCamera(false, false);
      this.hideBuy();
      if (document.pointerLockElement) document.exitPointerLock();
      const why =
        reason === 'policy' ? 'Conexão encerrada pelo servidor (tráfego inválido).' : code === 1006 ? 'A conexão caiu.' : reason || 'Desconectado do servidor.';
      this.ui.disconnected(why, code);
    });

    this.renderer.domElement.addEventListener('click', (ev) => {
      if (this.replay.kind !== 'off') {
        this.skipReplay('Mouse1', ev.shiftKey);
        return;
      }
      if (this.watching()) { this.onSpectatorClick(); return; }
      if (this.menuOpen || this.chatOpen) return;
      if (!this.input.locked) { void this.requestPlay(); return; }
      if (this.canDeathSpectate()) this.stepTarget(1);
    });
    this.renderer.domElement.addEventListener('mousedown', (e) => {
      if (this.replay.kind !== 'off' && !this.menuOpen && !this.chatOpen) {
        // Input listens on document. Consume a bound mouse button before it becomes a held jump.
        const code = mouseBinding(e.button);
        if (this.input.matches('jump', code)) {
          e.stopPropagation();
          e.preventDefault();
          if (e.button !== 0) this.skipReplay(code, e.shiftKey); // the primary button is consumed by click
        }
        return;
      }
      if (e.button !== 2 || this.menuOpen || this.chatOpen) return;
      if (this.deadWatchingRound() ? this.cameraMode === 'free' : !this.canDeathSpectate()) return;
      this.stepTarget(-1);
    });
    this.renderer.domElement.addEventListener('contextmenu', (e) => {
      if (this.watching()) {
        e.preventDefault();
        if (this.spectator && !this.menuOpen && !this.chatOpen && this.cameraMode !== 'free') this.stepTarget(-1);
        return;
      }
      if (this.menuOpen || this.chatOpen || !this.canDeathSpectate()) return;
      e.preventDefault();
    });
    this.hud.onSpectate = (action) => this.runSpectatorAction(action);
    // The podium is HTML over the canvas, so the canvas handlers above never see a right click on it. Text fields keep their menu.
    document.addEventListener('contextmenu', (e) => {
      if (this.podiumActive && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault();
    });
    document.addEventListener('pointerlockchange', this.onLockChange);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('beforeunload', this.onBeforeUnload);
    this.hud.chatInput.addEventListener('keydown', this.onChatKey);
    this.onResize();
    this.ui.showClickToPlay(!this.spectator);
    if (this.match.phase === 'podium') this.enterPodium(this.match);
    this.lastFrame = performance.now();
    performanceHint.restart();
    this.rtGovernor.restart();
    this.raf = requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ setup

  private onBeforeUnload = (e: BeforeUnloadEvent): void => {
    // browsers reserve Ctrl+W, so keydown cannot cancel it; the leave-site prompt is the only guard (crouch + forward closes the tab otherwise)
    if (unloadGuard.shouldPrompt(this.running)) {
      e.preventDefault();
      e.returnValue = '';
    }
  };

  private onResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.renderer.setSize(w, h, false);
    this.lightRt?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.view.camera.aspect = w / h;
    this.view.camera.updateProjectionMatrix();
    this.podium.resize(w, h);
  };

  private onBlur = (): void => {
    this.heldKeys.clear();
  };

  private onLockChange = (): void => {
    if (!this.running) return;
    if (!this.input.locked) this.setRadioMenu(null); // losing the pointer (Esc) closes the radio menu
    if (this.input.locked) {
      this.hideBuy();
      this.menuOpen = false;
      this.ui.showMenu(false);
      this.ui.showClickToPlay(false);
      this.sfx.resume();
    } else if (this.spectator || (this.deadWatchingRound() && !mouseLooks(this.cameraMode))) {
      // Switching to a fixed camera releases the pointer without opening the menu.
      this.heldKeys.clear();
    } else if (!this.chatOpen && !this.podiumActive && !this.buyOpen) {
      this.heldKeys.clear();
      this.scoreboardOpen = false;
      this.menuOpen = true;
      this.ui.showMenu(true, this.teamPanel());
    }
  };

  async requestPlay(): Promise<void> {
    this.sfx.resume();
    if (this.spectator) { this.menuOpen = false; this.ui.showMenu(false); return; }
    this.confirmReady();
    if (this.deadWatchingRound()) {
      this.menuOpen = false;
      this.ui.showMenu(false);
      this.ui.showClickToPlay(false);
      if (!mouseLooks(this.cameraMode)) return;
    }
    await this.input.lock();
  }

  private confirmReady(): void {
    if (this.ready.kind === 'confirmed') return;
    this.ready = { kind: 'confirmed' };
    this.net.send({ t: 'ready' });
    this.ui.updateReadyCountdown(null);
  }

  applySettings(s: Settings): void {
    this.settings = s;
    if (!s.deathReplay) this.clearReplay();
    if (s.quality !== this.appliedQuality) {
      this.applyQuality();
      this.onResize();
    }
    this.applyLightRt(this.wantedRtLevel());
    if (this.controlLabels.bindings !== s.bindings) {
      this.controlLabels = matchControlLabels(s.bindings);
      this.input.setBindings(s.bindings);
      this.hud.setBindings(s.bindings);
    }
    this.input.sensitivity = s.sensitivity;
    this.view.setLeftHanded(s.leftHanded);
    this.sfx.setVolume(s.volume);
    this.sfx.setMusicVolume(s.musicVolume);
    this.sfx.setAnnouncer(s.announcer);
    if (this.sfx.setPack(s.soundPack)) this.sfx.shot(s.primary, null, false);
    this.syncLoadoutLock();
    // The server ignores a loadout in an economy match, and its selectors are locked, so none is sent there.
    if (!this.spectator && !this.match.economy) this.net.send({ t: 'loadout', primary: s.primary });
  }

  /** The parts of a tier that can change mid-match. Edge smoothing needs a new renderer, so it waits for the next join. */
  private applyQuality(): void {
    const quality = this.settings.quality;
    const profile = QUALITY[quality];
    const trainMotionChanged = (this.appliedQuality === 'high') !== profile.toyTrainMotion;
    const tierChanged = this.appliedQuality !== null && this.appliedQuality !== quality;
    this.appliedQuality = quality;
    if (tierChanged) {
      this.buildVolcano();
      this.rebuildBurnView();
    }
    if (trainMotionChanged && this.toyTrain) this.resetNearbyLoops();
    this.renderer.setPixelRatio(renderPixelRatio(profile, window.devicePixelRatio));
    this.applyLightRt(this.wantedRtLevel());
    this.effects.setQuality(quality);
    this.view.setQuality(quality);
    this.escapeScene?.setQuality(profile);
    this.hazardsView?.setQuality(profile);
    this.rewardsView?.setQuality(profile);
    if (this.world) {
      applyShadowQuality(this.world.sun, profile);
      this.world.setQuality(profile);
    }
    this.bombRenderer?.setScreenRefreshMs(profile.laptopScreenRefreshMs);
  }

  /** Says how to ride once on entering a lift that moves by itself; a called one names its keys on the hint line. */
  private hintLift(hud: Hud, lift: Lift | undefined): void {
    if (lift && !lift.called && !this.inLift) hud.info('elevador: espere no vão, ele sobe e desce sozinho e para em cada andar');
    this.inLift = lift !== undefined;
  }

  /** Once per session, when frames are slow on an integrated card: the discrete one is usually a setting away. */
  private tellAboutIntegratedGpu(): void {
    if (!this.integratedGpu || this.toldAboutGpu) return;
    this.toldAboutGpu = true;
    this.hud.info(INTEGRATED_GPU_TIP);
  }

  /** The level the player chose (or `auto` settled on), on a tier that has the pass. */
  private wantedRtLevel(): RtLevel {
    return QUALITY[this.settings.quality].lightRt ? resolveRtChoice(this.settings.lightRt, this.rtCeiling) : 'off';
  }

  /** Builds the ray-marched lighting at a level for a card that can run it, and tears it down for `off`. A level change rebuilds it. */
  private applyLightRt(level: RtLevel): void {
    const profile = this.lightRtAvailable ? RT[level] : null;
    if (!profile) {
      this.lightRt?.dispose();
      this.lightRt = null;
      this.lightRtLevel = 'off';
      return;
    }
    if (this.lightRt && this.lightRtLevel === level) return;
    this.lightRt?.dispose();
    this.lightRt = null;
    this.lightRtLevel = 'off';
    this.rtGovernor.restart();
    try {
      this.lightRt = new LightRt(this.renderer, this.scene, this.camera, this.container.clientWidth || 1, this.container.clientHeight || 1, profile);
      this.lightRtLevel = level;
    } catch {
      this.lightRtAvailable = false;
    }
  }

  /** A closed map is lit once: the hour, the moon and the eclipses never reach it. */
  private lightIndoors(world: WorldView, look: DayLook): void {
    this.dayLit = true;
    world.applyLook(look);
    this.renderer.toneMappingExposure = look.exposure;
    this.view.setLighting(look.hemiSky, look.hemiGround, look.sun, look.sunIntensity, viewHemiScale(this.map.theme, look, look));
  }

  /** Lights the world for the shared clock's phase. Settled phases cost nothing, a transition only rewrites values. */
  private updateDayLight(world: WorldView): void {
    const looks = this.dayLooks;
    if (!looks) return;
    if (this.map.theme.indoors) {
      if (!this.dayLit) this.lightIndoors(world, looks.day);
      return;
    }
    const now = this.serverNow();
    const round = this.zombieRound;
    // Between two rounds of zombie process the sky keeps the last round's look, so it does not jump back to the clock.
    if (!round && this.zombieSky && this.match.mode === 'zumbi' && this.match.phase === 'live') return;
    const cycle = this.dayCycle;
    const settled = this.dayLit && cycle.blend === 0;
    const before = cycle.phase;
    const eclipse = this.eclipse;
    const wasEclipsed = eclipse.depth > 0;
    let moon: MoonPhase;
    if (round) {
      Object.assign(cycle, zombieSkyCycle(round, now));
      eclipse.kind = null;
      eclipse.depth = 0;
      eclipse.progress = 0;
      moon = ZOMBIE_MOON;
    } else {
      dayCycleAt(now, cycle);
      eclipseAt(now, eclipse);
      moon = moonPhaseAt(now);
    }
    // The round's own alarm tells the dusk, so the clock's phase is not announced over it. Leaving the round resets the
    // announcer silently, so the clock's current phase is not announced as news either.
    if (this.zombieSky && !round) this.dayAnnounced = null;
    this.zombieSky = round !== null;
    if (!round) this.announceDayPhase(dayCycleTarget(cycle));
    const mood = eruptionMood(this.eruption, now, this.lastFloodEndMs);
    if (settled && cycle.blend === 0 && cycle.phase === before && !wasEclipsed && eclipse.depth === 0 && moon === this.moonShown && !this.map.weather && eruptionIdle(mood)) return;
    this.moonShown = moon;
    this.dayLit = true;
    const look = this.dayLook;
    lookAt(look, looks, cycle);
    gradeForEruption(look, mood);
    const solar = eclipse.kind === 'solar' ? eclipse.depth : 0;
    dimForSolarEclipse(look, solar);
    if (this.map.weather) this.lightWeather(world, look, now, this.map.weather);
    world.setSky(moon, eclipse.kind === 'lunar' ? eclipse.depth : 0, solar, eclipse.progress);
    world.applyLook(look);
    this.renderer.toneMappingExposure = look.exposure;
    this.view.setLighting(look.hemiSky, look.hemiGround, look.sun, look.sunIntensity, viewHemiScale(this.map.theme, look, looks.day));
  }

  /**
   * Grades the look into the weather of the map now and hands its levels to the world. A strike flashes the light for a
   * moment and its thunder is queued once, when it is first seen, timed by its distance.
   */
  private lightWeather(world: WorldView, look: DayLook, now: number, pool: WeatherPoolId): void {
    const seed = this.match.weatherSeed ?? 0;
    // A zombie process round is a clear day until its first zombie rises (`roundClimateAt`).
    const climateAt = roundClimateAt(scheduledClimateOf(pool, seed), this.zombieRound?.phase === 'calm');
    climateAt(now, this.weatherCycle);
    if (this.galeCall.step(this.weatherCycle) && !this.podiumActive) {
      this.hud.announce(GALE_CALL);
      this.sfx.galeCall();
    }
    const desertWarning = this.desertWeatherCall.step(
      pool === 'desert' && this.zombieRound && this.zombieRound.phase !== 'calm' && !this.podiumActive
        ? this.weatherCycle
        : null,
    );
    if (desertWarning) this.hud.announce(desertWarning);
    weatherMix(this.weatherCycle, this.weatherLevels);
    if (this.map.rescue) this.shelterViewer(now);
    world.setWeather(this.weatherLevels, snowCoverAt(this.map, now, seed), now);
    world.setClouds(this.weatherLevels.cloud, advanceCloudDrift(this.cloudDrift, this.weatherLevels.wind, now));
    const struck = lightningAt(now, this.lightning, climateAt, this.lightningProbe);
    const { lightning } = this.weatherLevels;
    if (struck && lightning > 0 && this.lightning.strike !== this.lightningHeard) {
      this.lightningHeard = this.lightning.strike;
      const delay = thunderDelaySeconds(this.lightning.distanceUnits, this.lightning.sinceMs);
      if (delay !== null) this.sfx.thunder(this.lightning.distanceUnits, this.lightning.azimuth, delay);
    }
    const flash = struck ? flashLevel(this.lightning.sinceMs) * lightning : 0;
    gradeForWeather(look, this.weatherLevels, flash);
  }

  /** The base's closed rooms and storeys keep the sandstorm and the fog outside. */
  private shelterViewer(now: number): void {
    const eye = this.camera.position;
    const roofed = this.collision.trace(eye.x, eye.y, eye.z, 0, 1, 0, ROOF_REACH_UNITS) !== null;
    this.shelter = easeShelter(this.shelter, roofed, (now - this.shelterAt) / 1000);
    this.shelterAt = now;
    shelterWeather(this.weatherLevels, this.shelter);
  }

  /**
   * The weather bed follows the map at the HUD rate and falls silent where the map has none or on the podium. It runs
   * every frame before the podium takes over the frame, so the podium never keeps the last round's level.
   */
  private updateWeatherBed(now: number): void {
    if (now < this.weatherBedAt) return;
    this.weatherBedAt = now + WEATHER_BED_REFRESH_MS;
    this.sfx.setWeatherBed(weatherBedLevels(!!this.map.weather, this.podiumActive || this.match.phase === 'podium', this.weatherLevels));
  }

  private announceDayPhase(target: DayPhase): void {
    if (target === this.dayAnnounced) return;
    if (this.dayAnnounced !== null) this.hud.info(DAY_PHASE_NOTICE[target]);
    this.dayAnnounced = target;
  }

  private drawScene(): void {
    this.renderScene();
    if (!this.screenshotPending) return;
    this.screenshotPending = false;
    // The drawing buffer is only readable in the frame that drew it, so the picture is taken right after the render.
    saveScreenshot(this.renderer.domElement, new Date());
  }

  private renderScene(): void {
    if (this.lightRt) {
      try {
        this.lightRt.render();
        return;
      } catch {
        this.lightRtAvailable = false;
        this.applyLightRt('off');
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  private setRoster(roster: RosterEntry[]): void {
    this.online.clear();
    for (const [id, name, color, team, bot, outfit = NO_OUTFIT, wave] of roster) {
      const prev = this.names.get(id);
      this.names.set(id, { name, personal: PLAYER_COLORS[color] ?? '#f0f0f0', team, bot: bot === 1, outfit, wave: wave === 1 });
      this.online.add(id);
      if (id !== this.myId && prev && (prev.team !== team || prev.outfit !== outfit)) this.dropAvatar(id); // rebuilt next snapshot in the new team colour and outfit
    }
    for (const id of [...this.remotes.keys()]) if (!this.online.has(id)) this.dropAvatar(id);
    this.view.setSleeveColor(this.nameOf(this.myId).color);
    this.viewColorFor = -1;
  }

  private createRemote(id: number): Remote {
    const n = this.nameOf(id);
    const avatar = new Avatar(n.name, n.color, this.lookFor(id));
    const r: Remote = {
      id, watchAim: STANCES[STANCE.STAND].aimBody, avatar,
      buf: [], visible: false, last: new THREE.Vector3(), speed: 0, step: 0,
      ground: true, dropping: false, sliding: false, running: false, firedAt: -Infinity,
      reload: new ReloadPlayback(), wader: new Wader(), coughAt: 0, burn: 0, burnTilt: { x: 0, z: 0 }, burnHeight: 1,
      hazardLook: new HazardBodyLook(avatar.root),
    };
    this.scene.add(r.avatar.root);
    this.remotes.set(id, r);
    return r;
  }

  /** How a player is drawn: the uniform of their side in zombie process, their outfit everywhere else. */
  private lookFor(id: number, team = this.names.get(id)?.team ?? -1): AvatarLook {
    if (this.match.mode === 'zumbi') return team === ZOMBIE_TEAM ? uniformLook('zombie') : uniformLook('task-force', camoFor(id));
    return playerLook(this.names.get(id)?.outfit ?? NO_OUTFIT, this.map.festive === true, isTeamMode(this.match.mode));
  }

  private dropAvatar(id: number): void {
    const r = this.remotes.get(id);
    if (!r) return;
    this.scene.remove(r.avatar.root);
    r.avatar.dispose();
    r.hazardLook.dispose();
    this.remotes.delete(id);
  }

  /** Display identity: team colour in TDM, personal colour in free-for-all. */
  private feedInvolvement(killerId: number, victimId: number): FeedInvolvement {
    if (victimId === this.myId) return 'death';
    return killerId === this.myId ? 'kill' : null;
  }

  private nameOf(id: number): { name: string; color: string; team: number } {
    const n = this.names.get(id);
    if (!n) return { name: `#${id}`, color: '#9b9b94', team: -1 };
    const color = isTeamMode(this.match.mode) && n.team >= 0 ? this.teams()[n.team].color : n.personal;
    return { name: n.name, color, team: n.team };
  }

  get myTeam(): number {
    return this.names.get(this.myId)?.team ?? -1;
  }

  private isTeammate(id: number): boolean {
    const t = this.myTeam;
    return isTeamMode(this.match.mode) && t >= 0 && this.names.get(id)?.team === t;
  }

  teamPanel(): TeamPanel | null {
    if (this.spectator) return { kind: 'spectator' };
    if (!isTeamMode(this.match.mode) || this.myTeam < 0) return null;
    let mine = 0;
    let other = 0;
    for (const id of this.online) {
      const t = this.names.get(id)?.team;
      if (t === this.myTeam) mine++;
      else if (t === 1 - this.myTeam) other++;
    }
    return { kind: 'player', team: this.myTeam, canSwitch: this.match.phase !== 'podium' && !(this.match.phase === 'live' && this.match.mode === 'gincana') && this.match.mode !== 'zumbi' && other < mine, sides: this.teams() };
  }

  switchTeam(): void {
    if (this.spectator) return;
    const st = this.teamPanel();
    if (st?.kind === 'player' && st.canSwitch) this.net.send({ t: 'team', team: 1 - st.team });
  }

  /** The CTF backpacks and their stands exist only in CTF matches; every other mode builds no flag view. */
  private syncFlagView(): void {
    const wanted = this.match.mode === 'ctf';
    // The backpacks are painted once, so a match with other realms rebuilds them.
    if (this.flagRenderer && !paintsSides(this.flagRenderer.colors, this.teams())) {
      this.deliveryView.group.removeFromParent();
      this.flagRenderer.dispose();
      this.flagRenderer = undefined;
    }
    if (wanted && !this.flagRenderer) {
      this.flagRenderer = new FlagsView(this.flagBaseSpots, this.teams());
      this.scene.add(this.flagRenderer.group, this.deliveryView.group);
    } else if (!wanted && this.flagRenderer) {
      this.deliveryView.group.removeFromParent();
      this.flagRenderer.dispose();
      this.flagRenderer = undefined;
    }
  }

  /** Whom the backpack warnings are about: nobody for a spectator, before a team, or outside a live match. */
  private flagViewer(): FlagViewer | null {
    if (this.spectator || this.match.phase !== 'live' || this.myTeam < 0) return null;
    return { team: this.myTeam, id: this.myId, alive: this.alive };
  }

  private resetNearbyLoops(): void {
    this.nearbyLoops?.dispose();
    this.nearbyLoops = new NearbyLoops(ambientEmitters(this.map.props, QUALITY[this.settings.quality].toyTrainMotion), (at) => {
      if (at.kind === 'noise') return this.sfx.ambientLoop(at.voice, at);
      if (this.settings.musicVolume === 0) return;
      const track = stationTracks.get(at.station);
      if (track.kind === 'ready') return this.sfx.trackLoop(track.buffer, at, at.station, this.serverNow(), stationTracks.bpmOf(at.station));
      if (track.kind === 'idle') void stationTracks.load(at.station, (data) => this.sfx.ctx.decodeAudioData(data), (station) => stationMusicBuffer(this.sfx.ctx, station));
    }, () => this.serverNow());
  }

  private updateTrainHorn(): void {
    if (!this.toyTrain || !QUALITY[this.settings.quality].toyTrainMotion) return;
    const now = this.serverNow();
    const at = trainHornAt(now);
    if (at <= this.heardTrainHornAt) return;
    this.heardTrainHornAt = at;
    const hornWindowMs = 250;
    if (now - at > hornWindowMs) return;
    const listener = this.camera.position;
    const pose = this.trainHornPose;
    trainPose(pose, this.toyTrain, at, TRAIN_ENGINE_OFFSET_UNITS);
    if (Math.abs(listener.y - pose.y) > SAME_FLOOR_UNITS) return;
    if (Math.hypot(listener.x - pose.x, listener.y - pose.y, listener.z - pose.z) <= AMBIENT_VOICES.toyTrain.audibleUnits) this.sfx.toyTrainHorn(pose);
  }

  /** The volcano's extras of the current map on the current tier, replacing any it had. A part the tier lacks is not built. */
  private buildVolcano(): void {
    this.disposeVolcano();
    const tier = QUALITY[this.settings.quality];
    if (this.map.erupts === true) {
      this.lava = createEruptionLava(this.map, tier);
      this.scene.add(this.lava.mesh);
    }
    if (this.crater && tier.eruptionFx > 0) {
      this.craterGlow = createCraterGlow(this.crater);
      this.scene.add(this.craterGlow.sprite);
    }
    if (this.crater && this.map.erupts === true && tier.volcanoLife > 0) {
      this.volcanoLife = new VolcanoLife(this.map, this.crater, tier);
      this.scene.add(this.volcanoLife.root);
    }
    if (tier.lavaSplash > 0 && lavaBoxesOf(this.map).length > 0) {
      this.lavaSplashes = new LavaSplashes(tier.lavaSplash);
      this.scene.add(this.lavaSplashes.root);
    }
  }

  private disposeVolcano(): void {
    this.lava?.mesh.removeFromParent();
    this.lava?.dispose();
    this.lava = undefined;
    this.craterGlow?.sprite.removeFromParent();
    this.craterGlow?.dispose();
    this.craterGlow = undefined;
    this.volcanoLife?.dispose();
    this.volcanoLife = undefined;
    this.lavaSplashes?.dispose();
    this.lavaSplashes = undefined;
  }

  private loadMap(index: number): void {
    if (index === this.mapIndex) return;
    this.clearReplay();
    this.shotFx.clear();
    this.mapIndex = index;
    this.map = getMap(index);
    this.collision = new CollisionWorld(this.map);
    this.baseTable = baseTableOf(this.map);
    this.base = null;
    this.cardSeen.clear();
    this.cabRefusal = null;
    this.lowestFloor = lowestFloorOf(this.map);
    this.spectatorPose = overviewPose(this.map.bounds);
    this.world?.dispose();
    this.world = buildWorld(this.map, this.scene, QUALITY[this.settings.quality]);
    this.handProps?.dispose();
    this.handProps = this.map.access ? new BaseHandProps() : undefined;
    if (this.handProps) this.view.camera.add(this.handProps.group);
    this.escapeScene?.dispose();
    this.escape.clear();
    this.codeRedVoice.reset();
    this.escapeScene = this.map.rescue ? new EscapeScene(this.map.rescue, QUALITY[this.settings.quality], crawlRoofsOf(this.map.boxes)) : undefined;
    if (this.escapeScene) {
      this.escapeScene.group.visible = false;
      this.scene.add(this.escapeScene.group);
    }
    this.hazardsView?.dispose();
    this.hazardsView = this.map.hazards ? new HazardsView(this.map.hazards, QUALITY[this.settings.quality]) : undefined;
    if (this.hazardsView) this.scene.add(this.hazardsView.group);
    this.hazards.clear();
    this.hazardState = null;
    this.hazardSolids = [];
    this.hazardsShown = false;
    this.hazardTimers.clear();
    this.rewardsView?.dispose();
    this.rewardsView = this.map.rewards ? new RewardsView(this.map.rewards, QUALITY[this.settings.quality]) : undefined;
    if (this.rewardsView) {
      this.rewardsView.group.visible = false;
      this.scene.add(this.rewardsView.group);
    }
    this.rewards.reset();
    this.findChimeIn = 0;
    this.geigerDue = 0;
    this.flying = { jet: false, heli: false };
    this.rotorLoop?.stop();
    this.rotorLoop = this.map.rescue ? this.sfx.rotorLoop(this.map.rescue.helicopterPad) : undefined;
    this.burnView?.dispose();
    this.burnView = undefined;
    this.burnEdge?.dispose();
    this.burnEdge = undefined;
    this.localBurn = 0;
    const vent = this.map.props.find((prop) => prop.kind === 'volcanoSmoke');
    this.crater = vent?.kind === 'volcanoSmoke' ? new THREE.Vector3(vent.x, vent.y, vent.z) : undefined;
    this.buildVolcano();
    this.smallHeard = -1;
    this.eruption = null;
    this.lastFloodEndMs = 0;
    this.drainCue.clear();
    this.eruptionKey = '';
    this.toyTrain = this.map.props.find((prop) => prop.kind === 'toyTrain');
    this.heardTrainHornAt = -Infinity;
    this.resetNearbyLoops();
    this.dayLooks = buildLooks(this.map.theme);
    this.hud.setMarkerAccent(this.map.theme.accent);
    this.dayLit = false;
    this.lightningHeard = -1;
    this.weatherBedAt = 0;
    this.sfx.silenceWeather();
    for (const a of this.airdrops.values()) {
      this.scene.remove(a.group);
      a.dispose();
    }
    this.airdrops.clear();
    this.suppliesView?.dispose();
    this.antidoteView?.dispose();
    this.lootView?.dispose();
    this.lootView = new LootView(this.map.theme.accent);
    this.scene.add(this.lootView.group);
    this.lootSpots = [];
    this.suppliesView = new SuppliesView(this.map.supplies);
    this.scene.add(this.suppliesView.group);
    this.supplyFull = this.map.supplies.map(() => true);
    this.antidoteView = new AntidoteView(this.map.antidotes ?? []);
    this.scene.add(this.antidoteView.group);
    this.showAntidotes();
    this.antidoteReady = (this.map.antidotes ?? []).map(() => true);
    this.flags = [];
    this.deliveryIndex = undefined;
    this.deliveryView.update(null);
    this.deliveryView.group.removeFromParent();
    this.setExpress(0);
    this.bomb = null;
    this.announcedBombRound = '';
    const groundY = (x: number, z: number) => this.collision.groundBelow(x, this.map.dropHeight, z, PLAYER_RADIUS);
    const bases = [...ctfBases(this.map, groundY)];
    this.bombBases = defuseBases(this.map, (x, z) => Math.max(this.lowestFloor, groundY(x, z)));
    this.flagRenderer?.dispose();
    this.flagRenderer = undefined;
    this.flagBaseSpots = bases;
    this.syncFlagView();
    this.clearCarrapeta();
    this.lunch = null;
    this.colleaguesView?.dispose();
    this.colleaguesView = new ColleaguesView(this.map.festive === true, { seats: this.map.seats, boxes: this.map.boxes });
    this.scene.add(this.colleaguesView.group);
    this.lunchTargetView?.dispose();
    this.lunchTargetView = new LunchTargetView();
    this.scene.add(this.lunchTargetView.group);
    this.announcedLunchRound = 0;
    this.hud.clearLunchBanner();
    this.bombRenderer?.dispose();
    this.bombRenderer = new BombRenderer(QUALITY[this.settings.quality].laptopScreenRefreshMs);
    this.scene.add(this.bombRenderer.group);
    for (const r of this.remotes.values()) r.buf.length = 0;
    this.effects.clear();
  }

  serverNow(): number {
    return performance.now() + this.clockOffset;
  }

  // ------------------------------------------------------------------ messages

  private onMessage(m: ServerMsg): void {
    switch (m.t) {
      case 'spectate':
        this.clearReplay();
        this.spectator = m.state;
        this.followedId = -1;
        break;
      case 'snap':
        this.onSnap(m);
        break;
      case 'ev': {
        // Events have no timestamp. A lethal shot can follow its kill in the same server tick.
        const time = this.eventTime();
        if (this.history) {
          for (const e of m.e) if (e.k === 'shot') this.history.shot(time, e);
        }
        for (const e of m.e) this.onEvent(e, time);
        break;
      }
      case 'roster':
        this.setRoster(m.roster);
        break;
      case 'spectators':
        this.spectators = m.spectators;
        break;
      case 'score':
        this.scores.clear();
        for (const [id, kills, deaths, ping, streak, hs, points = 0] of m.s) this.scores.set(id, { kills, deaths, ping, streak, hs, points });
        if (Array.isArray(m.ts)) this.teamScores = m.ts;
        break;
      case 'match':
        this.onMatch(m.match);
        break;
      case 'readiness':
        if (this.spectator) break;
        this.ready = m.ready;
        // Still holding the mouse (clicked during the podium): that click already was the "pronto".
        if (this.input.locked) this.confirmReady();
        break;
      case 'votes':
        this.voteCounts = m.counts;
        this.ui.updateVotes(m.counts, this.myVote);
        break;
      case 'pong': {
        const now = performance.now();
        const rtt = now - m.c;
        this.rtt = this.gotPong ? this.rtt * 0.8 + rtt * 0.2 : rtt;
        const sample = m.s + rtt / 2 - now;
        this.clockOffset = this.gotPong ? this.clockOffset + (sample - this.clockOffset) * 0.15 : sample;
        this.gotPong = true;
        break;
      }
      case 'chat': {
        const n = this.nameOf(m.id);
        this.hud.chatLine(n.name, n.color, m.text);
        break;
      }
      case 'radio': {
        const line = radioLine(m.line);
        if (!line) break;
        const n = this.nameOf(m.id);
        this.hud.radioLine(n.name, n.color, line.text);
        if (this.settings.radioVoice) this.speakRadio(line.speech, this.settings.volume);
        break;
      }
      default:
        break;
    }
  }

  /**
   * The round-end banner, once per round, on its first pause. The next round starting (or the round state leaving the pause)
   * takes it down. Cheap: text and CSS only, no QualityProfile column.
   */
  private onRoundSnap(before: EliminationSnapshot | undefined, after: EliminationSnapshot | undefined): void {
    if (before?.kind === 'pause' && after?.kind !== 'pause') this.hud.clearEventBanner('round');
    const number = roundJustEnded(before, after);
    if (number === null || before?.kind !== 'playing' || after?.kind !== 'pause') return;
    const winner = after.winner;
    const wins = winner === null ? 0 : (this.roundWins.get(winner) ?? 0) + 1;
    if (winner !== null) this.roundWins.set(winner, wins);
    const team = isTeamMode(this.match.mode);
    const named = winner === null ? null : team ? this.teams()[winner] : this.nameOf(winner);
    const banner = roundBanner({
      mode: this.match.mode, number, winner,
      viewer: this.spectator ? -1 : team ? this.myTeam : this.myId,
      winnerName: named?.name ?? '', winnerColor: named?.color ?? '',
      matchEnds: roundEndsMatch(before.endsAt, this.match.endsAt, wins, this.match.limit),
    });
    if (banner) this.hud.announceRound(banner);
  }

  private onSnap(m: Extract<ServerMsg, { t: 'snap' }>): void {
    this.briefMode();
    const wasWatchingRound = this.deadWatchingRound();
    if (m.el?.number !== this.elimination?.number || (m.el?.kind === 'waiting' && this.elimination?.kind !== 'waiting')) this.clearReplay();
    if (m.el?.kind === 'playing' && m.el.number !== this.elimination?.number) {
      this.alive = false;
      this.dropAllAvatars();
    }
    if (wasWatchingRound && !m.el) this.resetRoundWatch();
    this.onRoundSnap(this.elimination, m.el);
    this.elimination = m.el;
    this.flags = flagViews(m.fl);
    this.setDelivery(m.dl);
    this.setExpress(this.match.mode === 'ctf' && this.match.phase === 'live' && (m.ex ?? 0) > m.time ? m.ex ?? 0 : 0);
    this.setEruption(eruptionViewOf(m.er));
    this.carrapeta = this.match.mode === 'carrapeta' && this.match.phase === 'live' ? m.ca ?? null : null;
    const state = this.carrapeta;
    if (state) {
      if (!this.spectator && state.kind === 'held' && state.holder === this.myId) this.announceCarrapetaTake();
      else this.clearCarrapetaTake();
      if (state.frenzyUntilMs > m.time) this.announceFrenzy();
    }
    const lunch = this.match.mode === 'almoco' ? lunchView(m.lu, m.lc) : null;
    // The living keep their life through a side swap, so they keep their history too.
    if (lunch?.attackers !== this.lunch?.attackers) this.advanceReplay('skip');
    this.lunch = lunch;
    this.announceLunchRound();
    const bomb = this.match.mode === 'defuse' ? bombView(m.bm) : null;
    if (bomb?.attackers !== this.bomb?.attackers) this.advanceReplay('skip');
    this.bomb = bomb;
    this.collision.setProp(bomb ? bombStandBox(bomb.state, bomb) : null);
    if (bomb && this.match.phase !== 'podium') {
      const key = `${bomb.attackers}:${bomb.variant}`;
      if (bomb.blackFriday && key !== this.announcedBombRound) {
        this.hud.announceBlackFriday();
        this.hud.info(`${BLACK_FRIDAY_TAG}! ${BLACK_FRIDAY_PITCH}`, '#ffd54f');
        this.sfx.blackFriday();
      }
      if (!bomb.blackFriday && this.announcedBombRound !== '') this.hud.clearEventBanner('black-friday');
      this.announcedBombRound = bomb.blackFriday ? key : '';
    } else {
      if (this.announcedBombRound !== '') this.hud.clearEventBanner('black-friday');
      this.announcedBombRound = '';
    }
    // drift guard: snapshots should never be "from the future"
    const est = this.serverNow();
    if (m.time > est + 30) this.clockOffset += (m.time - est) * 0.5;

    const previousPrimary = this.serverState.primary;
    const previousGold = this.serverState.gold;
    const wasAlive = this.alive;
    if (m.me) {
      unpackState(m.me, this.serverState);
      this.pending = this.pending.filter((c) => c.seq > m.ack);
      if (!this.alive) {
        this.clearReplay();
        this.alive = true;
        this.deathAt = 0;
        this.resetRoundWatch();
        if (wasWatchingRound && !this.input.locked && !this.menuOpen) this.ui.showClickToPlay(true);
        this.input.clearProne();
        copyState(this.me, this.serverState);
        for (const c of this.pending) this.predict(this.me, c);
        this.prev.set(this.me.x, this.me.y, this.me.z);
        this.eye = STANCES[this.me.stance].eye;
        this.correction.set(0, 0, 0);
        // Skydivers face the centre of the arena below; a player stood on their feet keeps the server's own facing.
        this.input.yaw = this.me.dropping ? Math.atan2(this.me.x, this.me.z) : this.me.yaw;
        this.input.pitch = this.me.dropping ? -0.55 : 0;
        this.hud.setDeath(null);
        this.setViewWeapon(this.me.weapon);
      } else {
        const ox = this.me.x;
        const oy = this.me.y;
        const oz = this.me.z;
        copyState(this.me, this.serverState);
        for (const c of this.pending) this.predict(this.me, c);
        const dx = ox - this.me.x;
        const dy = oy - this.me.y;
        const dz = oz - this.me.z;
        const d = Math.hypot(dx, dy, dz);
        if (d > 0.001) {
          this.prev.x -= dx;
          this.prev.y -= dy;
          this.prev.z -= dz;
          if (d < 64) this.correction.add(v3.set(dx, dy, dz));
          else this.correction.set(0, 0, 0);
        }
      }
    } else if (this.alive) {
      this.alive = false;
      this.history = undefined;
      this.buyUntil = null;
      this.input.clearProne();
    }

    this.dropBriefOnLanding();
    if (this.alive !== wasAlive || this.serverState.primary !== previousPrimary || this.serverState.gold !== previousGold) this.refreshBuy();
    if (!wasWatchingRound && this.deadWatchingRound()) this.enterRoundWatch();

    if (this.settings.deathReplay && this.alive && !this.spectator) {
      this.history ??= new ReplayHistory();
      this.history.snapshot(m.time, m.ps);
    }
    const seen = this.aliveRemotes;
    seen.clear();
    for (const p of m.ps) {
      const id = p[0];
      if (id === this.myId) continue;
      seen.add(id);
      const r = this.remotes.get(id) ?? this.createRemote(id);
      r.buf.push(playerSnap(m.time, p));
      if (r.buf.length > 40) r.buf.shift();
    }
    for (const r of this.remotes.values()) {
      if (!seen.has(r.id)) {
        const lastSnap = r.buf[r.buf.length - 1];
        if (lastSnap && lastSnap.flags & RF_ALIVE) r.buf.push({ ...lastSnap, t: m.time, flags: 0 });
      }
    }

    this.supplyFull = m.su.map((readyAt) => readyAt === 0);
    this.antidoteAgainAt = m.an ?? [];
    this.antidoteReady = (this.map.antidotes ?? []).map((_, at) => (m.an?.[at] ?? 0) === 0);
    this.onBase(m.ba, m.bc);
    this.radarBlips = m.tr ?? null;
    this.onEscape(m.es);
    this.desk?.onSnapshot(m.dk, m.rf);
    this.onHazards(m.hz);
    this.onRewards(m.rw);
    this.zombieRound = this.match.mode === 'zumbi' && this.match.phase === 'live' ? m.zu ?? null : null;
    this.onZombieTalk(this.zombieRound ? m.zt ?? null : null);
    this.infection = this.zombieRound ? m.inf : undefined;
    this.lootSpots = m.lb.flatMap((row) => { const spot = lootFromRow(row); return spot ? [spot] : []; });
    this.lootView?.sync(this.lootSpots);
    const present = new Set<number>();
    for (const [id, x, y, z, w, landed] of m.ad) {
      present.add(id);
      let a = this.airdrops.get(id);
      if (!a) {
        a = new AirdropView(id, x, z, y, w as WeaponId, this.map.theme.accent);
        a.groundY = Math.max(this.lowestFloor, this.collision.groundBelow(x, this.map.dropHeight + 300, z, 22));
        this.scene.add(a.group);
        this.airdrops.set(id, a);
      }
      a.target(y, landed === 1);
    }
    for (const [id, a] of this.airdrops) {
      if (!present.has(id)) {
        this.scene.remove(a.group);
        a.dispose();
        this.airdrops.delete(id);
      }
    }
  }

  private eventTime(): number {
    return this.serverNow() - this.rtt / 2;
  }

  private onEvent(e: GameEvent, time: number): void {
    const playing = this.replay.kind === 'playing';
    if (playing && (e.k === 'shot' || e.k === 'hit' || e.k === 'block' || e.k === 'blast' || e.k === 'jam')) return;
    switch (e.k) {
      case 'spray':
        this.effects.spray(new THREE.Vector3(...e.p), new THREE.Vector3(...e.n), e.r,
          e.rb ? RAINBOW_PAINT : this.names.get(e.id)?.personal ?? '#9b9b94');
        if (!playing) this.sfx.spray({ x: e.p[0], y: e.p[1], z: e.p[2] }, e.left === 0);
        break;
      case 'delivery':
        this.setDelivery(e.index);
        break;
      case 'flag': {
        const actor = this.nameOf(e.by);
        this.hud.info(flagMessage(e.what, this.teams()[e.team], e.by, actor.name), e.by < 0 ? this.teams()[e.team].color : actor.color);
        if (e.what !== 'drop') this.sfx.flag(e.what, (e.by < 0 ? e.team : actor.team) === this.myTeam);
        break;
      }
      case 'bomb':
        this.onBombEvent(e);
        break;
      case 'alarm':
        this.onAlarm(e);
        break;
      case 'infection':
        this.onInfection(e);
        break;
      case 'door':
      case 'power':
      case 'denied':
      case 'refused':
        this.onBaseEvent(e);
        break;
      case 'antidote':
        this.onAntidote(e);
        break;
      case 'lunch':
        this.onLunchEvent(e);
        break;
      case 'lead': {
        const leader = isTeamMode(this.match.mode) ? this.teams()[e.leader] : this.nameOf(e.leader);
        const text = `${leader.name} ${e.what === 'takes' ? 'assumiu' : 'segue'} na liderança`;
        this.hud.info(text, leader.color);
        const banner = leadBanner({
          mode: this.match.mode, what: e.what, leader: e.leader, score: e.score, previous: this.leadHolder,
          viewer: this.spectator ? -1 : isTeamMode(this.match.mode) ? this.myTeam : this.myId,
          leaderName: leader.name, leaderColor: leader.color, unit: scoreUnit(this.match.mode),
        });
        this.leadHolder = e.leader;
        if (banner) this.hud.announceLead(banner);
        else this.hud.announce(text);
        break;
      }
      case 'carrapeta':
        this.hud.info(carrapetaFeed(e.what, this.nameOf(e.by).name), CARRAPETA_GOLD);
        if (e.by === this.myId) {
          if (e.what === 'lose') this.clearCarrapetaTake();
          else this.announceCarrapetaTake();
        }
        break;
      case 'eruption':
        this.onEruption(e);
        break;
      case 'express':
        if (this.match.mode === 'ctf' && this.match.phase === 'live') this.setExpress(e.on ? e.until : 0);
        break;
      case 'frenzy':
        if (e.what === 'on') this.announceFrenzy();
        else {
          this.announcedFrenzy = false;
          this.hud.announceCarrapeta('off');
        }
        break;
      case 'blast':
        this.sfx.boom(e.at);
        this.blastParticles(e.at, QUALITY[this.settings.quality].carrapetaBlastParticles);
        break;
      case 'shot':
        this.onRemoteShot(e);
        break;
      case 'hit': {
        if (e.by === this.myId && e.to !== this.myId) {
          this.hud.hit(e.hp <= 0 ? 'kill' : e.zone === 0 ? 'head' : 'body');
          if (e.zone === 0) this.sfx.headshot();
          else this.sfx.hitmarker();
          const r = this.remotes.get(e.to);
          if (r?.visible) this.effects.burst(v3.copy(r.avatar.root.position).setY(r.avatar.root.position.y + (e.zone === 0 ? 64 : 40)), this.nameOf(e.to).color, e.zone === 0 ? 16 : 8);
        }
        if (e.to === this.myId) {
          const [fx, , fz] = e.from;
          const ang = Math.atan2(-(fx - this.me.x), -(fz - this.me.z));
          const rel = ang - this.input.yaw;
          this.hud.damage(-rel);
          this.sfx.hurt();
          this.punch = Math.min(3, this.punch + e.dmg / 25);
        }
        break;
      }
      case 'kill': {
        const k = this.nameOf(e.by);
        const v = this.nameOf(e.to);
        // Lava has no killer, so its feed line and death panel carry no weapon, icon or killer.
        const lava = isLavaKill(e);
        if (lava) this.hud.lavaFeed(v.name, v.color, this.feedInvolvement(e.by, e.to));
        else if (e.env) this.hud.envFeed(v.name, v.color, HARM_CAUSE[e.env].word, this.feedInvolvement(e.by, e.to));
        else {
          const def = weaponDef(e.w);
          this.hud.killfeed(k.name, k.color, v.name, v.color, def.tag, weaponIcon(def.id), e.hs === 1, this.feedInvolvement(e.by, e.to));
        }
        if (e.fb === 1) {
          // The server marks the round's first kill. Everyone in the match hears it, and it replaces the killer's headshot line.
          this.sfx.firstBlood();
          this.hud.announce('primeiro abatido', `${k.name} abateu ${v.name}`);
        } else if (e.by === this.myId && e.to !== this.myId) {
          const { sound, line } = killCallOf(e.streak, e.ns === 1);
          this.sfx.kill(e.streak, sound, line?.voice ?? null, e.hs === 1);
          if (line) this.hud.announce(line.text, e.streak > 1 ? `${e.streak} em sequência` : undefined);
          else if (e.hs) this.hud.announce('headshot', undefined, true);
        }
        if (e.to === this.myId) {
          this.alive = false;
          // The last snapshot before a lethal hit still holds the old health, and no HUD update runs while dead, so the vitals show 0 here.
          this.hud.setVitals(0, Math.ceil(this.me.armor));
          this.buyUntil = null;
          this.input.clearProne();
          this.deathAt = performance.now();
          if (this.history && !this.spectator && !this.podiumActive) {
            this.replay = armReplay(this.history.cut(time, e), this.deathAt, this.replaysMuted);
            this.history = undefined;
          }
          this.followedId = -1;
          this.deathWaitMs = e.wait;
          this.deathPos.set(this.me.x, this.me.y, this.me.z);
          this.killerId = lava ? -1 : e.by;
          this.deathLookId = -1;
          this.hud.setDeath(lava ? { lava: true } : { killer: k.name, color: k.color, weapon: weaponDef(e.w).name, hs: e.hs === 1 });
          if (this.deadWatchingRound()) this.enterRoundWatch();
          this.sfx.setWind(0);
        } else {
          const r = this.remotes.get(e.to);
          // A kill can arrive before the next snapshot. Retire the live track even if playback ends in that gap.
          if (playing && r) r.buf.length = 0;
          else if (r?.visible) this.fall(r, e);
        }
        break;
      }
      case 'drop': {
        this.sfx.airdrop();
        const d = weaponDef(e.w);
        this.hud.announce('suprimento a caminho', `${d.name} (${d.tag}) · siga o feixe verde`);
        break;
      }
      case 'loot': {
        const def = weaponDef(e.w);
        if (e.id === this.myId) {
          this.sfx.loot();
          this.hud.announce(`${def.name.toLowerCase()} na mão`, def.zoomFov.length ? `botão direito: mira ${def.zoomFov.map((fov) => `${fov}°`).join(' → ')}${def.zoomFov.length > 1 ? ' · fique parado pra acertar' : ''}` : def.ads ? `botão direito: mirar · ${def.airdrop !== undefined ? 'arma lendária' : 'arma'} + armadura completa` : def.airdrop !== undefined ? 'arma lendária + armadura completa' : 'arma + armadura completa');
          this.setViewWeapon(e.w as WeaponId);
        } else {
          this.hud.info(`${this.nameOf(e.id).name} pegou ${def.name}`);
        }
        break;
      }
      case 'jam': {
        // Broadcast to everyone. The local click and clear are heard without a position; the rest come from the shooter.
        const r = this.remotes.get(e.id);
        const at = e.id !== this.myId && r?.visible ? { x: r.avatar.root.position.x, y: r.avatar.root.position.y + 40, z: r.avatar.root.position.z } : null;
        if (e.on === 1) this.sfx.jam(at);
        else this.sfx.jamClear(at);
        if (e.on === 1 && e.id === this.myId) {
          this.hud.announce(JAM_TAUNT);
          this.sfx.jamTaunt();
        }
        break;
      }
      case 'block': {
        // A round stopped by the shield of player `id`. The holder hears the clang plain; the shooter and everyone else hear it at the holder.
        const cue = blockCue(this.myId, e.id);
        const holder = cue === 'seen' ? this.bodyFeet(e.id) : null;
        this.sfx.block(holder && { x: holder.x, y: holder.y + SHIELD_SPARK_HEIGHT_UNITS, z: holder.z });
        const shooter = holder && this.bodyFeet(e.by);
        const spark = holder && shooter ? shieldSpark(holder, shooter) : null;
        if (spark) this.effects.sparkOff(new THREE.Vector3(...spark.point), new THREE.Vector3(...spark.normal), 'metal');
        break;
      }
      case 'take':
        // Owner only: a bag taken in LMS or Gincana. The gun the taker holds changes through the snapshot.
        this.sfx.bagTake(e.swap === 1);
        this.hud.info(e.swap === 1 ? `pegou a ${weaponDef(e.w).name} do chão` : 'pegou munição do chão');
        break;
      case 'supply': {
        const look = SUPPLY_LOOKS[supplyKindOfEvent(e.bf)];
        if (e.id === this.myId) {
          this.sfx.loot();
          this.hud.announce(look.title, look.detail);
        } else {
          this.hud.info(`${this.nameOf(e.id).name} pegou ${look.feed}`);
        }
        break;
      }
      case 'wallet':
        if (this.match.economy) this.wallet = e.zpc;
        this.refreshBuy();
        break;
      case 'buyopen':
        if (this.match.economy && this.match.phase !== 'podium') this.buyUntil = e.until;
        break;
      case 'buy': {
        const rebuy = this.rebuyAsked;
        this.rebuyAsked = false;
        if (e.ok === 1) {
          if ('item' in e) {
            // The vest keeps the menu open: the player usually buys a weapon next. The armour bar follows the snapshot.
            this.sfx.loot();
            this.buyNotice = ARMOR_BOUGHT_NOTICE;
            this.refreshBuy();
          } else {
            this.lastBought = { weapon: e.w, gold: e.g === 1 };
            if (this.buyOpen || rebuy) this.sfx.loot();
            if (this.buyOpen) this.closeBuy();
          }
        } else if (this.buyOpen) {
          this.buyNotice = e.why ? refusalText(e.why) : 'compra recusada';
          this.refreshBuy();
        } else if (rebuy) {
          this.hud.info(e.why ? refusalText(e.why) : 'compra recusada');
        }
        break;
      }
      case 'join':
        if (e.id !== this.myId) this.hud.info(`${this.nameOf(e.id).name} entrou no jogo`);
        break;
      case 'leave':
        this.hud.info(`${this.nameOf(e.id).name} saiu`);
        break;
      case 'team': {
        const t = this.teams()[e.team];
        if (!t) break;
        if (e.id === this.myId) this.hud.announce(`agora você é ${t.of}`, e.auto ? 'balanceamento automático de times' : 'troca de time', true);
        else this.hud.info(`${this.nameOf(e.id).name} foi para ${t.name}${e.auto ? ' (balanceamento)' : ''}`);
        break;
      }
      case 'harm':
        this.onHarm(e);
        break;
      case 'hazard':
        this.onHazardEvent(e.ev);
        break;
      case 'reward':
        this.rewards.event(e.ev);
        break;
      case 'turret-fired': case 'turret-overheated': case 'turret-jam-ready': case 'turret-restarted': case 'console':
      case 'side-armed': case 'turrets-armed': case 'code-red': case 'code-red-ended': case 'satellite-down': case 'call-queued':
      case 'call-released': case 'satellite-align': case 'satellite-cancel': case 'satellite-axis': case 'satellite-restored':
      case 'part-taken': case 'part-dropped': case 'part-fitted': case 'can-taken': case 'can-dropped': case 'fuel-filled':
      case 'fuel-poured': case 'fuel-stopped': case 'civilian-called': case 'civilian-waiting': case 'civilian-boarded':
      case 'civilian-bitten': case 'civilian-lost': case 'heli-called': case 'heli-landing': case 'heli-landed':
      case 'heli-landing-crashed': case 'heli-broke': case 'repair-started': case 'repair-cancelled': case 'heli-repaired':
      case 'heli-critical': case 'heli-exploded': case 'heli-wreck-gone': case 'pad-refused': case 'last-call':
      case 'last-call-cancelled': case 'escape': case 'flyover': case 'crash-started': case 'crash-warning': case 'crash-impact':
      case 'crash-phase': case 'wreck-gone':
        this.onEscapeEvent(e);
        break;
    }
  }

  private fall(r: Remote, kill: Extract<GameEvent, { k: 'kill' }>): void {
    const lava = isLavaKill(kill);
    const corpse = r.avatar.corpse();
    const victim = corpse.obj.position;
    const spec = fallSpec({
      yaw: corpse.yaw, victim, killer: lava || kill.by === kill.to ? null : this.bodyFeet(kill.by),
      headshot: kill.hs === 1, speed: r.speed, rand: Math.random(), rollRand: Math.random(),
    });
    this.effects.corpse(corpse, clearFallSide(spec, corpse.yaw, victim, (...ray) => this.collision.trace(...ray)), undefined, lava ? BURN_CORPSE_SECONDS : undefined);
    if (lava) this.fire().addCorpse(corpse.obj, BURN_CORPSE_SECONDS);
    this.effects.burst(v3.copy(r.avatar.root.position).setY(r.avatar.root.position.y + 40), this.nameOf(r.id).color, 22);
    r.avatar.root.visible = false;
    r.visible = false;
  }

  private readonly carrierBack = (id: number): THREE.Object3D | undefined => {
    const remote = this.remotes.get(id);
    if (remote?.avatar.root.visible) return remote.avatar.backMount;
    return undefined;
  };

  private readonly carrierPose = (id: number): CarrierPose | undefined => {
    if (id === this.myId && !this.spectator) return { x: this.me.x, y: this.me.y, z: this.me.z, yaw: this.input.yaw, firstPerson: true };
    const remote = this.remotes.get(id);
    if (!remote?.visible) return undefined;
    const p = remote.avatar.root.position;
    return { x: p.x, y: p.y, z: p.z, yaw: remote.avatar.root.rotation.y, firstPerson: this.usingWatchCamera() && this.cameraMode === 'first' && id === this.followedId };
  };

  private onBombEvent(e: Extract<GameEvent, { k: 'bomb' }>): void {
    const actor = this.nameOf(e.by);
    this.hud.info(bombMessage(e.what, this.teams()[e.team], actor.name, e.siteLabel), e.by < 0 ? this.teams()[e.team].color : actor.color);
    if (e.what === 'plant' || e.what === 'defused') this.sfx.beep(true);
    if (e.what === 'take' && e.by === this.myId) this.sfx.bombTaken();
    if (e.what === 'defused' && e.by === this.laptopViewerId()) {
      this.defuseBanner = { variant: this.defuseVariant, until: this.serverNow() + DEFUSE_BANNER_MS };
    }
    if (e.what !== 'exploded' || this.replay.kind === 'playing') return;
    const at = this.bomb?.state === 'planted' ? this.bomb : this.bombRenderer?.position();
    if (!at) return;
    this.sfx.boom(at);
    this.blastParticles({ x: at.x, y: at.y + 24, z: at.z }, true);
  }

  private blastParticles(at: { x: number; y: number; z: number }, full: boolean): void {
    const pos = v3.set(at.x, at.y, at.z);
    this.effects.burst(pos, '#ff7a1a', full ? 70 : 8);
    if (full) this.effects.burst(pos, '#ffd23f', 40);
  }

  private announceCarrapetaTake(): void {
    if (this.announcedCarrapeta) return;
    this.announcedCarrapeta = true;
    this.hud.announceCarrapeta('take');
    this.sfx.bombTaken();
  }

  private setExpress(until: number): void {
    if (until === this.expressUntil) return;
    this.expressUntil = until;
    if (until === 0) {
      this.hud.clearEventBanner('express');
      return;
    }
    this.hud.announceExpress(EXPRESS_BANNER);
    this.hud.info(`${EXPRESS_BANNER.title} · ${EXPRESS_BANNER.subtitle}`);
    this.sfx.bombTaken();
  }

  /** The volcano's events: the warning sounds the siren, the flood the roar and then the hiss as the lava sinks, and the calm line ends it. */
  private onEruption(e: Extract<GameEvent, { k: 'eruption' }>): void {
    if (this.map.erupts !== true) return;
    if (e.phase === 'quiet') {
      this.setEruption(null);
      this.hud.clearEventBanner('eruption');
      this.hud.announceEruption(eruptionCalmBanner(), ERUPTION_CALM_MS);
      return;
    }
    this.setEruption({ phase: e.phase, untilMs: e.until });
    if (e.phase === 'warning') {
      this.sfx.eruptionSiren();
      return;
    }
    this.sfx.eruptionRoar();
  }

  /** Keeps the volcano's state; the flood's end is remembered so the soot can clear from it. */
  private setEruption(next: EruptionView | null): void {
    const current = this.eruption;
    if (next?.phase === current?.phase && next?.untilMs === current?.untilMs) return;
    if (current?.phase === 'flood' && next?.phase !== 'flood') {
      this.lastFloodEndMs = floodEndedAt(current.untilMs, this.serverNow());
      this.drainCue.arm(this.lastFloodEndMs);
    }
    this.eruption = next;
    if (!next) this.eruptionKey = '';
  }

  /** The volcano's frame: the flood and glow, the soot (its base on the Vulcão all match, full in the flood) and the viewport. */
  private volcanoFrame(now: number): VolcanoFrame {
    const mood = this.moodAt(now);
    return {
      eruption: this.eruption, nowMs: now, lastFloodEndMs: this.lastFloodEndMs,
      time: this.elapsed,
      flood: mood.flood,
      glow: mood.glow,
      soot: sootCover(this.map.erupts === true, mood),
      smoke: eruptionSmoke(this.eruption, now, this.lastFloodEndMs),
      neon: neonLevel(this.eruption, now, this.reducedMotion),
      viewportHeightPx: this.renderer.domElement.height,
    };
  }

  private moodAt(now: number): EruptionMood {
    return eruptionMood(this.eruption, now, this.lastFloodEndMs);
  }

  /** The lava's height and crust clock, the banner and the extra particles. A map without a volcano does nothing. */
  private updateEruption(dt: number): void {
    const now = this.serverNow();
    this.world?.setVolcano(this.volcanoFrame(now), this.camera);
    this.sfx.setEruptionTension(eruptionTension(this.eruption, now, this.lastFloodEndMs));
    if (!this.lava) return;
    const sinceFloodMs = this.lastFloodEndMs > 0 ? now - this.lastFloodEndMs : Infinity;
    this.lava.setFlood(floodSecondsOf(this.eruption, this.sceneTime()), drainShareOf(sinceFloodMs));
    this.world?.setDrains({ phase: this.eruption?.phase ?? 'quiet', sinceFloodMs, nowMs: now });
    if (this.drainCue.take(now)) {
      this.sfx.eruptionHiss();
      this.sfx.eruptionGurgle(lavaDrains(this.map).map((d) => ({ x: d.x, y: 0, z: d.z })));
    }
    const mood = this.moodAt(now);
    this.craterGlow?.setShare(mood.glow);
    this.updateEruptionBanner(now);
    this.spawnEruptionFx(dt, mood);
    this.updateVolcanoLife(dt, now);
  }

  /**
   * The living volcano: a small eruption thumps near the crater (no banner, siren or shake), and its particles follow the
   * state. The schedule runs on every tier; the particles are only built where the tier has them.
   */
  private updateVolcanoLife(dt: number, now: number): void {
    const seed = this.match.weatherSeed ?? 0;
    if (this.smallEruptions?.seed !== seed) this.smallEruptions = new SmallEruptions(seed);
    const small = this.smallEruptions.at(now);
    if (small && small.index !== this.smallHeard) {
      this.smallHeard = small.index;
      if (this.replay.kind !== 'playing' && this.crater && this.camera.position.distanceTo(this.crater) <= SMALL_ERUPTION_HEARD_UNITS) this.sfx.volcanoThump();
    }
    this.volcanoLife?.update(dt, {
      nowMs: now,
      eruption: this.eruption,
      flood: floodShare(this.eruption, now),
      lavaY: SHEET_UNITS,
      embers: this.weatherLevels.embers,
      small,
      camera: this.camera,
      viewportHeightPx: this.renderer.domElement.height,
    });
  }

  /** The big banner, offered again only when its words change, so the countdown ticks once a second. */
  private updateEruptionBanner(now: number): void {
    const view = this.eruption;
    if (!view) return;
    const onFloor = this.alive && !this.spectator && this.me.y < ERUPTION_FLOOD_HEIGHT_UNITS;
    const banner = eruptionBanner(view, now, onFloor);
    if (!banner) return;
    const key = `${banner.title}|${banner.subtitle}|${banner.tone}|${banner.compact}`;
    if (key === this.eruptionKey) return;
    // The stronger tone for a player still on the floor: a beep each second, on top of the red banner.
    if (banner.tone === 'danger' && banner.second !== this.eruptionSecond) this.sfx.rushBeep(null, 1);
    this.eruptionSecond = banner.second;
    this.eruptionKey = key;
    this.hud.announceEruption(banner, eruptionBannerMs(view, now));
  }

  /** The extra particles of the plan: lava blocks and embers at the crater, ash in the air over the players. */
  private spawnEruptionFx(dt: number, mood: EruptionMood): void {
    if (!this.crater || this.replay.kind === 'playing') return;
    for (const burst of eruptionBursts(mood, dt, QUALITY[this.settings.quality].eruptionFx, Math.random)) {
      if (burst.at === 'crater') {
        this.effects.burst(this.crater, burst.colour, burst.count);
      } else {
        const spot = ashSpot(this.camera.position, Math.random);
        this.effects.burst(v3.set(spot.x, spot.y, spot.z), burst.colour, burst.count);
      }
    }
  }

  /**
   * The ground shakes softly while the lava comes and covers the floor, and sways while the base's quake runs. It is set
   * from the camera's place each frame, so it never drifts.
   */
  private shakeCamera(): void {
    const eruption = this.lava && this.replay.kind !== 'playing' ? quakeOffset(this.moodAt(this.serverNow()), this.elapsed, this.reducedMotion) : null;
    // The base's quake sways the view while the ground shakes (`hazardQuakeOffset`, off under reduced motion).
    const quake = hazardQuakeOffset(this.hazardState?.quake.shake ?? null, this.elapsed, this.reducedMotion);
    const shake = eruption ?? { x: 0, y: 0, z: 0 };
    this.camera.position.x += shake.x + quake.x;
    this.camera.position.y += shake.y + quake.y;
    this.camera.position.z += shake.z + quake.z;
  }

  private announceFrenzy(): void {
    if (this.announcedFrenzy) return;
    this.announcedFrenzy = true;
    this.hud.announceCarrapeta('on');
    this.sfx.blackFriday();
  }

  private clearCarrapetaTake(): void {
    if (!this.announcedCarrapeta) return;
    this.announcedCarrapeta = false;
    this.hud.clearCarrapetaTake();
  }

  private clearCarrapeta(): void {
    this.carrapeta = null;
    this.announcedCarrapeta = false;
    this.announcedFrenzy = false;
    this.carrapetaView?.dispose();
    this.carrapetaView = undefined;
    this.hud.clearCarrapetaBanner();
    this.hud.setCarrapetaStatus(null);
    this.hud.setCarrapetaAura(false, false);
  }

  /** Where a player's feet stand: the predicted self, or the remote avatar while it is drawn. Null for anyone else. */
  private bodyFeet(id: number): { x: number; y: number; z: number } | null {
    if (id === this.myId) return { x: this.me.x, y: this.me.y, z: this.me.z };
    const r = this.remotes.get(id);
    if (!r?.visible) return null;
    const p = r.avatar.root.position;
    return { x: p.x, y: p.y, z: p.z };
  }

  /** Puts the local gun in the first-person view with the other hand it needs: the pistol beside the shield, or the shield beside a gun. */
  private setViewWeapon(weapon: WeaponId, state: { primary: number; secondary: WeaponId | -1 } = this.me): void {
    this.view.setWeapon(weapon, this.skinOf(this.myId), state.secondary, state.primary === WEAPON.SHIELD);
  }

  private skinOf(id: number, flags = 0): WeaponSkin {
    const state = this.carrapeta;
    const gold = id === this.myId && this.replay.kind !== 'playing'
      ? this.me.gold && this.me.weapon === this.me.primary
      : (flags & RF_GOLD) !== 0;
    return weaponSkin(this.match.mode, state?.kind === 'held' && state.holder === id, gold);
  }

  /** The burn of a remote body this frame: whether lava burns it now, how far its fire has climbed, and how it leans. */
  private stepRemoteBurn(r: Remote, s: Snap, dt: number, fromX: number, fromZ: number, dropping: boolean, stance: Stance, sliding: boolean): void {
    const burning = burnsAt(this.map, floodAt(this.eruption, this.sceneTime()), { x: s.x, y: s.y, z: s.z, alive: true, dropping, protect: (s.flags & RF_PROTECT) !== 0 });
    r.burn = stepLevel(r.burn, burning, dt, BURN_GROW_SECONDS, BURN_FADE_SECONDS);
    r.burnHeight = burnStature(stance, sliding);
    r.burnTilt = dt > 0 ? burnLean((s.x - fromX) / dt, (s.z - fromZ) / dt, s.yaw) : { x: 0, z: 0 };
  }

  /** The fire on burning bodies, and the first-person screen's edge and sounds for the body the player sees (their own, or the one they watch). Look only. */
  private updateBurn(dt: number): void {
    const now = this.serverNow();
    const flood = floodAt(this.eruption, now);
    const me = this.me;
    const localBurning = this.alive && burnsAt(this.map, flood, { x: me.x, y: me.y, z: me.z, alive: true, dropping: me.dropping, protect: me.protect > 0 });
    const followed = this.usingWatchCamera() && this.cameraMode === 'first' ? this.remotes.get(this.followedId) : undefined;
    const wasBurning = this.localBurn;
    this.localBurn = stepLevel(this.localBurn, localBurning, dt, BURN_SCREEN_GROW_SECONDS, BURN_SCREEN_FADE_SECONDS);
    const screen = followed ? followed.burn : this.localBurn;
    const pulse = batchPulse(this.elapsed, screen > 0.5);
    this.burnScreen = screen;
    this.burnPulse = pulse;
    let burners = 0;
    for (const r of this.remotes.values()) if (r.burn > 0 && r.visible) burners++;
    if (!this.burnView && burners === 0 && screen === 0) return;
    const fire = this.fire();
    fire.begin();
    for (const r of this.remotes.values()) {
      if (r.burn > 0 && r.visible) fire.claim(r.avatar.root, r.burn, r.burnHeight, r.burnTilt, r.id * 0.7, this.elapsed);
    }
    fire.end(dt, this.elapsed);
    fire.setScreen(screen, pulse);
    if (localBurning && wasBurning === 0) this.sfx.burnRoar();
    if (this.localBurn > 0.5) {
      this.burnCrackleIn -= dt;
      if (this.burnCrackleIn <= 0) {
        this.sfx.burnCrackle();
        this.burnCrackleIn = 0.6 + Math.random() * 0.6;
      }
    }
  }

  /** The DOM edge is built on the first time it is needed and gets every level after that, zero included. */
  private syncBurnEdge(viewDrawn: boolean): void {
    const level = burnEdgeLevel(this.burnScreen, QUALITY[this.settings.quality].burning.screenTongues, viewDrawn);
    if (level > 0) this.burnEdge ??= new BurnEdge(this.renderer.domElement.parentElement ?? document.body);
    this.burnEdge?.set(level, this.burnPulse);
  }

  /** A new tier's fire replaces the old one, which takes its screen fire with it; burning corpses keep their time. */
  private rebuildBurnView(): void {
    const old = this.burnView;
    if (!old) return;
    this.burnView = undefined;
    old.handOver(this.fire());
    old.dispose();
  }

  /** The burning bodies' fire is built with the first one, on the tier's columns. */
  private fire(): BurnView {
    this.burnView ??= new BurnView(this.scene, this.view.scene, this.view.camera, QUALITY[this.settings.quality].burning);
    return this.burnView;
  }

  private updateCarrapetaView(): void {
    const state = this.carrapeta;
    const holder = state?.kind === 'held' ? state.holder : -1;
    const firstPerson = this.spectator
      ? this.cameraMode === 'first' && holder === this.followedId && holder >= 0
      : this.alive && holder === this.myId;
    const tier = QUALITY[this.settings.quality];
    // Batata Quente: the holder's aura gains its red layer, on every player's screen (remote holders included).
    const frenzy = state !== null && state.frenzyUntilMs > this.serverNow();
    this.hud.setCarrapetaAura(tier.carrapetaAura && firstPerson, frenzy);
    // The top and the flame aura draw on every tier; only the beam and the floor ring follow carrapetaAura.
    if (state && state.kind !== 'none') this.carrapetaView ??= new CarrapetaView(this.scene);
    this.carrapetaView?.update(state, this.remotes.get(holder)?.avatar.root, this.elapsed, tier, frenzy);
  }

  /** E pressed where it cannot plant or defuse: say why instead of failing silently. */
  private explainUse(): void {
    const bomb = this.bomb;
    if (!bomb) return;
    const places = bombPlaces(this.map, this.bombBases, bomb.attackers);
    const reason = useRefusal({ bomb, myId: this.myId, myTeam: this.myTeam, me: this.me, places, name: id => this.nameOf(id).name, practice: this.match.phase === 'warmup' });
    if (!reason) return;
    this.hud.info(reason);
    this.sfx.denied();
  }

  /** Keyboard clatter from the laptop while someone plants or defuses it, so everyone nearby hears the race. */
  private typeOnBomb(): void {
    const bomb = this.bomb;
    const typingAt = bomb?.state === 'planting' ? this.carrierPose(bomb.carrier) : bomb?.state === 'planted' && bomb.defuser >= 0 ? bomb : undefined;
    const wall = performance.now();
    if (!typingAt || wall < this.nextKeystrokeAt) return;
    this.sfx.keystroke({ x: typingAt.x, y: typingAt.y, z: typingAt.z });
    this.nextKeystrokeAt = wall + KEYSTROKE_MIN_MS + Math.random() * KEYSTROKE_JITTER_MS;
  }

  private beepBomb(now: number): void {
    const bomb = this.bomb;
    if (bomb?.state !== 'planted') {
      this.nextBombBeepAt = 0;
      return;
    }
    const wall = performance.now();
    if (wall < this.nextBombBeepAt) return;
    const urgency = fuseUrgency(bomb, now);
    if (bomb.blackFriday) this.sfx.rushBeep(bomb, urgency);
    else this.sfx.bombBeep(bomb, urgency);
    this.nextBombBeepAt = wall + beepIntervalMs(urgency);
  }

  private updateBombHud(hud: Hud, now: number): void {
    const bomb = this.bomb;
    if (this.match.mode === 'zumbi') {
      hud.setBomb({
        text: tsunamiStatus(this.zombieRound, now) ?? this.survivorLine() ?? zombieStatus(this.zombieRound, now, this.myId, (id) => this.nameOf(id).name, this.controlLabels.use),
        plant: rebootProgress(this.zombieRound, now),
        role: this.spectator ? null : zombieRole(this.zombieRound, this.myTeam),
        blackFriday: false, carry: null, activity: null,
      });
      hud.setDefuse(null);
      return;
    }
    if (!bomb) {
      const lunch = this.lunch;
      const role = this.spectator ? null
        : lunch ? lunchRole(lunch.attackers, this.myTeam, lunch.rush)
          : this.alive ? carrapetaRole(this.carrapeta, this.myId, now) : null;
      hud.setBomb({ text: null, plant: -1, role, blackFriday: false, carry: null, activity: null });
      hud.setDefuse(defuseBannerScene(this.defuseBanner, now));
      return;
    }
    hud.setBomb({
      text: bombStatus(bomb, now, this.myId, this.myTeam, id => this.nameOf(id).name, this.match.phase === 'warmup', this.controlLabels.use),
      plant: plantProgress(bomb, now),
      role: bombRole(bomb, this.myTeam, this.match.phase === 'warmup'),
      blackFriday: bomb.blackFriday,
      carry: this.spectator ? null : carryNotice(bomb, this.myId, this.controlLabels.use, bombPlaces(this.map, this.bombBases, bomb.attackers)),
      activity: this.spectator ? bombActivity(bomb, now, id => this.nameOf(id)) : null,
    });
    const defusing = bomb.state === 'planted' && bomb.defuser >= 0 && bomb.defuser === this.laptopViewerId();
    if (defusing) this.defuseVariant = bomb.variant;
    hud.setDefuse(defusing ? { variant: bomb.variant, progress: defuseProgress(bomb, now), timeMs: now } : defuseBannerScene(this.defuseBanner, now));
  }

  /**
   * The siren, the voice and the caption. The round's speech rides the radio channel, so it never cuts the announcer; a
   * Tsunami de Zumbis is the announcer's own call, over a roar that grows until it hits.
   */
  private onAlarm(e: AlarmEvent): void {
    this.world?.startAlarm(ALARM_SECONDS);
    this.sfx.siren(ALARM_SECONDS, ALARM_WAILS);
    if (e.what === 'tsunami') this.sfx.tsunami(ZOMBIE_TSUNAMI_WARNING_MS / 1000);
    else if (this.settings.radioVoice) this.speakRadio(ALARM_SPEECH, this.settings.volume);
    const title = alarmTitle(e.what);
    const caption = alarmCaption(e.what, !this.spectator && this.myTeam === ZOMBIE_TEAM);
    this.hud.announceAlarm(title, caption, ALARM_SECONDS * 1000);
    this.hud.info(e.what === 'tsunami' ? `${title} · ${caption}` : caption, '#ff5b4d');
  }

  /** The stages of somebody's infection: the cough is left to the choir, the fall and the rise have one sound each. */
  private onInfection(e: InfectionEvent): void {
    const who = this.nameOf(e.id);
    const at = this.playerPosition(e.id);
    if (e.what === 'fall') {
      this.sfx.infectedFall(at);
      this.hud.info(`${who.name} caiu com fork()`, who.color);
    }
    if (e.what === 'rise') {
      this.risenAt.set(e.id, this.serverNow());
      this.sfx.infectedRise(at);
      this.hud.info(`${who.name} virou zumbi`, this.teams()[ZOMBIE_TEAM].color);
    }
  }

  /** A dose taken: the cabinet goes dull at once, without waiting for the next snapshot. */
  private onAntidote(e: { id: number; at: number }): void {
    this.sfx.antidote(this.playerPosition(e.id));
    this.antidoteReady = this.antidoteReady.map((ready, at) => (at === e.at ? false : ready));
    // The cooldown starts now, so the prompt counts it down from this frame; the next snapshot replaces the estimate.
    const again = this.antidoteAgainAt.slice();
    again[e.at] = this.serverNow() + ANTIDOTE_COOLDOWN_SECONDS * 1000;
    this.antidoteAgainAt = again;
    if (e.id === this.myId) this.hud.info('wait() (antídoto) tomado: infecção zerada', '#2fd16a');
  }

  // ------------------------------------------------------------ escape: the helicopter, turrets, civilians

  /** The escape's snapshot: what collision predicts with (the parked helicopter and the wrecks) and what the scene draws next. */
  private onEscape(rows: EscapeRows | undefined): void {
    const table = this.map.rescue;
    if (!rows || !table) {
      // The round ends on the take-off tick: the helicopter keeps climbing in view through the pause.
      const climbing = this.escape.flying && this.elimination?.kind === 'pause';
      if (!climbing) this.escape.clear();
      this.codeRedVoice.reset();
      if (this.escapeScene) this.escapeScene.group.visible = climbing;
      this.syncHulks();
      return;
    }
    const view = readEscape(rows, table);
    const line = this.codeRedVoice.step(view.codeRed.alarmTicks);
    if (line && this.settings.radioVoice) this.speakCodeRed(line, this.settings.volume);
    this.escape.push(view, this.serverNow());
    if (this.escapeScene) this.escapeScene.group.visible = true;
    this.syncHulks();
  }

  /** The collision hulks, in the order the server sets them (`Game.syncEscape`): the escape's solids, then the rubble. */
  private syncHulks(): void {
    this.collision.setHulks(hulksOf(this.escape.latest?.solids ?? [], this.hazardSolids));
  }

  /** The base's hazards from the snapshot: their rows, and the rubble that is solid now, which collision holds. */
  private onHazards(rows: HazardRows | undefined): void {
    const places = this.map.hazards;
    this.hazards.push(rows, this.serverNow());
    this.hazardSolids = rows && places ? hazardSolidsOf(hazardStateOf(rows, places), places) : [];
    this.syncHulks();
  }

  /** Each frame: the escape as the snapshots blend to, with the rule state beside it for the parts and the satellite. */
  private updateEscape(dt: number): void {
    const table = this.map.rescue;
    const view = this.escape.sample(this.serverNow());
    if (!table || !view || !this.escapeScene) {
      this.rotorLoop?.speed(0);
      this.flying = { jet: false, heli: false };
      return;
    }
    const powered = (this.base?.blackoutMs ?? 0) === 0;
    this.escapeScene.update(view, escapeStateOf(view, table, { powered, tick: this.liftTick() }), this.serverNow() / TICK_MS, dt, this.camera.position, this.radarBlips);
    const rotor = this.escapeScene.rotorSound;
    this.rotorLoop?.speed(rotor.share);
    this.rotorLoop?.move(rotor.at);
    this.startFlybys(view);
  }

  /** A passing aircraft's sound starts once, where it is on its path when the viewer first sees it. */
  private startFlybys(view: EscapeView): void {
    const now = this.serverNow();
    for (const kind of AIRCRAFT_KINDS) {
      const row = view.flyovers[kind];
      if (row && !this.flying[kind] && this.escapeCrowd.allow(`flyby-${kind}`, now)) {
        const { halfPathUnits, speedUnitsPerSec } = AIRCRAFT_SPECS[kind];
        const at = (u: number): Vec3 => ({ x: Math.cos(row.yaw) * u, y: row.height, z: Math.sin(row.yaw) * u });
        this.sfx.flyby(kind, at(row.u), at(halfPathUnits), (halfPathUnits - row.u) / speedUnitsPerSec);
      }
      this.flying[kind] = row !== null;
    }
  }

  /** Each frame: the hazards as the snapshots age to, their view, the countdown and the viewer's meters, and their sounds. */
  private updateHazards(dt: number): void {
    const places = this.map.hazards;
    const rows = places ? this.hazards.sample(this.serverNow()) : null;
    if (!places || !rows) {
      this.hazardState = null;
      this.hazardLoops.update(dt, this.camera.position, []);
      if (this.hazardsShown) {
        this.hazardsView?.update({}, dt, this.camera.position);
        this.hazardsShown = false;
      }
      this.world?.setMineFailure(null);
      this.world?.setNitrogen(undefined, dt, this.elapsed);
      this.hud.setUnderwater(false);
      this.hud.setHazardLine(null);
      this.hud.setHazardMeters([]);
      this.hazardEdgeOverlay?.set(NO_EDGES);
      return;
    }
    const now = this.serverNow();
    const state = hazardStateOf(rows, places);
    this.hazardState = state;
    this.hazardsShown = true;
    this.world?.setNitrogen(state.nitrogen, dt, this.elapsed);
    this.hazardsView?.update(hazardPicturesOf(state, { tick: tickAt(now), powered: (this.base?.blackoutMs ?? 0) === 0 }), dt, this.camera.position);
    const { failure } = state.lamps;
    this.world?.setMineFailure(failure && { startTick: this.liftTick() - failure.age, x: failure.x, z: failure.z, seed: failure.seed });
    const mine = this.alive && !this.spectator ? mineWarning(state, places, this.me) : null;
    this.hud.setHazardLine(mine ?? hazardCountdownLine(state, places));
    const underwater = this.alive && !this.spectator && viewerUnderwater(places, state.flood, this.me, this.me.stance !== STANCE.STAND);
    this.hud.setUnderwater(underwater);
    if (underwater && this.every('drown', DROWN_GURGLE_SECONDS, dt)) this.sfx.drownGurgle();
    const body = this.alive && !this.spectator ? state.bodies.find((b) => b.id === this.myId) : undefined;
    if (body) {
      this.hud.setHazardMeters(hazardMetersOf(body).map((m) => ({ label: hazardMeterLabel(m.key, body), share: m.share, colour: HAZARD_METER_COLOUR[m.key] })));
    } else {
      this.hud.setHazardMeters([]);
    }
    this.updateGeiger(dt, body?.dose ?? 0);
    this.updateHazardEdges(body?.cold ?? 0, now);
    this.hazardRepeats(state, places, dt, now);
    this.hazardLoops.update(dt, this.camera.position, hazardSourcesOf(state, places));
  }

  /** Frost, shock and heat at the edge of the viewer's own screen. The layers are built with the first hazard round. */
  private updateHazardEdges(cold: number, now: number): void {
    this.hazardEdgeOverlay ??= new HazardEdgeOverlay(this.renderer.domElement);
    const harm = this.alive && !this.spectator && this.harmShown;
    this.hazardEdgeOverlay.set(hazardEdges({
      cold, seconds: this.elapsed, reducedMotion: this.reducedMotion,
      harm: harm ? { icon: harm.icon, ageMs: HARM_SHOW_MS - (harm.until - now) } : null,
    }));
  }

  /** The Geiger counter: clicks at a rate that grows with the viewer's dose. The crowd rule keeps them to a few a second. */
  private updateGeiger(dt: number, dose: number): void {
    const rate = geigerRate(dose);
    if (rate <= 0) {
      this.geigerDue = 0;
      return;
    }
    this.geigerDue -= dt;
    if (this.geigerDue > 0) return;
    this.geigerDue = (1 / rate) * (0.5 + Math.random());
    this.playHazardSound('geiger', null, this.serverNow());
  }

  /** The sounds a hazard repeats while it runs: a fire crackles in its room, the flood rushes at the valve. */
  private hazardRepeats(state: HazardState, places: BaseHazards, dt: number, now: number): void {
    if (lavaBubbling(state.lava) && this.every('lavaBubbling', GURGLE_SECONDS, dt)) {
      const drain = nearestLavaDrain(places.lava.drains, places.lava.floorY, this.camera.position);
      if (drain) this.sfx.eruptionGurgle([drain]);
    }
    if (state.short.phase === 'sealed' && this.every('crackle', FIRE_CRACKLE_SECONDS, dt)) {
      this.playHazardSound('crackle', roomSpot(places, state.short.room), now);
    }
    if (state.flood.filling && state.flood.level > 0 && this.every('rush', FLOOD_RUSH_SECONDS, dt)) {
      this.playHazardSound('splash', places.valve.at, now);
    }
  }

  /** True once every `seconds` (a random share of it, so repeats do not beat): the timer counts down while the hazard runs. */
  private every(name: string, seconds: number, dt: number): boolean {
    const left = (this.hazardTimers.get(name) ?? 0) - dt;
    if (left > 0) {
      this.hazardTimers.set(name, left);
      return false;
    }
    this.hazardTimers.set(name, seconds * (0.5 + Math.random()));
    return true;
  }

  /** A hazard's event: its notice in the HUD, and its sound where it happened, through the crowd rule. */
  private onHazardEvent(ev: HazardEvent): void {
    const places = this.map.hazards;
    if (!places) return;
    const notice = hazardNotice(ev, places, this.myId);
    if (notice) this.hud.info(notice.text, NOTICE_COLOUR[notice.tone]);
    const sound = hazardSound(ev, this.myId);
    if (sound) this.playHazardSound(sound, hazardSpot(ev, places) ?? this.escapeSpot(), this.serverNow());
  }

  /** One hazard sound, quieter the farther it is; `at` null plays it at the viewer. Thunder pans by where the strike is. */
  private playHazardSound(kind: HazardSound, at: Vec3 | null, now: number): void {
    if (!this.hazardCrowd.allow(kind, now)) return;
    const pos = at ? { x: at.x, y: at.y, z: at.z } : null;
    switch (kind) {
      case 'beep':
        this.sfx.beep(true);
        break;
      case 'denied':
        this.sfx.denied();
        break;
      case 'click':
        this.sfx.click();
        break;
      case 'geiger':
        this.sfx.geiger();
        break;
      case 'boom':
        this.sfx.boom(pos);
        break;
      case 'arc':
        this.sfx.arc(pos);
        break;
      case 'rumble':
        this.sfx.rumble(pos);
        break;
      case 'hiss':
        this.sfx.ductHiss(pos);
        break;
      case 'splash':
        this.sfx.splash(true, pos);
        break;
      case 'drop':
        this.sfx.splash(false, pos);
        break;
      case 'power-down':
        this.sfx.powerDown();
        break;
      case 'crackle':
        this.sfx.burnCrackle(pos);
        break;
      case 'mine-beep':
        this.sfx.bombBeep(pos, 1);
        break;
      case 'thunder': {
        if (!at) break;
        const dx = at.x - this.me.x;
        const dz = at.z - this.me.z;
        this.sfx.thunder(Math.hypot(dx, dz), Math.atan2(dx, dz) - this.me.yaw, 0);
        break;
      }
    }
  }

  /** The base's rewards from the snapshot: the rows of the round, or nothing once the round is over. */
  private onRewards(rows: RewardRows | undefined): void {
    const places = this.map.rewards;
    if (!rows || !places) {
      this.rewards.reset();
      this.findChimeIn = 0;
      return;
    }
    this.rewards.push(rows, places, this.serverNow());
  }

  /** Each frame: the rewards as the snapshots age to, their view, the HUD's needle, chips and objective, and the find's chime. */
  private updateRewards(dt: number): void {
    const now = this.serverNow();
    for (const ev of this.rewards.takeEvents()) this.onRewardEvent(ev);
    const places = this.map.rewards;
    const state = places ? this.rewards.sample(now) : null;
    if (!places || !state || !this.rewardsView) {
      this.dogBarks.update(dt, false);
      if (this.rewardsView) this.rewardsView.group.visible = false;
      this.hud.setRewardNeedle(null);
      this.hud.setSchedulerPanel(null);
      this.hud.setRewardChips([]);
      this.hud.setObjective(null);
      return;
    }
    this.rewardsView.group.visible = true;
    this.rewardsView.update(state, dt, this.camera.position);
    const hud = rewardHud(state, this.alive && !this.spectator ? this.myId : -1);
    this.hud.setRewardNeedle(hud.needle);
    this.hud.setSchedulerPanel(hud.scheduler);
    this.hud.setRewardChips(rewardChips(hud));
    this.hud.setObjective(armingLine({
      survivor: this.survivorOnBase(), pistolOnly: this.me.primary === WEAPON.HAMMER, active: state.active,
    }));
    this.chimeFind(state, places, now, dt);
    this.updateDogBarks(state, dt);
  }

  /** The viewer's dog barks at the zombies it hunts: a zombie in its reach of the viewer, on the viewer's floor. */
  private updateDogBarks(state: RewardState, dt: number): void {
    const dog = state.dogs.find((d) => d.owner === this.myId && d.left > 0);
    const hunting = dog !== undefined && this.alive && !this.spectator && dogHunts(this.me, this.visibleZombies());
    const due = this.dogBarks.update(dt, hunting);
    if (dog && due) this.sfx.dogBark(dog.at);
  }

  /** Where the zombies the viewer can see stand, in zombie process. */
  private visibleZombies(): Vec3[] {
    if (this.match.mode !== 'zumbi') return [];
    return [...this.remotes.values()]
      .filter((r) => r.visible && this.nameOf(r.id).team === ZOMBIE_TEAM)
      .map((r) => ({ x: r.last.x, y: r.last.y, z: r.last.z }));
  }

  /** The hidden find's soft chime, placed at its nook: it repeats while the viewer is near it on its floor, as the preview's ping does. */
  private chimeFind(state: RewardState, places: BaseRewards, now: number, dt: number): void {
    this.findChimeIn -= dt;
    if (this.findChimeIn > 0) return;
    this.findChimeIn = FIND_CHIME_REPEAT_SECONDS;
    if (!this.alive || this.spectator) return;
    const due = findChime(state, places, this.me);
    if (due && this.rewardCrowd.allow('chime', now)) this.sfx.loot(due.spot);
  }

  /** A reward's event: its notice for the viewer, and its sound where it happened, through the crowd rule. */
  private onRewardEvent(ev: RewardEvent): void {
    const places = this.map.rewards;
    if (!places) return;
    const specimen = SPECIMEN_NAMES[this.rewards.latest?.specimen ?? 0];
    const notice = rewardNotice(ev, this.myId, specimen);
    if (notice) this.hud.info(notice.text, NOTICE_COLOUR[notice.tone]);
    const banner = sandboxBanner(ev, specimen);
    if (banner) this.hud.announceSandbox(banner);
    const sound = rewardSound(ev);
    const own = 'target' in ev && ev.target === this.myId;
    if (sound && (own || !OWN_REWARD_SOUNDS.has(sound))) this.playRewardSound(sound, rewardSpot(ev, places), this.serverNow());
  }

  /** One reward sound, placed where it happened; `at` null plays it at the viewer. */
  private playRewardSound(kind: RewardSound, at: Vec3 | null, now: number): void {
    if (!this.rewardCrowd.allow(kind, now)) return;
    const pos = at ? { x: at.x, y: at.y, z: at.z } : null;
    switch (kind) {
      case 'deploy': this.sfx.deploy(); break;
      case 'loot': this.sfx.loot(pos); break;
      case 'pickup': this.sfx.bagTake(false); break;
      case 'rumble': this.sfx.rumble(pos); break;
      case 'boom': this.sfx.boom(pos); break;
      case 'beep': this.sfx.beep(true); break;
      case 'denied': this.sfx.denied(); break;
      case 'click': this.sfx.click(); break;
      case 'fanfare': this.sfx.fanfare(); break;
    }
  }

  /** The reward place USE would act on for the viewer, with its distance: the same `rewardChoice` the server runs. */
  private rewardPressLine(s: PlayerState): UseLine | null {
    const places = this.map.rewards;
    const state = this.rewards.latest;
    if (!places || !state || !this.alive || this.spectator) return null;
    const user = {
      id: this.myId, x: s.x, y: s.y, z: s.z, alive: true, zombie: this.myTeam === ZOMBIE_TEAM, onFoot: !s.fallen && !s.dropping,
      ill: s.coughing,
    };
    return rewardPrompt(places, state, user, this.controlLabels.use);
  }

  /** The viewer is alive, not a spectator and a survivor on a map with rewards in zombie process: the one who starts unarmed (`Game.startsUnarmed`). */
  private survivorOnBase(): boolean {
    return this.map.rewards !== undefined && this.match.mode === 'zumbi' && this.alive && this.spectator === null && this.myTeam !== ZOMBIE_TEAM;
  }

  /** The escape's events: a notice for the viewer, and its sound through the crowd rule. Shots are sounds only. */
  private onEscapeEvent(e: EscapeEvent): void {
    const now = this.serverNow();
    if (e.k === 'escape') this.escape.takeOff(now, e.ids.includes(this.myId));
    if (e.k === 'crash-started' && this.escapeCrowd.allow(`crash-${e.kind}`, now)) this.sfx.crashWhine(e.kind, { x: e.x, y: 0, z: e.z });
    if (e.k === 'turret-fired') {
      this.playTurretShot(e.index, e.target, now);
      return;
    }
    const notice: EscapeNotice | null = escapeNotice(e, this.myId);
    if (!notice) return;
    this.hud.info(notice.text, NOTICE_COLOUR[notice.tone]);
    if (notice.sound) this.playEscapeSound(notice.sound, notice.at ? { x: notice.at.x, y: 0, z: notice.at.z } : this.escapeSpot(), now);
  }

  private playEscapeSound(sound: NonNullable<EscapeNotice['sound']>, at: Vec3, now: number): void {
    if (!this.escapeCrowd.allow(sound, now)) return;
    switch (sound) {
      case 'siren':
        this.sfx.siren(ALARM_SECONDS, ALARM_WAILS);
        break;
      case 'boom':
        this.sfx.boom(at);
        break;
      case 'beep':
        this.sfx.beep(true);
        break;
      case 'fanfare':
        this.sfx.fanfare();
        break;
      case 'denied':
        this.sfx.denied();
        break;
      case 'click':
        this.sfx.click();
        break;
    }
  }

  /** A turret's shot: a tracer to the zombie it hit, and its sound, quieter the farther the viewer is from the turret. */
  private playTurretShot(index: number, target: number, now: number): void {
    const at = this.map.rescue?.turrets[index];
    if (!at) return;
    const feet = this.bodyFeet(target);
    if (feet) {
      const { muzzle, end } = turretRound(at, feet);
      shotMuzzle.copy(muzzle);
      this.effects.projectile(shotMuzzle, shotEnd.copy(end), shotMuzzle, TURRET_ROUND, this.fogVisibilityAt(shotMuzzle));
    }
    if (!this.escapeCrowd.allow('turret', now)) return;
    this.sfx.turretFire(at, crowdShare(Math.hypot(this.me.x - at.x, this.me.z - at.z)));
  }

  /** Where an escape sound with no place of its own comes from: the helicopter's pad. */
  private escapeSpot(): Vec3 {
    return this.map.rescue?.helicopterPad ?? { x: 0, y: 0, z: 0 };
  }

  /** The base hurt the viewer: its cause shows beside the health bar for a moment. */
  private onHarm(e: BaseHarmEvent): void {
    const { icon, word } = HARM_CAUSE[e.cause];
    const until = this.serverNow() + HARM_SHOW_MS;
    this.harmShown = { icon, word, until };
    this.harmsShown.set(icon, { icon, word, until });
  }

  /** The escape's press for the viewer, with its distance: the same `escapeChoice` the server runs on the same rule state. */
  private escapeUseLine(s: PlayerState): UseLine | null {
    const table = this.map.rescue;
    const view = this.escape.latest;
    if (!table || !view || !this.alive || this.spectator) return null;
    const user = { id: ruleId(this.myId), x: s.x, y: s.y, z: s.z, zombie: this.myTeam === ZOMBIE_TEAM, alive: true, able: !s.fallen && !s.dropping };
    const state = escapeStateOf(view, table, { powered: (this.base?.blackoutMs ?? 0) === 0, tick: this.liftTick() });
    const choice = escapeChoice(table, state, user, this.rivalDistance(s));
    if (!choice) return null;
    return { distance: choice.distance, line: escapeAnswerLine(choice, table, state, { key: this.controlLabels.use, viewer: user.id }) };
  }

  /** The field radio's line for the viewer: a press at the nearest radio in reach, asking for the helicopter when it is the one to ask. */
  private fieldRadioUseLine(s: PlayerState): UseLine | null {
    const table = this.map.rescue;
    if (!table || !this.alive || this.spectator || this.myTeam === ZOMBIE_TEAM) return null;
    const view = this.escape.latest;
    const state = view ? escapeStateOf(view, table, { powered: (this.base?.blackoutMs ?? 0) === 0, tick: this.liftTick() }) : null;
    return fieldRadioLine({
      key: this.controlLabels.use,
      distance: nearestFieldRadio(table.radios, s),
      talking: this.desk?.isTalking ?? false,
      asksHelicopter: state !== null && radioWantsHelicopter(state),
    });
  }

  /** Each frame: the radio's static, the station's duck and the set's dip. Only the base has a radio. */
  private updateDesk(dt: number): void {
    this.desk?.update(dt, this.camera.position, this.map.rescue?.radios ?? [], { active: this.base !== null, powered: (this.base?.blackoutMs ?? 0) === 0 });
  }

  /** The hazard place USE would act on for the viewer, with its distance: the same `hazardChoice` the server runs. Null for zombies and the fallen. */
  private hazardPressLine(s: PlayerState): UseLine | null {
    const places = this.map.hazards;
    const state = this.hazardState;
    if (!places || !state || !this.alive || this.spectator || s.fallen || s.dropping) return null;
    const user = { x: s.x, y: s.y, z: s.z, zombie: this.myTeam === ZOMBIE_TEAM };
    return hazardUseLine(places, state, user, this.controlLabels.use, this.rivalDistance(s));
  }

  /** The one line a survivor reads in the reboot and the escape: what is still missing. Null for zombies and the rest. */
  private survivorLine(): string | null {
    const view = this.escape.latest;
    const round = this.zombieRound;
    if (!view || !round || (round.phase !== 'reboot' && round.phase !== 'escape')) return null;
    if (this.spectator || !this.alive || this.myTeam === ZOMBIE_TEAM) return null;
    return missingLine(view, { survivor: true, tick: this.liftTick() });
  }

  // ------------------------------------------------------------ base: doors, cards, power and lifts

  /** The base's state from a snapshot: what collision predicts with, the cards on the floor and the sounds of what moved. */
  private onBase(ba: BaseSnapshot | undefined, bc: readonly number[] | undefined): void {
    if (!ba || !this.baseTable) return;
    const previous = this.base;
    const view = baseViewOf(this.map, ba, bc);
    this.base = view;
    this.blackoutEndsAt = this.serverNow() + view.blackoutMs;
    this.collision.barriers = view.barriers;
    this.collision.liftTrips = view.trips;
    this.world?.setLyingCards(view.lying);
    for (const item of view.lying) this.cardSeen.set(item.card, item.seen);
    const held = new Set(previous?.held ?? []);
    for (const card of view.held) {
      if (!held.has(card)) this.onCardPicked(card);
    }
    // The first snapshot only says where things stand: nothing moved in front of the player yet.
    if (previous) this.onBaseMoved(previous, view);
  }

  private onCardPicked(card: CardId): void {
    this.sfx.cardPicked();
    this.hud.info(cardPicked(card), CARD_META[card].colour);
  }

  /** A door or grille that started to move, and a called cab that was sent: one sound each, where it is. */
  private onBaseMoved(previous: BaseView, view: BaseView): void {
    const defs = this.map.barriers ?? [];
    view.barriers.forEach((state, index) => {
      const before = previous.barriers[index];
      // A snapshot leaves a barrier at rest out of its rows, so `since` is 0 there and a fresh movement has a later tick.
      if (state.since === 0 || state.since === before?.since) return;
      const def = defs[index];
      this.sfx.barrierMoved(def.kind, def);
    });
    this.map.lifts.forEach((lift, index) => {
      const trip = view.trips[index];
      if (trip.departs === 0 || trip.departs === previous.trips[index]?.departs) return;
      this.sfx.liftMotor({ x: (lift.minX + lift.maxX) / 2, y: trip.from, z: (lift.minZ + lift.maxZ) / 2 });
    });
  }

  /** The base's events: power, a clawed door, a denied card and a refusal of a lift order. */
  private onBaseEvent(e: BaseEvent): void {
    switch (e.k) {
      case 'power':
        if (e.on === 0) {
          this.sfx.powerDown();
          this.hud.info(BLACKOUT_CAPTION, '#ff5b4d');
        } else {
          this.sfx.powerUp();
          this.hud.info(POWER_BACK_CAPTION, '#2fd16a');
        }
        return;
      case 'door': {
        const def = this.map.barriers?.[e.index];
        if (!def) return;
        this.hud.info(brokenText(def), '#ff5b4d');
        this.sfx.barrierBroken(def);
        this.world?.breakBarrier(e.index);
        return;
      }
      case 'denied':
        if (e.door !== undefined) this.world?.refuseBarrier(e.door);
        if (e.id !== this.myId) return;
        this.onDenied(e);
        return;
      case 'refused':
        if (e.id === this.myId) this.onLiftRefused(e.why);
        return;
    }
  }

  private onDenied(e: Extract<BaseEvent, { k: 'denied' }>): void {
    if (e.seen >= 0) this.cardSeen.set(e.card, e.seen);
    const text = deniedText(askingName(this.map, e), e.card, spotName(this.map, e.seen));
    this.sfx.cardDenied();
    if (e.lift !== undefined) this.cabRefusal = { text, until: this.serverNow() + CAB_NOTICE_MS };
    this.hud.info(text, '#ff5b4d');
  }

  /** A refusal follows a lift order only when it comes soon after it; a door's refusal is shown by the press itself. */
  private onLiftRefused(why: BaseRefusal): void {
    const order = this.liftOrder;
    if (!order || this.serverNow() - order.at > LIFT_ANSWER_WINDOW_MS) return;
    const text = liftRefusalText(why, order.order);
    this.cabRefusal = { text, until: this.serverNow() + CAB_NOTICE_MS };
    this.sfx.denied();
    this.hud.info(text);
  }

  /** What a key orders of the lift where the viewer stands: up or down inside a cab, a call at a shaft whose cab is away, else nothing. */
  private liftOrderOf(code: string): LiftOrder | null {
    const view = this.base;
    if (!view || !this.alive || this.spectator) return null;
    if (this.cabOf(this.me, view) >= 0) return this.input.matches('liftUp', code) ? 'up' : this.input.matches('liftDown', code) ? 'down' : null;
    if (!this.input.matches('liftCall', code) || this.baseUser(view, this.me).zombie) return null;
    const call = this.callStateAt(this.me, view);
    return call && canCallCab(call) ? 'call' : null;
  }

  /** The called cab a survivor stands in, -1 for none. */
  private cabOf(s: PlayerState, view: BaseView): number {
    if (this.baseUser(view, s).zombie) return -1;
    const tick = this.liftTick();
    return this.map.lifts.findIndex((lift, i) => lift.called && inCabOf(lift, view.trips[i], tick, s.x, s.y, s.z));
  }

  /** A cab order from a key: one stop up or down from inside, or a call. The server answers, and refuses with a reason. */
  private pressLift(order: LiftOrder): void {
    if (!this.base || !this.alive || this.spectator || !this.map.lifts.some((lift) => lift.called)) return;
    this.liftOrder = { order, at: this.serverNow() };
    this.net.send({ t: 'lift', order });
  }

  /** USE at a place that takes a card: the card that opens it is accepted here, so the sound and the caption come at once. */
  private pressBaseUse(): void {
    const choice = this.baseChoice(this.me);
    if (choice?.answer.kind !== 'latch' || choice.answer.use.kind !== 'moved' || !choice.answer.use.paid) return;
    this.sfx.cardAccepted();
    this.handProps?.swipeCard(choice.answer.use.paid);
    this.hud.info(accessGranted(choice.answer.use.paid), CARD_META[choice.answer.use.paid].colour);
  }

  /** What USE does for the viewer at the base now, nearest place first (the terminal and a cabinet count as rivals). */
  private baseChoice(s: PlayerState): UseChoice | null {
    const view = this.base;
    if (!this.baseTable || !view || !this.alive || this.spectator) return null;
    return useChoice(this.baseTable, this.baseWorld(view), this.baseUser(view, s), this.rivalDistance(s));
  }

  private baseWorld(view: BaseView): BaseWorld {
    return { barriers: view.barriers, cards: view.lying, powered: view.blackoutMs === 0, tick: this.liftTick() };
  }

  private baseUser(view: BaseView, s: PlayerState): BaseUser {
    return { x: s.x, y: s.y, z: s.z, zombie: this.match.mode === 'zumbi' && this.myTeam === ZOMBIE_TEAM, held: new Set(view.held) };
  }

  /** The distance to the zombie terminal or cabinet the viewer stands at, which a base place must beat to take the hint line. */
  private rivalDistance(s: PlayerState): number {
    let nearest = Infinity;
    const terminal = this.map.terminal;
    if (terminal && this.zombieRound?.phase === 'reboot' && this.myTeam !== ZOMBIE_TEAM && inTerminalReach(terminal, s)) {
      nearest = Math.min(nearest, Math.hypot(s.x - terminal.x, s.z - terminal.z));
    }
    const at = antidoteAt(this.map.antidotes ?? [], s);
    const cabinet = this.map.antidotes?.[at];
    if (cabinet) nearest = Math.min(nearest, Math.hypot(s.x - cabinet.x, s.z - cabinet.z));
    return nearest;
  }

  /** The base's line for the hint: the cab's buttons inside a called cab, else the nearest place's prompt, else the call. */
  private baseHintLine(s: PlayerState): string | null {
    const view = this.base;
    if (!this.baseTable || !view || !this.alive || this.spectator) return null;
    const tick = this.liftTick();
    const keys = { up: this.controlLabels.liftUp, down: this.controlLabels.liftDown, call: this.controlLabels.liftCall };
    const user = this.baseUser(view, s);
    const inside = this.cabOf(s, view);
    if (inside >= 0) {
      const refusal = this.cabRefusal && this.cabRefusal.until > this.serverNow() ? this.cabRefusal.text : null;
      return cabLine({
        lifts: this.map.lifts, floors: (y) => stopName(this.map, y), lift: inside, trip: view.trips[inside], tick,
        x: s.x, y: s.y, z: s.z, held: new Set(view.held), cardRules: this.map.access?.liftCards ?? [], keys,
        powered: view.blackoutMs === 0, refusal,
      });
    }
    const choice = this.baseChoice(s);
    const baseLine: UseLine | null = choice
      ? { distance: choice.distance, line: usePrompt(choice, this.baseTable, { key: this.controlLabels.use, spot: (card) => this.spotOf(card) }) }
      : null;
    const line = pickUseLine(baseLine, this.escapeUseLine(s), this.hazardPressLine(s), this.fieldRadioUseLine(s), this.rewardPressLine(s));
    if (line) return line;
    if (user.zombie) return zombiePanelLine(this.baseTable, this.baseWorld(view), user);
    const call = this.callStateAt(s, view);
    return call && callLine({ ...call, keys });
  }

  /** The cab of the shaft in reach, as its call button sees it, or null when no shaft is near. */
  private callStateAt(s: PlayerState, view: BaseView): CallState | null {
    const tick = this.liftTick();
    const near = this.map.lifts.findIndex((lift, i) => lift.called && Math.hypot(s.x - (lift.minX + lift.maxX) / 2, s.z - (lift.minZ + lift.maxZ) / 2) < LIFT_CALL_REACH_UNITS);
    if (near < 0) return null;
    const cab = liftCab(this.map.lifts[near], tick, view.trips[near]);
    return {
      powered: view.blackoutMs === 0,
      cabBusy: cab.moving !== 0 || tick < view.trips[near].departs,
      atFloor: cab.moving === 0 && Math.abs(cab.y - s.y) < USE_HEIGHT_UNITS,
    };
  }

  /** Where the card kind was last seen, for a missing card's line. */
  private spotOf(card: CardId): string | null {
    return spotName(this.map, this.cardSeen.get(card));
  }

  /** The viewer's cards and the blackout countdown, for the HUD row; null where there is no base. */
  private baseStatus(now: number): BaseHud | null {
    const view = this.base;
    if (!view || !this.baseTable || this.spectator) return null;
    const left = Math.max(0, this.blackoutEndsAt - now);
    return {
      cards: view.held.map((card) => ({ card, name: CARD_META[card].name, symbol: CARD_META[card].symbol, colour: CARD_META[card].colour })),
      blackout: left > 0 ? blackoutCountdown(left) : null,
    };
  }

  /** Cabinets stand only in zombie process, the one mode that serves doses; another mode on the same map hides them. */
  private showAntidotes(): void {
    if (this.antidoteView) this.antidoteView.group.visible = this.match.mode === 'zumbi';
  }

  /**
   * Forgets the zombie process round the viewer was in, so nothing of it leaks into the next mode or match: the snapshot,
   * the infection and cough, the cabinets' cooldowns and the alarm still on screen.
   */
  private leaveZombieRound(): void {
    this.zombieRound = null;
    this.codeRedVoice.reset();
    this.desertWeatherCall.step(null);
    this.rewards.reset();
    this.findChimeIn = 0;
    this.infection = undefined;
    this.myCoughAt = 0;
    this.myFallAt = 0;
    this.risenAt.clear();
    this.sickOverlay?.set(null);
    this.choir.clear();
    this.antidoteAgainAt = [];
    this.antidoteReady = [];
    this.hud.clearEventBanner('alarm');
  }

  /** Where a player is now, as the client last saw them; null for one it does not draw, so the sound plays flat. */
  private playerPosition(id: number): { x: number; y: number; z: number } | null {
    if (id === this.myId) return null;
    const last = this.remotes.get(id)?.buf.at(-1);
    return last ? { x: last.x, y: last.y + 40, z: last.z } : null;
  }

  /** The line over the ammo in zombie process: what USE does at the terminal or at the cabinet the player stands at. */
  private zombiePromptLine(s: PlayerState, now: number): string | null {
    const terminal = this.map.terminal;
    const at = antidoteAt(this.map.antidotes ?? [], s);
    const next = at < 0 ? 0 : (this.antidoteAgainAt[at] ?? 0) - now;
    return zombiePrompt({
      alive: this.alive && this.spectator === null,
      zombie: this.myTeam === ZOMBIE_TEAM,
      fallen: s.fallen,
      rooted: s.rooted,
      round: this.zombieRound,
      atTerminal: terminal !== undefined && inTerminalReach(terminal, s),
      antidote: { at, ready: this.antidoteReady[at] ?? false, inMs: next },
      percent: this.infection?.[0] ?? 0,
      useKey: this.controlLabels.use,
    });
  }

  /** Whose hands the full-size laptop shows: yours, or the followed player's in first person; -1 for the other spectator cameras. */
  private laptopViewerId(): number {
    if (!this.spectator) return this.myId;
    return this.cameraMode === 'first' ? this.followedId : -1;
  }

  /** Explains the mode once as each live match starts, or as the player joins one, after the weapon list has closed and the player is in the drop. */
  private briefMode(): void {
    const key = briefKey(this.match);
    if (key === this.briefed) return;
    if (key && !keepsModeBrief(this.briefViewer())) return;
    this.briefed = key;
    if (key) this.hud.announceModeBrief(MODE_BRIEFS[this.match.mode]);
    else this.hud.clearModeBrief();
  }

  private briefViewer(): { spectator: boolean; dropping: boolean; onFoot: boolean } {
    return { spectator: this.spectator !== null, dropping: this.alive && this.serverState.dropping, onFoot: spawnsOnFoot(this.match.mode) };
  }

  /**
   * Takes the brief away as the player lands, so it never covers the fight. A brief still queued behind the lunch banner
   * was never seen, so the match counts as unexplained again and the brief comes back on the next drop.
   */
  private dropBriefOnLanding(): void {
    if (!this.briefed || keepsModeBrief(this.briefViewer())) return;
    if (this.hud.modeBriefQueued()) this.briefed = null;
    this.hud.clearModeBrief();
  }

  private deliveryTarget() {
    return this.deliveryIndex === undefined ? null : this.map.deliveries[this.deliveryIndex] ?? null;
  }

  private setDelivery(index?: number): void {
    const next = this.match.mode === 'ctf' && this.match.phase === 'live' ? index : undefined;
    if (this.deliveryIndex === next) return;
    this.deliveryIndex = next;
    const spot = this.deliveryTarget();
    this.deliveryView.update(spot);
    if (spot) this.hud.info(`Ponto de entrega: ${spot.name}`);
  }

  /** The restaurant of this round, for the beacon: null outside the mode. */
  private lunchTarget(): LunchTarget | null {
    const place = this.lunch ? this.map.restaurants[this.lunch.target] : undefined;
    if (!this.lunch || !place) return null;
    const side = this.spectator ? 'attack' : (lunchRole(this.lunch.attackers, this.myTeam, this.lunch.rush)?.side ?? 'attack');
    return { ...place, rush: this.lunch.rush, side };
  }

  /** Once per round: says where the colleagues must sit, and when it is a rush hour. */
  private announceLunchRound(): void {
    if (!this.lunch || this.lunch.endsAt === this.announcedLunchRound) return;
    this.announcedLunchRound = this.lunch.endsAt;
    const place = this.map.restaurants[this.lunch.target];
    if (!place) return;
    const { destination, rush } = lunchAnnouncement(this.lunch, place.name);
    this.hud.info(destination, '#ffe9a8');
    this.hud.announceLunch(signCanvas(place.brand), place.name, rush ? { tag: LUNCH_RUSH_TAG, pitch: LUNCH_RUSH_PITCH } : null);
    if (!rush) return;
    this.hud.info(rush, '#ff7a5c');
    this.sfx.blackFriday();
  }

  private onLunchEvent(e: Extract<GameEvent, { k: 'lunch' }>): void {
    const actor = this.nameOf(e.by);
    const text = lunchMessage(e, actor.name, LUNCH_COLLEAGUES[e.who] ?? 'colega', this.match.phase === 'live', this.teams()[e.team]);
    if (e.what === 'served' || e.what === 'full') {
      this.hud.announce(e.what === 'full' ? 'acabaram os lugares' : 'todo mundo almoçou', text, e.team !== this.myTeam);
      return;
    }
    this.hud.info(text, e.by >= 0 ? actor.color : this.teams()[e.team].color);
  }

  /** The two sides of the current match: their realms, or the legacy names from an older server. */
  private teams(): TeamPair {
    return teamPair(this.match.realms);
  }

  private onMatch(info: MatchInfo): void {
    const before = this.match;
    this.match = info;
    this.briefMode();
    // The rebuy memory is per match: a new match going live forgets the last purchase.
    if (info.phase === 'live' && before.phase !== 'live') this.lastBought = null;
    if (info.mode !== 'zumbi' || info.phase !== 'live') this.leaveZombieRound();
    this.syncLoadoutLock();
    if (info.phase !== 'live' || info.mode !== before.mode || info.map !== before.map) this.elimination = undefined;
    if (info.phase !== before.phase || info.mode !== before.mode || info.map !== before.map) {
      this.clearReplay();
      this.replaysMuted = false;
      this.shotFx.clear();
      this.leadHolder = null;
      this.hud.clearEventBanner('lead');
      this.roundWins.clear();
      this.hud.clearEventBanner('round');
    }
    if (!this.spectator && (info.phase !== before.phase || info.mode !== before.mode || info.map !== before.map)) {
      this.deathAt = 0;
      this.resetRoundWatch();
      this.hud.setDeath(null);
    }
    if (info.mode !== 'carrapeta' || info.phase !== 'live') this.clearCarrapeta();
    if (info.mode !== 'ctf') this.flags = [];
    if (info.phase !== 'live' || info.mode !== before.mode || info.map !== before.map) this.setDelivery();
    if (info.mode !== 'ctf' || info.phase !== 'live' || info.mode !== before.mode || info.map !== before.map) this.setExpress(0);
    if (info.mode !== 'almoco') {
      this.lunch = null;
      this.hud.clearLunchBanner();
    }
    if (info.mode !== 'defuse') {
      this.bomb = null;
      this.announcedBombRound = '';
      this.collision.setProp(null);
    } else if (before.phase !== 'live' && info.phase === 'live') {
      this.announcedBombRound = '';
    }
    if (!info.economy || info.phase === 'podium') this.buyUntil = null;
    if (!info.economy) {
      this.wallet = null;
      this.hideBuy();
    }
    if (Array.isArray(info.teams)) this.teamScores = info.teams;
    if (avatarsNeedRebuild({ mode: before.mode, realms: before.realms, festive: getMap(this.mapIndex).festive === true }, { mode: info.mode, realms: info.realms, festive: getMap(info.map).festive === true })) this.dropAllAvatars();
    if (sidesRepainted(before, info)) {
      this.view.setSleeveColor(this.nameOf(this.myId).color);
      this.viewColorFor = -1; // a followed player's sleeves are painted again on the next frame
    }
    if (info.map !== this.mapIndex) this.loadMap(info.map);
    this.showAntidotes();
    this.syncFlagView();
    if (info.phase === 'podium') {
      this.enterPodium(info);
    } else {
      if (this.podiumActive) this.exitPodium();
      if (this.menuOpen) this.ui.showMenu(true, this.teamPanel()); // its team row names the sides
      const min = Math.round((info.endsAt - this.serverNow()) / 60000);
      if (info.phase === 'live' && isTeamMode(info.mode)) {
        const t = this.teams()[this.myTeam];
        this.hud.announce(MODE_LABEL[info.mode], `${t ? `você é ${t.of}` : this.map.name} · ${info.limit ? `${info.limit} ${scoreUnit(info.mode)} ou ` : ''}${min} min`);
      } else if (info.mode === 'lms' && info.phase === 'live') {
        this.hud.announce(MODE_LABEL.lms, `seja o último a sobreviver · meta de ${info.limit} rodadas`);
      } else if (info.mode === 'carrapeta' && info.phase === 'live') {
        if (!this.announcedCarrapeta) this.hud.announce(MODE_LABEL.carrapeta, 'sobreviva com a Carrapeta para pontuar');
      } else if (info.phase === 'live') this.hud.announce('todos contra todos', `${this.map.name} · ${min} min · mais kills vence`);
      else if (before.phase !== 'warmup') this.hud.announce('homolog', 'esperando mais jogadores', true);
    }
  }

  private dropAllAvatars(): void {
    for (const id of [...this.remotes.keys()]) this.dropAvatar(id);
  }

  private enterPodium(info: MatchInfo): void {
    const results = info.results ?? [];
    const tdm = isTeamMode(info.mode);
    const winner = tdm || hasPlayerPoints(info.mode) ? (info.winner ?? -1) : -1;
    const featured = tdm && winner >= 0 ? results.filter((r) => r.team === winner) : results;
    const sides = teamPair(info.realms);
    const colorFor = (r: ResultRow) => (tdm && r.team >= 0 ? sides[r.team].color : (PLAYER_COLORS[r.color] ?? '#f0f0f0'));
    this.podiumActive = true;
    // The vest as last seen: a result row says nothing about armour.
    const wearsVest = (r: ResultRow) => r.id === this.myId
      ? this.alive && this.me.armor > 0
      : ((this.remotes.get(r.id)?.buf.at(-1)?.flags ?? 0) & RF_VEST) !== 0;
    this.podium.setResults(featured.slice(0, 3), colorFor, (r) => (info.mode === 'zumbi' ? uniformLook(r.team === ZOMBIE_TEAM ? 'zombie' : 'task-force', camoFor(r.id)) : playerLook(r.outfit ?? NO_OUTFIT, this.map.festive === true, isTeamMode(info.mode))), wearsVest);
    this.hud.setDeathCamera(false, false);
    this.hud.setVisible(false);
    this.sfx.fanfare();
    this.sfx.setWind(0);
    this.sfx.silenceWeather();
    this.hazardLoops.dispose();
    // The podium stops the per-frame updates, so a match that ends mid eruption must give the song its usual pace here.
    this.sfx.setEruptionTension(0);
    const next = info.next ? `${getMap(info.next.map).name} · ${MODE_LABEL[info.next.mode]}` : '';
    this.myVote = -1;
    this.voteCounts = info.vote?.counts ?? [];
    // free the mouse so people can click a map in the vote
    if (document.pointerLockElement) document.exitPointerLock();
    this.menuOpen = false;
    this.setRadioMenu(null);
    this.ui.showMenu(false);
    this.hideBuy();
    this.ui.showPodium({ mode: info.mode, featured, results, myId: this.myId, winner, teams: info.teams ?? [0, 0], sides, myTeam: this.myTeam, colorFor, vote: this.spectator ? null : info.vote ?? null }, next);
  }

  // ------------------------------------------------------------------ buy menu (ZupoCoin)

  /** The buy key opens the menu in a match with the economy. The pointer is freed, as the pause menu frees it. */
  private openBuy(): void {
    if (!this.match.economy || this.buyOpen || this.chatOpen || this.menuOpen || this.podiumActive || this.spectator) return;
    this.buyOpen = true;
    this.buyNotice = '';
    this.buyCategory = null;
    this.buyCursor = { row: 0, gold: false };
    this.setRadioMenu(null);
    document.exitPointerLock();
    this.refreshBuy();
  }

  private onBuyKey(code: string): boolean {
    if (isBackKey(code) && this.buyCategory !== null) {
      this.showBuyCategory(null);
      return true;
    }
    if (code === 'Escape' || this.input.matches('buy', code)) {
      this.closeBuy();
      return true;
    }
    if (code === BUY_ARMOR_CODE) {
      this.buyArmor();
      return true;
    }
    const page = buyMenuPage(offeredWeapons(this.shieldOn()), this.buyCategory);
    if (page.kind === 'categories') {
      const picked = numberedMenuItem(code, page.categories)
        ?? ((code === 'Enter' || code === 'NumpadEnter') ? page.categories[this.buyCursor.row] : undefined);
      if (picked) {
        this.showBuyCategory(picked);
        return true;
      }
      const row = buyCursorRow(code, this.buyCursor.row, page.categories.length);
      if (row === null) return false;
      this.buyCursor = { ...this.buyCursor, row };
      this.refreshBuy();
      return true;
    }
    const weapons = page.weapons.map(({ id }) => id);
    const digit = page.kind === 'flat'
      ? buyMenuKey(code, weapons)
      : groupedBuyKey(code, page.weapons, this.buyCursor);
    if (digit) {
      this.buy(digit.weapon, digit.gold);
      return true;
    }
    const nav = buyNavKey(code, this.buyCursor, weapons);
    if (!nav) return false;
    if (nav.kind === 'buy') this.buy(nav.choice.weapon, nav.choice.gold);
    else {
      this.buyCursor = page.kind === 'weapons' && page.category === 'pistol' ? { ...nav.cursor, gold: false } : nav.cursor;
      this.refreshBuy();
    }
    return true;
  }

  /**
   * The rebuy key buys the last offer bought in this match, or the equipped one, without opening the menu. A refusal
   * shows the server's reason text; the checks below are the server's own rules, so the line reads the same.
   */
  private rebuy(): void {
    if (!this.match.economy) return;
    const choice: BuyChoice = this.lastBought ?? { weapon: this.serverState.primary, gold: this.serverState.gold };
    const now = this.serverNow();
    const why = rebuyRefusal({
      alive: this.alive, nowMs: now, buyUntilMs: this.buyUntil, price: priceOf(choice.weapon, choice.gold, this.shieldOn()),
      balance: spendableZpc(this.wallet, now, this.balanceStepMs()) ?? 0,
    });
    if (why !== null) {
      this.hud.info(refusalText(why));
      return;
    }
    this.rebuyAsked = true;
    this.net.send({ t: 'buy', weapon: choice.weapon, ...(choice.gold ? { gold: true } : {}) });
  }

  /** SHIELD_ENABLED as the server announced it; an older server says nothing and keeps the shield on. */
  private shieldOn(): boolean {
    return this.match.shield !== false;
  }

  /** The weapons come from the buy menu in an economy match: the loadout selectors lock and say where to buy. */
  private syncLoadoutLock(): void {
    this.ui.setLoadoutLock(this.match.economy ? actionBindingLabel(this.settings.bindings, 'buy') : null);
  }

  /** Asks the server for a weapon; its `buy` event answers, and a bought weapon closes the menu. */
  buy(weapon: WeaponId, gold: boolean): void {
    if (!this.buyOpen || this.spectator) return;
    const price = priceOf(weapon, gold, this.shieldOn());
    if (price === null || (spendableZpc(this.wallet, this.serverNow(), this.balanceStepMs()) ?? 0) < price) return;
    this.net.send({ t: 'buy', weapon, ...(gold ? { gold } : {}) });
  }

  /** Asks the server for the vest. A refusal the client already knows (full armour, too little ZPC) shows its line without a message. */
  buyArmor(): void {
    if (!this.buyOpen || this.spectator) return;
    const why = armorRefusal(spendableZpc(this.wallet, this.serverNow(), this.balanceStepMs()) ?? 0, this.serverState.armor);
    if (why !== null) {
      this.buyNotice = refusalText(why);
      this.refreshBuy();
      return;
    }
    this.buyNotice = '';
    this.net.send({ t: 'buy', item: 'armor' });
  }

  /** Closes the menu and takes the mouse back. If the browser refuses the lock, the player clicks the screen. */
  closeBuy(): void {
    this.hideBuy();
    void this.requestPlay().then(() => {
      if (!this.input.locked && !this.menuOpen) this.hud.info('clique na tela para voltar ao jogo');
    });
  }

  /** Hides the menu and keeps the mouse as it is: the match ended or the economy is off. */
  private hideBuy(): void {
    if (!this.buyOpen) return;
    this.buyOpen = false;
    this.buyNotice = '';
    this.ui.showBuy(null);
  }

  showBuyCategory(category: WeaponCategory | null): void {
    if (!this.buyOpen) return;
    this.buyCategory = category;
    this.buyCursor = { row: 0, gold: category !== 'pistol' && this.buyCursor.gold };
    this.refreshBuy();
  }

  private refreshBuy(now = this.serverNow()): void {
    if (!this.buyOpen) return;
    const balance = spendableZpc(this.wallet, now, this.balanceStepMs());
    const page = buyMenuPage(offeredWeapons(this.shieldOn()), this.buyCategory);
    const equipped = !this.alive ? null : page.kind === 'weapons' && page.category === 'pistol'
      ? { weapon: this.serverState.secondary, gold: false }
      : { weapon: this.serverState.primary, gold: this.serverState.gold };
    const rows = page.kind === 'categories' ? [] : buyRows(balance ?? 0, equipped, page.weapons.map(({ id }) => id), page.kind === 'weapons');
    this.ui.showBuy({
      balance, quote: zpcQuoteAt(now), rows, page, notice: this.buyNotice, cursor: this.buyCursor,
      armor: armorOffer(balance ?? 0, this.alive ? this.serverState.armor : 0),
    });
  }

  /** The balance window from the match info; an older server sends none, so the default window applies. */
  private balanceStepMs(): number {
    return this.match.economy?.balanceStepMs ?? ZPC_BALANCE_STEP_DEFAULT_MS;
  }

  /** The ZPC chip refreshes four times a second from the server clock, not every frame. */
  private updateEconomyHud(now: number): void {
    if (!this.match.economy || this.wallet === null) {
      this.hud.setEconomy(null);
      return;
    }
    if (now < this.economyHudAt) return;
    this.economyHudAt = now + ZPC_HUD_REFRESH_MS;
    const hint = this.alive && !this.serverState.dropping && !this.buyOpen && this.match.phase === 'live'
      ? buyHint(now, this.buyUntil, actionBindingLabel(this.settings.bindings, 'buy'), actionBindingLabel(this.settings.bindings, 'rebuy'))
      : null;
    this.hud.setEconomy({
      balance: spendableZpc(this.wallet, now, this.balanceStepMs()) ?? 0, quote: zpcQuoteAt(now),
      series: zpcSeries(now, ZPC_CHART_POINTS, ZPC_CHART_STEP_MS), hint,
    });
    this.refreshBuy(now);
  }

  /** Map vote on the podium (number keys or click). */
  vote(option: number): void {
    if (this.spectator || !this.podiumActive || !this.match.vote || option < 0 || option >= this.match.vote.options.length) return;
    this.myVote = option;
    this.net.send({ t: 'vote', option });
    this.ui.updateVotes(this.voteCounts, this.myVote);
    this.sfx.click();
  }

  private exitPodium(): void {
    this.podiumActive = false;
    this.deathAt = 0;
    this.hud.setDeath(null);
    this.hud.setVisible(true);
    this.ui.showPodium(null, '');
    this.effects.clear();
    if (!this.input.locked) this.ui.showClickToPlay(!this.spectator);
  }

  // ------------------------------------------------------------------ input

  private onKey(code: string, down: boolean, e: KeyboardEvent): boolean {
    if (this.chatOpen) return true;
    if (down && !e.repeat && this.skipReplay(code, e.shiftKey)) {
      e.preventDefault();
      return true;
    }
    if (this.watching()) return this.onSpectatorKey(code, down, e);
    if (this.buyOpen) {
      // A button reached with Tab keeps Enter and Space for its own click, or "Voltar às categorias" would buy.
      const onMenuButton = e.target instanceof HTMLButtonElement && e.target.closest('.buy-overlay') !== null;
      if (down && !e.repeat && !buttonKeepsKey(onMenuButton, code) && this.onBuyKey(code)) e.preventDefault();
      return true;
    }
    // Inside a cab its two buttons come first: the key neither swaps the weapon nor uses anything.
    const order = down && this.input.locked && !this.menuOpen && !this.podiumActive ? this.liftOrderOf(code) : null;
    if (order === 'up' || order === 'down') {
      e.preventDefault();
      if (!e.repeat) this.pressLift(order);
      return true;
    }
    const digit = Number(/^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1] ?? 0);
    if (this.podiumActive && down && digit >= 1 && digit <= VOTE_OPTION_COUNT) {
      this.vote(digit - 1);
      return true;
    }
    const action = spectatorAction(code);
    if (!this.menuOpen && (action?.kind === 'next' || action?.kind === 'prev') && this.canDeathSpectate()) {
      if (down) {
        e.preventDefault();
        if (!e.repeat) this.stepTarget(action.kind === 'next' ? 1 : -1);
      }
      return true;
    }
    if (down) {
      const radio = radioMenuKey(this.radioMenu, code, this.canUseRadio());
      if (radio.consumed) {
        if (!e.repeat) this.applyRadioKey(radio);
        return true;
      }
    }
    return this.menuOpen || this.podiumActive;
  }

  private onBoundPress(code: string): void {
    if (!this.input.locked || this.menuOpen || this.podiumActive || this.spectator) return;
    if (!this.deadWatchingRound() && this.input.matches('spray', code)) this.net.send({ t: 'spray' });
    if (this.input.matches('buy', code)) this.openBuy();
    if (this.input.matches('rebuy', code)) this.rebuy();
    if (this.input.matches('screenshot', code)) this.screenshotPending = true;
    if (this.input.matches('chat', code)) this.openChat();
    if (this.input.matches('use', code)) this.pressBaseUse();
    const order = this.liftOrderOf(code);
    if (order) this.pressLift(order);
  }

  private canUseRadio(): boolean {
    return this.input.locked && !this.chatOpen && !this.podiumActive && !this.spectator && !this.menuOpen;
  }

  private applyRadioKey(r: RadioKeyResult): void {
    this.setRadioMenu(r.open);
    if (r.pick !== undefined) this.net.send({ t: 'radio', line: r.pick });
  }

  private setRadioMenu(open: OpenRadioMenu): void {
    this.radioMenu = open;
    this.hud.showRadioMenu(open === null ? null : (radioMenuById(open) ?? null));
  }

  private onSpectatorKey(code: string, down: boolean, e: KeyboardEvent): boolean {
    // With the menu open Tab keeps its job of moving focus through the menu.
    if (code === 'Tab' && !this.menuOpen) {
      e.preventDefault();
      this.scoreboardOpen = down;
      return true;
    }
    if (down) this.heldKeys.add(code);
    else this.heldKeys.delete(code);
    const action = spectatorAction(code);
    if (down && !e.repeat && !action && this.deadWatchingRound() && this.input.matches('chat', code) && !this.menuOpen) {
      this.openChat();
      return true;
    }
    if (!down || e.repeat) return true;
    if (!this.menuOpen && scrollsPage(code)) e.preventDefault();
    if (action) this.runSpectatorAction(action);
    return true;
  }

  /** The jump key skips this replay; with Shift it also keeps replays off until the match changes. The respawn timer is the server's. */
  private skipReplay(code: string, shift: boolean): boolean {
    if (this.replay.kind === 'off' || this.chatOpen || this.menuOpen || this.buyOpen || !this.input.matches('jump', code)) return false;
    this.clearReplay();
    if (shift) {
      this.replaysMuted = true;
      this.hud.info('sem replay até o fim desta partida', '#f0f0f0');
    }
    return true;
  }

  private onSpectatorClick(): void {
    if (this.menuOpen || this.chatOpen || this.podiumActive) return;
    this.sfx.resume();
    if (mouseLooks(this.cameraMode) && !this.input.locked) void this.input.lock();
    else if (this.cameraMode !== 'free') this.stepTarget(1);
  }

  private runSpectatorAction(action: SpectatorAction): void {
    if (this.chatOpen || !this.watching() || !canRunSpectatorAction(action, this.spectator ? 'spectator' : 'eliminated')) return;
    switch (action.kind) {
      case 'join':
        this.ui.joinGame();
        return;
      case 'menu':
        if (this.input.locked) {
          if (this.deadWatchingRound()) {
            this.menuOpen = true;
            this.ui.showMenu(true, this.teamPanel());
            document.exitPointerLock();
          }
          return;
        }
        this.menuOpen = !this.menuOpen;
        this.ui.showMenu(this.menuOpen, this.teamPanel());
        return;
    }
    if (this.menuOpen || this.replay.kind !== 'off') return;
    switch (action.kind) {
      case 'mode':
        this.setCameraMode(nextCameraMode(this.cameraMode));
        return;
      case 'next':
        this.stepTarget(1);
        return;
      case 'prev':
        this.stepTarget(-1);
        return;
      case 'team':
        if (!isTeamMode(this.match.mode)) return;
        if (this.spectator) this.net.send({ t: 'watch', team: action.team });
        else this.roundWatchTeam = action.team;
        return;
    }
  }

  private setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    if (mouseLooks(mode)) {
      this.input.yaw = this.spectatorPose.yaw;
      this.input.pitch = this.spectatorPose.pitch;
    } else if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  private openChat(): void {
    this.chatOpen = true;
    this.setRadioMenu(null);
    this.heldKeys.clear();
    this.scoreboardOpen = false;
    this.input.enabled = false;
    this.input.releaseAll();
    this.hud.openChat(true);
  }

  private onChatKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.code === 'Enter') {
      const text = this.hud.chatInput.value.trim();
      if (text) this.net.send({ t: 'chat', text: text.slice(0, 100) });
      this.closeChat();
    } else if (e.code === 'Escape') {
      this.closeChat();
    }
  };

  private closeChat(): void {
    this.chatOpen = false;
    this.input.enabled = true;
    this.hud.openChat(false);
    if (!this.input.locked) void this.requestPlay();
  }

  private resolveWeaponRequest(req: number): number {
    if (req !== 5 && req !== 6) return req;
    return cycleWeaponSlot(this.me, req === 5 ? 'next' : 'previous');
  }

  // ------------------------------------------------------------------ simulation

  private tick(): void {
    if (this.spectator) return;
    this.tickCount++;
    const renderTime = Math.max(0, this.serverNow() - INTERP_DELAY_MS);
    const canPlay = this.alive && this.match.phase !== 'podium';
    if (!canPlay) this.input.clearProne();
    const buttons = this.input.buttons();
    if (canPlay && buttons & BTN.USE && !(this.lastButtons & BTN.USE)) this.explainUse();
    const req = this.resolveWeaponRequest(this.input.takeWeaponRequest());
    const cmd: Cmd = { seq: ++this.seq, buttons, yaw: this.input.yaw, pitch: this.input.pitch, weapon: req, interp: Math.round(renderTime) };
    this.warnIdle(cmd);
    this.lastButtons = buttons;
    if (canPlay) {
      const s = this.me;
      const before = { ground: s.onGround, drop: s.dropping, reload: s.reload, weapon: s.weapon, nextFire: s.nextFire, vy: s.vy, zoom: s.zoom, slide: s.slide, sprinting: s.sprinting, jamRapAt: s.jamRapAt };
      this.prev.set(s.x, s.y, s.z);
      const shot = this.predict(s, cmd);
      this.pending.push(cmd);
      if (this.pending.length > 180) this.pending.shift();
      if (shot) this.onLocalShot(shot);
      this.localSounds(before, cmd, shot);
    }
    this.outbox.push(cmd);
    if (this.tickCount % 2 === 0) this.flush();
  }

  private warnIdle(cmd: Cmd): void {
    const now = performance.now();
    const active = isActiveCommand(cmd, { buttons: this.lastButtons, yaw: this.lastCmdYaw, pitch: this.lastCmdPitch });
    this.lastCmdYaw = cmd.yaw;
    this.lastCmdPitch = cmd.pitch;
    const phase = this.match.phase;
    const timeout = phase === 'warmup' ? this.idleKickWarmupMs : this.idleKickMs;
    const phaseChanged = phase !== this.idlePhase;
    this.idlePhase = phase;
    if (active || phaseChanged || timeout === null || this.ready.kind === 'pending' || phase === 'podium' ||
        waitsOutRound(this.match.mode, phase, this.alive)) {
      this.lastActiveAt = now;
      this.idleWarned = false;
      return;
    }
    const lead = Math.min(IDLE_WARNING_LEAD_MS, timeout / 2);
    if (this.idleWarned || now - this.lastActiveAt < timeout - lead) return;
    this.idleWarned = true;
    const left = Math.round(lead / 1000);
    this.hud.info(`Você está parado: mexa-se ou volta para a tela inicial em ${left}s`, '#ffd54f');
  }

  private flush(): void {
    while (this.outbox.length) {
      const chunk = this.outbox.splice(0, CMDS_PER_PACKET_MAX);
      this.net.send({ t: 'in', c: chunk.map(encodeCmd) });
    }
  }

  private localSounds(before: { ground: boolean; drop: boolean; reload: number; weapon: WeaponId; nextFire: number; vy: number; zoom: number; slide: number; sprinting: boolean; jamRapAt: number }, cmd: Cmd, shot: ShotInfo | null): void {
    const s = this.me;
    if (before.zoom !== s.zoom && s.zoom > 0) this.sfx.zoom();
    if (before.ground && !s.onGround && s.vy > 0) this.sfx.jump();
    const surface = waterSurfaceAt(this.map, s.x, s.y, s.z);
    const skydiveEnded = before.drop && !s.dropping;
    const landed = (!before.ground && s.onGround && !before.drop) || skydiveEnded;
    const heavy = skydiveEnded || before.vy < -480;
    const wade = this.localWader.update(surface !== null, s.onGround, landed);
    if (wade === 'splash') {
      this.sfx.splash(heavy);
      if (surface !== null) this.effects.water.ripple(s.x, surface, s.z, 1);
    } else if (wade === 'thud') this.sfx.land(heavy);
    if (skydiveEnded) this.hud.announce('pousou!', 'proteção de spawn por 1,5 s', true);
    if (before.weapon !== s.weapon) {
      this.setViewWeapon(s.weapon, s);
      this.sfx.deploy();
    }
    this.localReloadSounds(before.weapon);
    // A rap that leaves the gun jammed; the one that clears it is the bolt snap of the jam event.
    if (s.jamRapAt !== before.jamRapAt && s.jam[s.weapon] > 0) this.sfx.jamRap();
    if (!shot && !before.sprinting && cmd.buttons & BTN.ATTACK && s.nextFire !== before.nextFire && s.reload === 0) this.sfx.dryFire();
    const speed = Math.hypot(s.vx, s.vz);
    if (s.slide > 0 && before.slide === 0) this.sfx.slide();
    if (s.onGround && s.slide === 0 && speed > 150) {
      this.stepAcc += speed / TICK_RATE;
      if (this.stepAcc > 76) {
        this.stepAcc = 0;
        const stepLoud = s.sprinting ? 0.68 : 0.55;
        if (surface !== null) {
          this.sfx.wetStep(null, stepLoud);
          this.effects.water.ripple(s.x, surface, s.z, 0.5);
        } else this.sfx.footstep(null, stepLoud);
      }
    }
  }

  /** Starts, plays and stops the local reload from the predicted state, so sound and viewmodel follow the simulation. */
  private localReloadSounds(weaponBefore: WeaponId): void {
    const s = this.me;
    const def = weaponDef(s.weapon);
    if (s.reload === 0 || weaponBefore !== s.weapon) this.localReload.end();
    // Also restarts after a weapon switch that starts a new reload on the same tick, or a replay that skipped the start.
    if (s.reload > 0 && !this.localReload.active) this.localReload.begin(def, shellsToLoad(def, s.mag[def.id], s.reserve[def.id]), s.tick);
    for (const cue of this.localReload.due(s.tick)) {
      this.sfx.reload(s.weapon, cue);
      if (cue === 'out') this.dropLocalMagazine(pistolLoading(this.localReload.progress(s.tick)));
    }
  }

  private readonly debrisGround: GroundAt = (x, y, z) => Math.max(this.lowestFloor, this.collision.groundBelow(x, y, z, DEBRIS_PROBE_HALF_SIZE_UNITS));

  /** A viewmodel point as it appears on screen, re-created in the world `distance` units in front of the camera. */
  private viewmodelPointInWorld(point: THREE.Vector3, distance: number): THREE.Vector3 {
    return this.view.pointInWorld(point, this.camera, distance);
  }

  /** Gun effects are anchored to the viewmodel, so they are skipped while it is hidden (scoped in or parachuting). */
  private viewmodelVisible(): boolean {
    return !gunHidden(weaponDef(this.me.weapon), this.aimView, this.me.dropping);
  }

  /** Eases the aim blend toward what the player on screen is doing and mirrors it, with the scope level, into `aimView`. */
  private stepAim(dt: number): void {
    const followed = this.usingWatchCamera() && this.cameraMode === 'first' ? this.followedSample() : null;
    const aiming = this.usingWatchCamera() ? !!followed && (followed.flags & RF_AIM) !== 0 : this.alive && this.me.aiming;
    this.aimT = stepBlend(this.aimT, aiming, dt, ADS_BLEND_SECONDS);
    this.aimView.zoom = this.alive && !this.spectator ? this.me.zoom : 0;
    this.aimView.aiming = aiming;
    this.aimView.blend = this.aimT;
  }

  /** Which scope overlay the player's own screen shows. */
  private localOverlay(def: WeaponDef): ScopeOverlay {
    return this.alive && !this.spectator ? scopeOverlay(def, this.aimView) : 'none';
  }

  private dropLocalMagazine(pistol: PistolHand): void {
    if (!this.viewmodelVisible() || !this.view.magazineWorld(fxPoint, pistol)) return;
    this.effects.gun.dropMagazine(this.viewmodelPointInWorld(fxPoint, VIEWMODEL_MAGAZINE_FX_DISTANCE_UNITS), this.me.vx, this.me.vz);
  }

  private localGunFx(weapon: WeaponId): void {
    if (!this.viewmodelVisible()) return;
    const muzzle = this.viewmodelPointInWorld(this.view.muzzleWorld(fxPoint), VIEWMODEL_MUZZLE_FX_DISTANCE_UNITS);
    fxDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.effects.gun.fire(LOCAL_SHOOTER, weapon, muzzle, fxDir, this.me.vx, this.me.vz, this.view.ejectionSide(), this.view.secondPistolFired());
  }

  /** One predicted command, with the same warmup ammo rule as the server so the reserve never mispredicts. */
  private predict(s: PlayerState, cmd: Cmd): ShotInfo | null {
    this.collision.liftTick = liftClockTick(cmd.interp, INTERP_DELAY_MS, Math.round(this.serverNow() / TICK_MS));
    this.collision.snowCover = snowCoverAt(this.map, this.collision.liftTick * TICK_MS, this.match.weatherSeed ?? 0);
    let dustDevilLevel = 0;
    if (this.map.weather === 'desert') {
      roundClimateAt(scheduledClimateOf(this.map.weather, this.match.weatherSeed ?? 0), this.zombieRound?.phase === 'calm')(cmd.interp, this.predictionWeatherCycle);
      dustDevilLevel = weatherMix(this.predictionWeatherCycle, this.predictionWeatherLevels).dustDevil;
    }
    const shot = applyCmd(this.collision, s, cmd, this.myId, { weaponJam: this.match.weaponJam, dustDevil: { level: dustDevilLevel, clockMs: cmd.interp } });
    if (this.match.phase === 'warmup') refillReserve(s);
    return shot;
  }

  private gunOrigin(out: THREE.Vector3): THREE.Vector3 {
    const fwd = v3b.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.camera.quaternion);
    return out.copy(this.camera.position).addScaledVector(fwd, 30).addScaledVector(right, 7).addScaledVector(down, 6);
  }

  private onLocalShot(shot: ShotInfo): void {
    const def = weaponDef(shot.weapon);
    const renderT = this.serverNow() - INTERP_DELAY_MS;
    this.shotFx.play(def, shot.dirs.length, performance.now(), (start, end) => this.playLocalRound(shot, start, end, renderT));
  }

  private playLocalRound(shot: ShotInfo, start: number, endIndex: number, renderT: number): void {
    const def = weaponDef(shot.weapon);
    // The server omits the shooter from its broadcast. Keep the endpoints prediction already traces.
    const ends: number[] | undefined = this.history ? [] : undefined;
    const inHand = start === 0 || (this.alive && this.me.weapon === shot.weapon);
    if (inHand) this.view.fire(shot.heavy);
    this.sfx.shot(shot.weapon, null, shot.heavy);
    const melee = weaponSlot(def) === 3;
    if (!melee && !def.suppressed && inHand) this.muzzleLight.intensity = 3.5;
    // The tracer leaves the muzzle where it is drawn, so an aimed gun in the middle of the screen does not shoot from the hip.
    const origin = inHand && this.viewmodelVisible()
      ? this.viewmodelPointInWorld(this.view.muzzleWorld(shotMuzzle), VIEWMODEL_MUZZLE_FX_DISTANCE_UNITS)
      : this.gunOrigin(shotMuzzle);
    shotOrigin.set(shot.ox, shot.oy, shot.oz);
    const projectile = this.effects.gun.projectile(LOCAL_SHOOTER, shot.weapon);
    if (!melee && inHand) this.localGunFx(shot.weapon);
    const lavaBudget = { left: SPLASHES_PER_ROUND };
    for (let i = start; i < endIndex; i += 3) {
      const dx = shot.dirs[i];
      const dy = shot.dirs[i + 1];
      const dz = shot.dirs[i + 2];
      const wall = this.collision.trace(shot.ox, shot.oy, shot.oz, dx, dy, dz, def.range);
      let dist = wall ? wall.t : def.range;
      let hitPlayer = false;
      for (const r of this.remotes.values()) {
        // Rounds pass through teammates when friendly fire is off.
        if (!r.visible || (this.isTeammate(r.id) && !this.match.friendlyFire)) continue;
        const s = this.sample(r, renderT);
        if (!s || !(s.flags & RF_ALIVE) || s.flags & (RF_DROP | RF_PROTECT)) continue;
        const h = rayHitbox(shot.ox, shot.oy, shot.oz, dx, dy, dz, s.x, s.y, s.z, stanceFromFlags(s.flags), s.lean, s.yaw, dist);
        if (h) {
          dist = h.t;
          hitPlayer = true;
        }
      }
      const end = shotEnd.set(shot.ox + dx * dist, shot.oy + dy * dist, shot.oz + dz * dist);
      ends?.push(end.x, end.y, end.z);
      if ((i - start) / 3 < projectile.pelletsPerShot) {
        this.effects.projectile(origin, end, shotOrigin, projectile);
      }
      if (!melee) this.ringPane(shot.ox, shot.oy, shot.oz, dx, dy, dz, dist);
      const floorHit = !hitPlayer && !!wall && wall.ny > FLOOR_NORMAL_Y;
      const lavaAtEnd = !melee && this.lavaOfRound(shot.ox, shot.oy, shot.oz, dx, dy, dz, dist, floorHit, lavaBudget);
      if (!hitPlayer && wall && wall.t <= dist + 0.01 && (!melee || wall.t < def.range) && !lavaAtEnd) {
        const surface = surfaceOf(wall.mat);
        this.effects.impact(end, new THREE.Vector3(wall.nx, wall.ny, wall.nz), surface);
        this.sfx.impact(surface, end);
        this.leakDuct(end, wall);
      }
    }
    // The server runs this command half a round trip from now, and the snapshots show the shooter's aim at that time.
    if (ends) this.history?.shot(this.serverNow() + this.rtt / 2, {
      k: 'shot', id: this.myId, w: shot.weapon, o: [shot.ox, shot.oy, shot.oz], e: ends, h: shot.heavy ? 1 : 0,
    });
  }

  private onRemoteShot(e: Extract<GameEvent, { k: 'shot' }>): void {
    const def = weaponDef(e.w);
    this.shotFx.play(def, e.e.length, performance.now(), (start, end) => this.playRemoteRound(e, start, end));
  }

  private playRemoteRound(e: Extract<GameEvent, { k: 'shot' }>, start: number, endIndex: number): void {
    const def = weaponDef(e.w);
    const [ox, oy, oz] = e.o;
    this.sfx.shot(def.id, { x: ox, y: oy, z: oz }, e.h === 1);
    const r = this.remotes.get(e.id);
    if (r) r.firedAt = this.elapsed;
    const melee = weaponSlot(def) === 3;
    const pistol = !melee && r?.visible ? r.avatar.kick(def.id) : undefined;
    if (this.usingWatchCamera() && this.cameraMode === 'first' && e.id === this.followedId) {
      this.view.fire(e.h === 1, start > 0 ? def.id : undefined, pistol);
    }
    if (melee) {
      if (r?.visible) r.avatar.swingHammer(e.h === 1);
      return;
    }
    const origin = remoteShotOrigin(shotMuzzle.set(ox, oy, oz), e.w, r?.visible ? r.avatar : undefined);
    shotOrigin.set(ox, oy, oz);
    this.effects.muzzleFlash(origin, def.suppressed ? SUPPRESSED_FLASH_SCALE : 1);
    const projectile = this.effects.gun.projectile(e.id, def.id);
    if (r?.visible && start + 3 <= endIndex) {
      fxDir.set(e.e[start] - origin.x, e.e[start + 1] - origin.y, e.e[start + 2] - origin.z).normalize();
      this.effects.gun.fire(e.id, def.id, origin, fxDir, 0, 0, pistol === 1 ? -1 : 1, pistol === 1);
    }
    const shotFade = this.fogVisibilityAt(origin);
    const lavaBudget = { left: SPLASHES_PER_ROUND };
    for (let i = start; i < endIndex; i += 3) {
      const end = shotEnd.set(e.e[i], e.e[i + 1], e.e[i + 2]);
      if ((i - start) / 3 < projectile.pelletsPerShot) {
        this.effects.projectile(origin, end, shotOrigin, projectile, shotFade);
      }
      const dir = v3.copy(end).sub(v3b.set(ox, oy, oz));
      const len = dir.length();
      dir.divideScalar(len || 1);
      this.ringPane(ox, oy, oz, dir.x, dir.y, dir.z, len);
      const hit = this.collision.trace(ox, oy, oz, dir.x, dir.y, dir.z, len + 2);
      const onFloor = !!hit && Math.abs(hit.t - len) < 3 && hit.ny > FLOOR_NORMAL_Y;
      const lavaAtEnd = this.lavaOfRound(ox, oy, oz, dir.x, dir.y, dir.z, len, onFloor, lavaBudget);
      if (hit && Math.abs(hit.t - len) < 3 && !lavaAtEnd) {
        const surface = surfaceOf(hit.mat);
        this.effects.impact(end, new THREE.Vector3(hit.nx, hit.ny, hit.nz), surface);
        this.sfx.impact(surface, end);
        this.leakDuct(end, hit);
      }
    }
  }

  /**
   * Splashes where a round first enters lava (a pool, or the flood on the floor), and says whether the round ends in lava, so
   * the impact at its end is left out: no bullet hole and no dust. The pools and the sheet are not solid, so the trace never
   * stops at them. `budget` caps the splashes of one round, so a shotgun's pellets make a few, not one each.
   */
  private lavaOfRound(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, dist: number, onFloor: boolean, budget: { left: number }): boolean {
    const boxes = lavaBoxesOf(this.map);
    if (boxes.length === 0) return false;
    const end = { x: ox + dx * dist, y: oy + dy * dist, z: oz + dz * dist };
    const flood = floodAt(this.eruption, this.sceneTime());
    const floodEnd = onFloor && floodReaches(this.map, flood.state, flood.tick, end);
    const hit = firstLavaHit(boxes, { x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, dist, floodEnd);
    if (hit && budget.left > 0) {
      budget.left -= 1;
      this.splashLava(hit.at);
    }
    return impactInLava(boxes, end, floodEnd);
  }

  /** A round went into lava at `at`: the splash, or on the performance tier the cheap sparks, and the plop. */
  private splashLava(at: Vec3): void {
    if (this.lavaSplashes) this.lavaSplashes.splash(at);
    else this.effects.moltenSparks(new THREE.Vector3(at.x, at.y, at.z));
    this.sfx.lavaPlop(at);
  }

  private leakDuct(at: THREE.Vector3, face: { nx: number; ny: number; nz: number }): void {
    if (!onDuct(this.map, at.x, at.y, at.z)) return;
    this.effects.gun.leak(at, new THREE.Vector3(face.nx, face.ny, face.nz));
    this.sfx.ductHiss(at);
  }

  /** Bullets fly through glass and water, so the first pane on the way gets its own impact before the one where the round stops. */
  private ringPane(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, dist: number): void {
    const pane = this.collision.tracePane(ox, oy, oz, dx, dy, dz, dist);
    if (!pane) return;
    const at = paneAt.set(ox + dx * pane.t, oy + dy * pane.t, oz + dz * pane.t);
    const surface = surfaceOf(pane.mat);
    this.effects.impact(at, new THREE.Vector3(pane.nx, pane.ny, pane.nz), surface);
    this.sfx.impact(surface, at);
  }

  private sample(r: Remote, t: number): Snap | null {
    if (this.replay.kind === 'playing') return sampleReplay(this.replay.clip, r.id, t);
    const b = r.buf;
    while (b.length >= 2 && b[1].t <= t) b.shift();
    return b.length ? interpolate(b[0], b[1], t) : null;
  }

  private drawTime(): number {
    return this.replay.kind === 'playing' ? this.replay.time : this.serverNow() - INTERP_DELAY_MS;
  }

  /** The server time of the map itself (lift, flood): live, unless a replay is on screen. */
  private sceneTime(): number {
    return this.replay.kind === 'playing' ? this.replay.time : this.serverNow();
  }

  private clearReplay(): void {
    this.history = undefined;
    this.advanceReplay('skip');
  }

  private advanceReplay(now: number | 'skip'): void {
    const before = this.replay;
    const next = replayAt(before, now);
    this.replay = next;
    if (before.kind === next.kind) return;
    if (next.kind === 'playing') {
      this.resetSceneMotion();
      this.createRemote(this.myId);
    } else if (before.kind === 'playing') {
      this.resetSceneMotion();
      this.dropAvatar(this.myId);
      this.resetFollowCamera();
      // The death camera looks for the killer's body before the frame's own update draws it again.
      this.updateRemotes(0);
    }
  }

  /** Neither pending bursts nor movement measured across a time jump belong in the new view. */
  private resetSceneMotion(): void {
    this.shotFx.clear();
    this.effects.clearCombat();
    this.lavaSplashes?.clear();
    this.muzzleLight.intensity = 0;
    this.view.forgetWeapon();
    this.localBurn = 0;
    this.aimT = 0;
    for (const r of this.remotes.values()) {
      r.avatar.root.visible = r.visible = false;
      r.speed = r.step = r.burn = 0;
      r.firedAt = -Infinity;
      r.running = false;
      r.wader.reset();
      r.reload.end();
    }
  }

  private playReplayEvents(): void {
    if (this.replay.kind !== 'playing') return;
    const { clip, since, time } = this.replay;
    for (const shot of clip.shots) {
      if (shot.t > time) break;
      if (shot.t > since) this.onRemoteShot(shot.event);
    }
    if (since < clip.death && time >= clip.death) {
      const victim = this.remotes.get(clip.kill.to);
      if (victim?.visible) this.fall(victim, clip.kill);
    }
  }

  // ------------------------------------------------------------------ frame

  private frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const frameSeconds = (now - this.lastFrame) / 1000;
    let dt = frameSeconds;
    this.lastFrame = now;
    if (dt > 0.25) dt = 0.25;
    this.elapsed += dt;
    this.advanceReplay(now);
    this.shotFx.update(now);
    const breath = this.panting.step(dt, this.me.winded, this.alive && !this.spectator);
    if (breath) this.sfx.breath(breath.breath, breath.loud, breath.seconds);
    this.fpsAcc += dt;
    this.fpsN++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsN / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsN = 0;
    }

    if (now - this.lastPing > 2000) {
      this.lastPing = now;
      this.net.send({ t: 'ping', c: now });
    }

    this.accum += dt * 1000;
    let n = 0;
    while (this.accum >= TICK_MS && n < 15) {
      this.tick();
      this.accum -= TICK_MS;
      n++;
    }
    if (n === 15) this.accum = 0;

    if (this.ready.kind === 'pending' && this.ready.kickAt !== null) this.ui.updateReadyCountdown(Math.max(0, Math.ceil((this.ready.kickAt - this.serverNow()) / 1000)));

    this.updateWeatherBed(this.serverNow());
    if (this.podiumActive) {
      this.burnEdge?.set(0, 0);
      this.sickOverlay?.set(null);
      this.hazardEdgeOverlay?.set(NO_EDGES);
      this.podium.update(dt);
      this.podium.render(this.renderer);
      const left = Math.max(0, Math.ceil((this.match.endsAt - this.serverNow()) / 1000));
      this.ui.updatePodiumCountdown(left);
      return;
    }

    if (performanceHint.sample(frameSeconds, this.settings.quality)) {
      this.hud.info(FPS_HINT_TEXT);
      this.tellAboutIntegratedGpu();
    }
    const cheaper = this.settings.lightRt === 'auto' ? this.rtGovernor.sample(frameSeconds, this.lightRtLevel) : null;
    if (cheaper) {
      this.rtCeiling = cheaper;
      this.applyLightRt(this.wantedRtLevel());
      this.hud.info(`quadros lentos: sombra de contato baixou para ${rtLabel(cheaper)}`);
      this.tellAboutIntegratedGpu();
    }

    const [ldx, ldy] = this.input.takeLook();
    this.updateCamera(dt);
    this.shakeCamera();
    this.updateRemotes(dt);
    this.updateCoughs();
    this.updateZombieTalk();
    this.playReplayEvents();
    this.updateCarrapetaView();
    this.updateBurn(dt);
    for (const a of this.airdrops.values()) a.update(dt, this.elapsed, this.camera.position);
    this.suppliesView?.update(this.supplyFull, this.serverNow(), this.elapsed);
    this.antidoteView?.update(this.antidoteReady);
    this.lootView?.update(this.elapsed);
    const flagNow = this.serverNow();
    this.flagRenderer?.update(this.flags, flagNow, this.carrierBack, this.expressUntil > flagNow);
    this.colleaguesView?.update(this.lunch?.colleagues ?? [], dt);
    this.lunchTargetView?.update(this.lunchTarget(), this.elapsed);
    this.updateEscape(dt);
    this.updateDesk(dt);
    this.updateHazards(dt);
    this.updateRewards(dt);
    const places = this.bomb ? bombPlaces(this.map, this.bombBases, this.bomb.attackers) : undefined;
    this.bombRenderer?.update(this.bomb, this.serverNow(), this.elapsed, this.camera.position, this.carrierPose,
      places);
    if (this.replay.kind !== 'playing') {
      this.beepBomb(this.serverNow());
      this.typeOnBomb();
    }
    this.effects.update(dt, this.debrisGround);
    this.lavaSplashes?.update(dt);
    this.updateEruption(dt);
    this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 60);
    this.muzzleLight.position.copy(this.camera.position).add(v3.set(0, 0, -40).applyQuaternion(this.camera.quaternion));
    if (this.world) {
      const facing = this.camera.getWorldDirection(v3b);
      if (this.base) {
        // The doors and the called cabs are drawn where the prediction has them, so what a player sees is what they walk into.
        this.world.setBlackout(this.base.blackoutMs, dt, frameSeconds);
        this.world.setBarriers(this.collision.barriers, this.liftTick(), this.base.blackoutMs === 0);
        this.world.setLiftTrips(this.collision.liftTrips);
      }
      this.world.setAlert(this.zombieRound !== null && this.zombieRound.phase !== 'calm');
      this.world.update(dt, this.liftTick(), this.camera.position, { x: facing.x, z: facing.z, seconds: frameSeconds });
      if (this.world.watching()) this.world.watch(this.watchedPeople(), this.sightLine);
      this.updateDayLight(this.world);
      followShadow(this.world.sun, this.camera.position.x, this.camera.position.z, this.world.sunDir);
      this.world.sky.position.copy(this.camera.position);
    }

    const def = weaponDef(this.me.weapon);
    this.stepAim(dt);
    const overlay = this.localOverlay(def);
    const showView = this.usingWatchCamera() ? this.cameraMode === 'first' && this.updateFollowedView(dt) : this.alive && !this.escape.riding && !gunHidden(def, this.aimView, this.me.dropping);
    if (!this.usingWatchCamera()) {
      // The server also hands out weapons outside the player's own commands (the Azeitadora on a Carrapeta pickup, and taking it away), which prediction never sees.
      this.setViewWeapon(this.me.weapon);
      this.view.update({
        dt,
        speed: Math.hypot(this.me.vx, this.me.vz),
        stance: this.me.stance,
        sprinting: this.me.sprinting,
        sliding: this.me.slide > 0,
        firing: (this.lastButtons & (BTN.ATTACK | BTN.ATTACK2)) !== 0,
        onGround: this.me.onGround,
        lookDX: ldx,
        lookDY: ldy,
        reloadElapsed: this.me.reload > 0 ? this.localReload.elapsed(this.me.tick) : -1,
        jammed: this.me.jam[this.me.weapon] > 0,
        jamRap: sinceRap(this.me.tick, this.me.jamRapAt),
        reloadShells: this.localReload.shells,
        deployFrac: this.me.deploy > 0 ? 1 - this.me.deploy / def.deployTicks : -1,
        rounds: { mag: this.me.mag[this.me.weapon], capacity: magCapacity(def, this.me.halvedAmmo), reserve: this.me.reserve[this.me.weapon] },
        aim: this.aimT,
        shieldUp: shieldRaised(this.me),
        lean: this.me.lean,
        hidden: !showView,
      });
    }

    this.updateHandProps(dt);
    if (showView) this.view.renderScopeLens(this.renderer, this.scene, this.camera);
    this.drawScene();
    if (showView) this.view.render(this.renderer);
    this.syncBurnEdge(showView);

    this.updateHud(overlay);
    const f = v3.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.sfx.setListener(this.camera.position.x, this.camera.position.y, this.camera.position.z, f.x, f.y, f.z);
    this.nearbyLoops?.update(dt, this.camera.position);
    this.updateTrainHorn();
  };

  /** The free hand is the viewer's own: it is empty while they are dead or watch somebody else. */
  private updateHandProps(dt: number): void {
    if (!this.handProps) return;
    if (!this.alive || this.usingWatchCamera()) {
      this.handProps.clear();
      return;
    }
    this.handProps.update(dt);
    const carriesCan = this.escape.latest?.cans.some((can) => can.by === this.myId) ?? false;
    this.handProps.holdCan(carriesCan, this.view.camera.aspect, this.settings.leftHanded ? -1 : 1);
  }

  /** Holds the followed player's weapon in the viewmodel; false when there is nothing to draw. */
  private updateFollowedView(dt: number): boolean {
    const remote = this.remotes.get(this.followedId);
    const sample = this.followedSample();
    if (!remote || !sample) return false;
    if (this.viewColorFor !== remote.id) {
      this.viewColorFor = remote.id;
      this.view.setSleeveColor(this.nameOf(remote.id).color);
    }
    const { weapon, ...pose } = this.followedView.pose(
      remote.id,
      {
        weapon: sample.w as WeaponId,
        flags: sample.flags,
        speed: remote.speed,
        onGround: (sample.flags & RF_GROUND) !== 0,
        sprinting: remote.running,
        reloadElapsed: (sample.flags & RF_RELOAD) !== 0 ? remote.reload.elapsed(performance.now() / TICK_MS) : -1,
        reloadShells: remote.reload.shells,
        aimBlend: this.aimT,
      },
      performance.now(),
      dt,
    );
    this.view.setWeapon(weapon, this.skinOf(this.followedId, sample.flags), -1, (sample.flags & RF_SHIELD) !== 0);
    this.view.update({ ...pose, shieldUp: (sample.flags & RF_SHIELD_UP) !== 0 });
    return !pose.hidden;
  }

  private followedSample(): Snap | null {
    const remote = this.remotes.get(this.followedId);
    return (remote && this.sample(remote, this.drawTime())) || null;
  }

  private deadWatchingRound(): boolean {
    return !this.spectator && canWatchEliminationRound(this.match, this.elimination, this.alive, this.myTeam);
  }

  private watching(): boolean {
    return this.spectator !== null || this.deadWatchingRound();
  }

  private usingWatchCamera(): boolean {
    return this.replay.kind === 'playing' || (this.replay.kind === 'off' && this.watching());
  }

  private enterRoundWatch(): void {
    this.input.releaseAll();
    this.setRadioMenu(null);
    if (this.input.locked) document.exitPointerLock();
    if (this.ready.kind === 'confirmed') this.ui.showClickToPlay(false);
  }

  private resetRoundWatch(): void {
    this.resetFollowCamera();
    this.roundWatchTeam = null;
    this.activeWatchTeam = -1;
    this.scoreboardOpen = false;
    this.heldKeys.clear();
  }

  private resetFollowCamera(): void {
    this.followedId = -1;
    this.cameraMode = 'first';
    this.eyeTargetId = -1;
    this.spectatorPose = overviewPose(this.map.bounds);
    if (this.viewColorFor !== -1) {
      this.viewColorFor = -1;
      this.view.setSleeveColor(this.nameOf(this.myId).color);
      this.aimT = 0;
    }
  }

  private watchTargets(): Remote[] {
    const state = this.spectator;
    if (state?.kind === 'choosing') return [];
    const renderT = this.drawTime();
    const living = [...this.remotes.values()].filter(r => {
      const flags = this.sample(r, renderT)?.flags ?? 0;
      const latest = state ? flags : r.buf.at(-1)?.flags ?? 0;
      return (flags & latest & RF_ALIVE) !== 0;
    }).sort((a, b) => a.id - b.id);
    const team = state?.team ?? (isTeamMode(this.match.mode)
      ? this.roundWatchTeam ?? defaultWatchTeam(this.myTeam, living.map(r => this.names.get(r.id)?.team))
      : -1);
    this.activeWatchTeam = team;
    return team < 0 ? living : living.filter(r => this.names.get(r.id)?.team === team);
  }

  private canDeathSpectate(): boolean {
    if (this.replay.kind !== 'off' || this.spectator || this.alive || this.match.phase === 'podium') return false;
    return this.match.mode === 'defuse' && this.deathAt > 0 && performance.now() - this.deathAt >= DEFUSE_DEATH_CAM_MS;
  }

  private deathTargets(): number[] {
    const renderT = this.drawTime();
    return deathSpectateTargets([...this.remotes.values()].map(r => ({
      id: r.id,
      team: this.names.get(r.id)?.team,
      // Use the latest alive flag as well as the interpolated one so a death cannot linger in the chase view.
      flags: (r.buf.at(-1)?.flags ?? 0) & (this.sample(r, renderT)?.flags ?? 0),
    })), this.myTeam);
  }

  private stepTarget(dir: 1 | -1): void {
    const ids = this.watching() ? this.watchTargets().map(r => r.id) : this.deathTargets();
    this.followedId = stepTarget(ids, this.followedId, dir);
  }

  private deathLookTarget(): DeathLookCandidate | null {
    const inView: DeathLookCandidate[] = [];
    for (const r of this.remotes.values()) {
      if (r.visible) inView.push({ id: r.id, x: r.avatar.root.position.x, y: r.avatar.root.position.y, z: r.avatar.root.position.z });
    }
    return deathLookTarget(this.killerId, this.deathLookId, inView, this.deathPos);
  }

  private updateDeathSpectateCamera(): boolean {
    const ids = this.deathTargets();
    if (!ids.includes(this.followedId)) this.followedId = ids[0] ?? -1;
    const followed = this.followedPlayer(this.followedSample());
    if (!followed) return false;
    const { x, y, z, yaw, pitch } = chasePose(followed, this.collision);
    this.camera.position.set(x, y, z);
    this.camera.rotation.set(pitch, yaw, 0, 'YXZ');
    return true;
  }

  private followedPlayer(sample: Snap | null): FollowedPlayer | null {
    return sample && {
      ...sample,
      stance: stanceFromFlags(sample.flags),
      onGround: (sample.flags & RF_GROUND) !== 0,
      sliding: (sample.flags & RF_SLIDE) !== 0,
    };
  }

  /** Places the spectator camera for the current mode and remembers where it stands. */
  private updateSpectatorCamera(dt: number): boolean {
    if (this.replay.kind === 'playing') {
      const { clip, time } = this.replay;
      const killer = clip.killer;
      if (killer !== null && this.remotes.has(killer) && sampleReplay(clip, killer, time)) {
        this.followedId = killer;
        this.cameraMode = 'first';
      } else {
        this.followedId = clip.kill.to;
        this.cameraMode = 'chase';
      }
    } else {
      const targets = this.watchTargets();
      if (!targets.some(r => r.id === this.followedId)) this.followedId = targets[0]?.id ?? -1;
    }
    let roll = 0;
    let sprinting = false;
    if (this.cameraMode === 'free') {
      this.eyeTargetId = -1;
      const keys = this.menuOpen || this.chatOpen ? NO_FREE_KEYS : freeKeysFrom(this.heldKeys);
      const limits = { bounds: this.map.bounds, maxY: this.map.dropHeight };
      this.spectatorPose = stepFreeCam({ ...this.spectatorPose, yaw: this.input.yaw, pitch: this.input.pitch }, keys, dt, limits);
    } else if (this.cameraMode === 'overview') {
      this.eyeTargetId = -1;
      this.spectatorPose = overviewPose(this.map.bounds);
    } else {
      const sample = this.followedSample();
      if (!sample && this.deadWatchingRound()) this.spectatorPose = overviewPose(this.map.bounds);
      const followed = this.followedPlayer(sample);
      const view = this.cameraMode === 'orbit' ? { yaw: this.input.yaw, pitch: this.input.pitch } : followed;
      if (sample && followed && this.cameraMode === 'first') {
        const eye = movementEye(followed.stance, followed.onGround, Number(followed.sliding));
        if (this.eyeTargetId !== this.followedId) this.spectatorEye = eye;
        this.eyeTargetId = this.followedId;
        this.spectatorEye += (eye - this.spectatorEye) * Math.min(1, dt * 18);
        this.spectatorPose = eyePose(followed, this.spectatorEye);
        roll = -followed.lean * LEAN_ROLL_RAD;
        sprinting = (sample.flags & RF_SPRINT) !== 0;
      } else {
        this.eyeTargetId = -1;
        if (followed) this.spectatorPose = chasePose(followed, this.collision, view ?? undefined);
      }
    }
    const { x, y, z, yaw, pitch } = this.spectatorPose;
    this.camera.position.set(x, y, z);
    this.camera.rotation.set(pitch, yaw, roll, 'YXZ');
    return sprinting;
  }

  /** Seconds since a player got up as a zombie, undefined for one who did not in this round. */
  private risingFor(id: number): number | undefined {
    const at = this.risenAt.get(id);
    return at === undefined ? undefined : (this.serverNow() - at) / 1000;
  }

  /** The viewer's own stage of the infection, null when they are healthy, dead, watching or outside a round. */
  private mySickness(): Sickness | null {
    const s = this.me;
    if (!this.zombieRound || this.spectator || !this.alive) return null;
    if (this.myTeam === ZOMBIE_TEAM) return { kind: 'zombie', seconds: this.risingFor(this.myId) ?? Infinity };
    const now = this.serverNow();
    if (s.fallen) return { kind: 'fallen', seconds: (now - this.myFallAt) / 1000 };
    if (s.coughing) return { kind: 'cough', seconds: this.myCoughAt > 0 ? (now - this.myCoughAt) / 1000 : 0 };
    const percent = this.infection?.[0] ?? 0;
    return percent > 0 ? { kind: 'meter', percent } : null;
  }

  /** Draws the eyelids and the veil, and answers what the camera does. The layers are built with the first infection. */
  private updateSickView(): SickView | null {
    this.myFallAt = this.me.fallen ? this.myFallAt || this.serverNow() : 0;
    const sickness = this.mySickness();
    const view = sickness && sickView(sickness);
    if (view) this.sickOverlay ??= new SickOverlay(this.renderer.domElement);
    this.sickOverlay?.set(view);
    return view;
  }

  private updateCamera(dt: number): void {
    const sick = this.updateSickView();
    const s = this.me;
    const def = weaponDef(s.weapon);
    this.correction.multiplyScalar(Math.exp(-dt * 14));
    this.punch = Math.max(0, this.punch - dt * 8);

    // field of view: CS-style horizontal FOV defined at 4:3, Hor+ for wider screens
    const baseV = csToVertical(this.settings.fov);
    let vfov = baseV;
    const zoomed = this.alive && s.zoom > 0 && def.zoomFov.length > 0;
    const aimFov = this.alive && !zoomed ? aimFovFor(def, s.aiming, this.settings.fov) : 0;
    if (zoomed) vfov = csToVertical(def.zoomFov[s.zoom - 1]);
    else if (aimFov > 0) vfov = csToVertical(aimFov);
    if (this.alive && s.dropping) vfov = baseV + 8;
    if (!zoomed && aimFov === 0 && this.alive && s.sprinting) vfov += SPRINT_FOV_KICK_DEG;
    if (this.usingWatchCamera()) {
      const sprinting = this.updateSpectatorCamera(dt);
      const watched = this.cameraMode === 'first' ? this.followedSample() : null;
      const watchedBase = watched ? csToVertical(watchedFov(weaponDef(watched.w as WeaponId), (watched.flags & RF_ZOOM) !== 0, this.settings.fov)) : baseV;
      vfov = watchedBase + (sprinting ? SPRINT_FOV_KICK_DEG : 0);
    }
    if (this.camera.fov !== vfov) {
      this.camera.fov = easeFov(this.camera.fov, vfov, dt);
      this.camera.updateProjectionMatrix();
    }
    if (zoomed) this.input.zoomSensScale = (def.zoomFov[s.zoom - 1] / this.settings.fov) * ZOOM_SENSITIVITY_RATIO;
    else this.input.zoomSensScale = aimFov > 0 ? aimSensitivityScale(aimFov, this.settings.fov, ZOOM_SENSITIVITY_RATIO) : 1;

    if (this.usingWatchCamera()) return;
    if (this.alive) {
      const alpha = clamp(this.accum / TICK_MS, 0, 1);
      const x = this.prev.x + (s.x - this.prev.x) * alpha + this.correction.x;
      const y = this.prev.y + (s.y - this.prev.y) * alpha + this.correction.y;
      const z = this.prev.z + (s.z - this.prev.z) * alpha + this.correction.z;
      // The server holds a fallen player prone: their eye goes down with the fall instead.
      const eyeTarget = movementEye(s.fallen ? STANCE.STAND : s.stance, s.onGround, Number(s.slide > 0));
      const down = sick?.down ?? 0;
      this.eye += (eyeTarget - this.eye) * Math.min(1, dt * 18);
      const lean = s.lean * LEAN_OFFSET_UNITS;
      this.camera.position.set(x + Math.cos(s.yaw) * lean, y + this.eye * (1 - down * DOWN_EYE_SHARE), z - Math.sin(s.yaw) * lean);
      const [rp, ry] = recoilOffset(def, s.recoil);
      const nod = this.reducedMotion ? 0 : sick?.nod ?? 0;
      const roll = this.reducedMotion ? 0 : down * DOWN_ROLL_RAD;
      this.camera.rotation.set(this.input.pitch + rp + this.punch * 0.012 - nod, this.input.yaw + ry, roll - s.lean * LEAN_ROLL_RAD, 'YXZ');
      const flight = this.escape.riding ? this.escape.sample(this.serverNow()) : null;
      const ride = flight && this.map.rescue ? escapeRideCameraPose(flight, this.map.rescue.helicopterPad, this.serverNow() / TICK_MS) : null;
      if (ride) {
        this.camera.position.set(ride.x, ride.y, ride.z);
        this.camera.rotation.set(ride.pitch, ride.yaw, 0, 'YXZ');
      }
    } else {
      const deathSpectate = this.canDeathSpectate();
      if (deathSpectate && this.updateDeathSpectateCamera()) return;
      // Rise above the body. In defusion the killer camera only runs at the start.
      const t = (performance.now() - this.deathAt) / 1000;
      const rise = Math.min(1, t / 1.2);
      this.camera.position.set(this.deathPos.x, this.deathPos.y + 40 + rise * 90, this.deathPos.z);
      // The killer, else the nearest living player; only with nobody in view does it look down at the body.
      const target = deathSpectate ? null : this.deathLookTarget();
      if (target) {
        this.deathLookId = target.id;
        this.camera.lookAt(target.x, target.y + 50, target.z);
      } else {
        const pitch = deathSpectate || this.match.mode === 'defuse' ? 0 : -0.9 * rise - 0.2;
        this.camera.rotation.set(pitch, this.input.yaw, 0, 'YXZ');
      }
    }
  }

  /** The server tick the lift cab is drawn at. */
  private liftTick(): number {
    // Prediction stands the local player on the live cab, so only a replay moves the cab to its own time.
    return Math.round(this.sceneTime() / TICK_MS);
  }

  /** Reused every frame: the feet of everyone a security camera could see. */
  private readonly watched: { x: number; y: number; z: number; aim: number }[] = [];
  private readonly watchedSlots: { x: number; y: number; z: number; aim: number }[] = [];

  /** The living players the security cameras watch: every visible remote, and the local player while they play. */
  private watchedPeople(): readonly { x: number; y: number; z: number; aim: number }[] {
    this.watched.length = 0;
    for (const r of this.remotes.values()) if (r.visible) this.watchPut(r.avatar.root.position.x, r.avatar.root.position.y, r.avatar.root.position.z, r.watchAim);
    if (this.alive && !this.watching()) this.watchPut(this.me.x, this.me.y, this.me.z, STANCES[this.me.stance].aimBody);
    return this.watched;
  }

  /** Adds one person to `watched`, reusing a pooled slot so the list never allocates after the first frames. */
  private watchPut(x: number, y: number, z: number, aim: number): void {
    const n = this.watched.length;
    const slot = this.watchedSlots[n] ?? (this.watchedSlots[n] = { x: 0, y: 0, z: 0, aim: 0 });
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.aim = aim;
    this.watched.push(slot);
  }

  /** Whether the map's collision leaves a straight line between two points, for the cameras' red light. */
  private readonly sightLine = (fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number): boolean => {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    const distance = Math.hypot(dx, dy, dz);
    return distance < 1 || !this.collision.trace(fromX, fromY, fromZ, dx / distance, dy / distance, dz / distance, distance);
  };

  /** The hazard row that holds a player now: frozen, stunned or slowed. */
  private hazardBodyOf(id: number): BodyHazard | undefined {
    return this.hazardState?.bodies.find((b) => b.id === id);
  }

  private updateRemotes(dt: number): void {
    const renderT = this.drawTime();
    const camFwd = v3b.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    for (const r of this.remotes.values()) {
      const s = this.sample(r, renderT);
      // At the death instant the last pose still belongs to the fall. Only the corpse stays afterwards.
      const fallen = r.id === this.myId && this.replay.kind === 'playing' && this.replay.since >= this.replay.clip.death;
      const visible = !fallen && !!s && (s.flags & RF_ALIVE) !== 0;
      if (!visible || !s) {
        r.avatar.root.visible = false;
        r.visible = false;
        r.hazardLook.update(undefined, 0, 0);
        r.wader.reset();
        r.reload.end();
        r.running = false;
        r.burn = 0;
        // A body out of sight stops coughing, or the choir keeps it going from the snapshot it last drew.
        r.coughAt = 0;
        continue;
      }
      const pos = r.avatar.root.position;
      const wasVisible = r.visible;
      pos.set(s.x, s.y, s.z);
      r.avatar.root.rotation.y = s.yaw;
      r.avatar.root.visible = !(this.usingWatchCamera() && this.cameraMode === 'first' && r.id === this.followedId);
      r.visible = true;
      const moved = wasVisible ? Math.hypot(s.x - r.last.x, s.z - r.last.z) : 0;
      const inst = dt > 0 ? moved / dt : 0;
      r.speed += (Math.min(inst, 600) - r.speed) * Math.min(1, dt * 10);
      const fromX = wasVisible ? r.last.x : s.x;
      const fromZ = wasVisible ? r.last.z : s.z;
      r.last.set(s.x, s.y, s.z);
      const ground = (s.flags & RF_GROUND) !== 0;
      const dropping = (s.flags & RF_DROP) !== 0;
      const sprinting = (s.flags & RF_SPRINT) !== 0;
      const sliding = (s.flags & RF_SLIDE) !== 0;
      if (wasVisible && sliding && !r.sliding) this.sfx.slide(pos);
      r.sliding = sliding;
      const surface = waterSurfaceAt(this.map, s.x, s.y, s.z);
      const landed = wasVisible && ground && !r.ground;
      const wade = r.wader.update(surface !== null, ground, landed);
      if (wasVisible && ground && !sliding && r.speed > 150) {
        r.step += moved;
        if (r.step > 76) {
          r.step = 0;
          const stepLoud = sprinting ? 1.22 : 1;
          if (surface !== null) {
            this.sfx.wetStep(pos, stepLoud);
            this.effects.water.ripple(s.x, surface, s.z, 0.5);
          } else this.sfx.footstep(pos, stepLoud);
        }
      }
      if (wasVisible && wade === 'splash' && surface !== null) {
        this.sfx.splash(r.dropping, pos);
        this.effects.water.ripple(s.x, surface, s.z, 1);
      } else if (wasVisible && wade === 'thud') this.sfx.land(r.dropping, pos);
      r.ground = ground;
      r.dropping = dropping;
      const coughing = (s.flags & RF_COUGH) !== 0;
      r.coughAt = coughing ? r.coughAt || this.serverNow() : 0;
      r.avatar.setWeapon(s.w as WeaponId, this.skinOf(r.id, s.flags), (s.flags & RF_SHIELD) !== 0);
      r.avatar.setVest((s.flags & RF_VEST) !== 0);
      this.remoteReloadSounds(r, s);
      const stance = stanceFromFlags(s.flags);
      r.watchAim = STANCES[stance].aimBody;
      // Bots never send RF_SPRINT, so their run pose follows their speed (run-pose.ts).
      r.running = visualSprint({
        flagged: sprinting,
        bot: this.names.get(r.id)?.bot ?? false,
        wasRunning: r.running,
        onGround: ground,
        speed: r.speed,
        stance,
        firing: this.elapsed - r.firedAt < BOT_FIRING_HOLD_SECONDS,
      });
      r.avatar.update(dt, {
        speed: r.speed,
        stance,
        sprinting: r.running,
        sliding,
        lean: s.lean,
        dropping,
        onGround: ground,
        pitch: s.pitch,
        protect: (s.flags & RF_PROTECT) !== 0,
        reloading: (s.flags & RF_RELOAD) !== 0,
        aiming: (s.flags & RF_AIM) !== 0,
        shieldUp: (s.flags & RF_SHIELD_UP) !== 0,
        coughFor: r.coughAt > 0 ? (this.serverNow() - r.coughAt) / 1000 : undefined,
        fallen: (s.flags & RF_FALLEN) !== 0,
        risingFor: this.risingFor(r.id),
      });
      r.hazardLook.update(this.hazardBodyOf(r.id), this.elapsed, r.id);
      this.stepRemoteBurn(r, s, dt, fromX, fromZ, dropping, stance, sliding);
      // name tags only up close or when aimed at (no wallhack-style radar)
      const to = v3.set(s.x - this.camera.position.x, s.y + STANCES[stance].aimHead - this.camera.position.y, s.z - this.camera.position.z);
      const dist = to.length();
      const aim = to.divideScalar(dist || 1).dot(camFwd);
      r.avatar.setAlly(!this.spectator && this.isTeammate(r.id));
      r.avatar.setZombie(this.match.mode === 'zumbi' && this.nameOf(r.id).team === ZOMBIE_TEAM);
      r.avatar.showTag(this.isTeammate(r.id) || dist < 380 || aim > 0.9985 || dropping);
      r.avatar.setTagFade(this.fogVisibilityAt(fogDepthV.set(s.x, s.y, s.z)));
    }
  }

  /**
   * The coughing bodies sound off. The viewer's own cough always plays; of the others only the two nearest within
   * `COUGH_AUDIBLE_UNITS`, and never two inside `COUGH_GAP_MS`, so a crowd of infected is not a choir (`CoughChoir`).
   */
  private updateCoughs(): void {
    const now = this.serverNow();
    const mine = this.alive && this.spectator === null && this.me.coughing;
    this.myCoughAt = mine ? this.myCoughAt || now : 0;
    const coughers: Cougher[] = mine ? [{ id: this.myId, own: true, distanceUnits: 0 }] : [];
    for (const r of this.remotes.values()) {
      if (r.coughAt === 0) continue;
      const last = r.buf.at(-1);
      if (!last) continue;
      coughers.push({ id: r.id, own: false, distanceUnits: this.camera.position.distanceTo(v3.set(last.x, last.y, last.z)) });
    }
    if (coughers.length === 0) {
      this.choir.clear();
      return;
    }
    for (const id of this.choir.step(now, coughers)) this.sfx.cough(this.playerPosition(id), id);
  }

  /**
   * Zombie talk (`zombie-talk.ts`): a line that comes on the air is captioned, and voiced where its speaker is heard. A
   * round that ends silences the voice. The caption itself follows the line in `updateZombieTalk`.
   */
  private onZombieTalk(row: ZombieTalkRow | null): void {
    this.talkRow = row;
    const cue = this.talkCues.next(row);
    if (cue) {
      this.talkBubble.say(cue.text);
      const at = this.playerPosition(cue.speaker);
      if (at && this.heardHere(at)) this.sfx.zombieTalk(at, cue.text, cue.speaker);
    }
    if (!this.zombieRound) this.sfx.silenceTalk();
  }

  /** The caption sits over its speaker while the speaker is heard here, and is hidden otherwise or between lines. */
  private updateZombieTalk(): void {
    const row = this.talkRow;
    const at = row ? this.playerPosition(row[0]) : null;
    if (!at || !this.heardHere(at)) {
      this.talkBubble.hide();
      return;
    }
    this.talkBubble.place(at);
  }

  /** Whether a body standing at `at` is heard from the camera: the same storey and close enough (`talkHeard`). */
  private heardHere(at: { readonly x: number; readonly y: number; readonly z: number }): boolean {
    const eye = this.camera.position;
    return talkHeard({ id: -1, x: at.x, y: at.y, z: at.z }, { id: this.myId, x: eye.x, y: eye.y, z: eye.z });
  }

  /** Snapshots only carry the reload flag, so another player's reload is timed locally from the moment it turns on. */
  private remoteReloadSounds(r: Remote, s: Snap): void {
    const nowTicks = performance.now() / TICK_MS;
    r.reload.follow((s.flags & RF_RELOAD) !== 0, weaponDef(s.w), nowTicks);
    const at = { x: s.x, y: s.y + 40, z: s.z };
    for (const cue of r.reload.due(nowTicks)) {
      this.sfx.reload(s.w as WeaponId, cue, at);
      if (cue === 'out') this.effects.gun.dropMagazine(r.avatar.magazineWorld(fxPoint, pistolLoading(r.reload.progress(nowTicks))), 0, 0);
    }
  }

  private updateHud(overlay: ScopeOverlay): void {
    const hud = this.hud;
    hud.root.classList.toggle('spectating', this.usingWatchCamera());
    // The buy menu docks on the left and the free-fall panel sits at the centre: they overlap on a narrow window, so the panel moves right.
    hud.root.classList.toggle('buying', this.buyOpen);
    const s = this.me;
    const def = weaponDef(s.weapon);
    const now = this.serverNow();

    const round = this.elimination;
    // The round clock only shows when it differs from the total: the last round ends with the match.
    hud.setRoundTimer(this.match.phase === 'live' && round?.kind === 'playing' && Number.isFinite(round.endsAt)
      ? roundClockSeconds(round.endsAt, this.match.endsAt, now) : null);

    // timer + leaders
    if (this.match.phase === 'live') {
      const left = Math.max(0, this.match.endsAt - now);
      const sec = Math.ceil(left / 1000);
      const delivery = this.deliveryTarget();
      const objectiveStatus = [delivery && `entregue em ${delivery.name}`, expressStatus(this.expressUntil, now)].filter(Boolean).join(' · ');
      const status = round?.kind === 'waiting' ? 'esperando jogadores'
        : round?.kind === 'pause' ? `próxima rodada em ${Math.max(0, Math.ceil((round.nextAt - now) / 1000))} s`
        : round ? `rodada ${round.number} · ${round.teamsAlive?.join(' × ') ?? round.alive} vivos` : objectiveStatus;
      const mode = MODE_LABEL[this.match.mode];
      hud.setTimer(formatCountdown(sec), status ? `${mode} · ${status}` : `${this.map.name} · ${mode}`, sec <= 30);
      if (sec <= 10 && sec > 0 && sec !== this.lastBeep) {
        this.lastBeep = sec;
        this.sfx.beep(sec <= 3);
      }
    } else hud.setTimer('homolog', 'esperando jogadores', false);

    const rows = this.ranked();
    const leader = (r: ScoreRow, i: number): LeaderRow => ({ name: r.name, color: r.color, score: r.points ?? r.kills, rank: i + 1, me: r.me, fallen: r.fallen });
    const leaders = rows.slice(0, 3).map(leader);
    const myIdx = rows.findIndex((r) => r.me);
    const meRow = myIdx >= 0 ? leader(rows[myIdx], myIdx) : null;
    const tdm = isTeamMode(this.match.mode);
    const unit = scoreUnit(this.match.mode);
    if (tdm) hud.setTeams(this.teamScores, this.match.limit, this.myTeam, this.teams(), unit);
    else hud.setLeaders(leaders, meRow, unit);
    hud.setTeamBadge(tdm ? this.myTeam : -1, this.teams());
    hud.setFriendlyFire(friendlyFireMarker(this.match, this.spectator !== null));
    hud.setSpectatorBar(this.spectatorBar());
    const title = `${this.map.name} · ${MODE_LABEL[this.match.mode]}`;
    hud.showScoreboard(this.watching() ? this.scoreboardOpen : this.input.down('scoreboard'), rows, title, tdm ? this.teamScores : null, this.teams(), scoreUnit(this.match.mode), spectatorRows(this.spectators, this.myId));
    hud.setFlags(this.lunch ? lunchStatus(this.lunch, now, this.map.restaurants[this.lunch.target]?.name ?? 'almoço') : this.flags.map(flag => ({ team: flag.team, text: flagStatus(flag, now, id => this.nameOf(id).name) })), flagAlerts(this.flags, this.flagViewer(), now, id => this.names.get(id)?.name, this.deliveryTarget()?.name), this.teams());
    this.updateBombHud(hud, now);
    hud.setExpressTag(expressTag(this.expressUntil, now));
    hud.setCarrapetaStatus(this.carrapeta ? carrapetaStatus(this.carrapeta, now, id => id === this.myId ? 'você está com ela' : this.nameOf(id).name) : null);
    const following = this.lunch && !this.spectator && this.alive ? followersOf(this.lunch, this.myId) : 0;
    hud.setLunchFollowers(following, this.lunch?.colleagues.length ?? 0, followersText(following, this.lunch?.colleagues.length ?? 0));
    this.updateEconomyHud(now);
    hud.setJamNotice(jamNotice(this.settings.bindings, { weaponJam: this.match.weaponJam, alive: this.alive && this.spectator === null, raps: s.jam[s.weapon] }));
    // The base's line comes first (a called cab, the nearest door or card); zombie process owns the rest of the hint line:
    // its USE prompt replaces the loot hint, which only one mode can show.
    hud.setLootHint(this.baseHintLine(s) ?? (this.match.mode === 'zumbi' ? this.zombiePromptLine(s, now) : lootHint(this.settings.bindings, { mode: this.match.mode, live: this.match.phase === 'live', economy: this.match.economy !== undefined, alive: this.alive && this.spectator === null, dropping: s.dropping, inCab: s.lift >= 0 || liftAt(this.map.lifts, s.x, s.y, s.z) !== undefined, me: s, bags: this.lootSpots })));
    hud.setBaseStatus(this.baseStatus(now));
    hud.setHarms(activeHarms(this.harmsShown, now));
    hud.setInfection(this.spectator ? null : infectionHud(this.infection, now, s));
    const showStamina = !this.spectator && this.alive && (s.sprinting || s.winded || s.stamina < STAMINA_MAX);
    hud.setStamina(s.stamina / STAMINA_MAX, showStamina, showStamina && s.winded);
    hud.setStance(s.stance, this.alive, s.lean);
    this.hintLift(hud, !this.spectator && this.alive ? liftAt(this.map.lifts, s.x, s.y, s.z) : undefined);

    const playing = this.replay.kind === 'playing';
    const roundWatch = this.deadWatchingRound();
    hud.setDeathCamera(showDeathVignette({
      alive: this.alive, diedAt: this.deathAt, spectator: !!this.spectator, podium: this.podiumActive,
      watchingRound: roundWatch && this.replay.kind === 'off',
      chasingTeammate: this.canDeathSpectate() && this.followedId >= 0,
    }), playing);
    hud.setDeathFaded(deathBannerFaded(this.deathAt, performance.now(), this.match.deathBannerMs ?? DEATH_BANNER_MS, !roundWatch || playing));
    if (roundWatch) hud.setRespawn('', null);
    else if (!this.alive && !this.spectator && this.deathAt > 0) {
      const sinceDeath = performance.now() - this.deathAt;
      const wait = Math.max(0, (this.deathWaitMs ?? this.match.respawnMs ?? respawnTicksOf(this.match.mode) * TICK_MS) - sinceDeath);
      const left = this.myTeam === ZOMBIE_TEAM ? zombieRespawnLeft(wait, this.zombieRound, sinceDeath, now) : wait;
      const followed = !playing && this.followedId >= 0 ? this.nameOf(this.followedId).name : null;
      // A mode that spawns on foot brings the dead back out of the air ducts, not by parachute.
      const onFoot = spawnsOnFoot(this.match.mode);
      const back = onFoot ? 'voltando pelos dutos em' : 'voltando do céu em';
      hud.setRespawn(left > 0 ? `${back} ${(left / 1000).toFixed(1)} s` : onFoot ? 'voltando…' : 'saltando…', followed);
    }
    if (this.usingWatchCamera()) {
      // other players' crosshair settings are not on the wire, so the viewer's own style is drawn
      const target = this.followedSample();
      const watched = this.cameraMode === 'first' && target
        ? { def: weaponDef(target.w as WeaponId), aim: { zoom: target.flags & RF_ZOOM ? 1 : 0, aiming: (target.flags & RF_AIM) !== 0, blend: this.aimT }, dropping: (target.flags & RF_DROP) !== 0 }
        : null;
      const open = !!watched && crosshairFor(watched.def, watched.aim, watched.dropping, watched.def.id === WEAPON.SNIPER).visible;
      hud.setCrosshair(this.settings.crosshairGap, this.settings.crosshairSize, this.settings.crosshairColor, open);
      hud.setDrop(null);
      hud.setScope(watched ? scopeOverlay(watched.def, watched.aim) : 'none');
      hud.setProtect(false);
      this.sfx.setWind(0);
      hud.setMarkers(playing ? [] : this.markers());
      return;
    }

    if (!this.alive) {
      hud.setCrosshair(0, 0, '', false);
      hud.setDrop(null);
      hud.setScope('none');
      hud.setProtect(false);
      this.sfx.setWind(0);
      hud.setMarkers(this.markers());
      return;
    }

    hud.setVitals(Math.max(0, Math.ceil(s.health)), Math.ceil(s.armor));
    // A survivor on the base starts with the hammer as primary and the sidearm alone: slot 1 reads empty until a gun is armed.
    const primaryEmpty = this.survivorOnBase() && s.primary === WEAPON.HAMMER;
    const slots = [
      { key: this.controlLabels.primary, label: primaryEmpty ? '' : weaponDef(s.primary).tag, active: s.weapon === s.primary },
      { key: this.controlLabels.secondary, label: weaponDef(s.secondary).tag, active: s.weapon === s.secondary },
      { key: this.controlLabels.melee, label: weaponDef(WEAPON.HAMMER).tag, active: s.weapon === WEAPON.HAMMER },
    ];
    const { mag, reserve, capacity } = weaponAmmo(s, def, this.match.phase === 'warmup');
    // The hammer and the shield have no rounds: the ammo box reads as unlimited for both.
    hud.setWeapon(def.name, def.tag, mag, reserve, def.airdrop !== undefined, weaponSlot(def) === 3 || def.shield !== undefined, slots, capacity);
    hud.setReload(s.reload > 0 ? this.localReload.progress(s.tick) : -1);
    hud.setScope(overlay);
    hud.setProtect(s.protect > 0 || s.dropping);

    // dynamic crosshair: gap follows the real spread used by the simulation
    const crosshair = crosshairFor(def, this.aimView, s.dropping, def.id === WEAPON.SNIPER);
    let gap = this.settings.crosshairGap;
    if (this.settings.dynamicCrosshair && weaponSlot(def) !== 3) {
      const spread = computeSpread(s, def);
      const pxPerRad = this.renderer.domElement.clientHeight / 2 / Math.tan((this.camera.fov * DEG) / 2);
      gap = Math.max(gap, Math.min(80, spread * pxPerRad * 0.9));
    }
    hud.setCrosshair(gap * crosshair.scale, this.settings.crosshairSize * crosshair.scale, this.settings.crosshairColor, crosshair.visible);

    if (s.dropping) {
      const ground = this.collision.groundBelow(s.x, s.y, s.z, 16);
      hud.setDrop(dropPanelAltitude(s.y - Math.max(this.lowestFloor, ground), this.input.locked, this.buyOpen));
      this.sfx.setWind(clamp(-s.vy / 950, 0, 1));
    } else {
      hud.setDrop(null);
      this.sfx.setWind(0);
    }
    hud.setMarkers(this.markers());

    if (this.settings.showNet) {
      const kb = (this.net.bytesIn / 1024 / Math.max(1, this.elapsed)).toFixed(1);
      hud.setNetstat(`${this.fps} fps\nping ${Math.round(this.rtt)} ms\npred ${this.pending.length}\n${kb} KB/s`);
    } else hud.setNetstat(null);
  }

  private spectatorBar(): SpectatorBar | undefined {
    const state = this.spectator;
    if (!this.watching() || this.replay.kind !== 'off') return undefined;
    const followed = this.remotes.has(this.followedId) ? this.nameOf(this.followedId) : null;
    const teams = isTeamMode(this.match.mode)
      ? {
          active: state?.kind === 'choosing' ? -1 : this.activeWatchTeam,
          pickSecondsLeft: state?.kind === 'choosing' ? Math.max(0, Math.ceil((state.pickEndsAt - this.serverNow()) / 1000)) : null,
        }
      : null;
    return { target: followed && { name: followed.name, color: followed.color }, mode: this.cameraMode, teams, sides: this.teams(), pointerLocked: this.input.locked, canJoin: state !== null };
  }

  private markers(): Marker[] {
    const out: Marker[] = [];
    const w = this.renderer.domElement.clientWidth;
    const h = this.renderer.domElement.clientHeight;
    const targets: { x: number; y: number; z: number; label: string; fogged?: boolean; sensed?: boolean }[] = this.sensedSurvivors();
    for (const a of this.airdrops.values()) targets.push({ x: a.x, y: a.group.position.y + 70, z: a.z, label: a.label });
    const carrying = !this.spectator && this.flags.some(f => f.state === 'carried' && f.carrier === this.myId);
    for (const flag of this.flags) {
      if (flag.team !== this.myTeam || flag.state === 'dropped') {
        if (flag.state === 'carried' && flag.carrier === this.myId) continue;
        const at = this.flagRenderer?.position(flag.team) ?? flag;
        targets.push({ x: at.x, y: at.y + 100, z: at.z, label: 'mochila ' + this.teams()[flag.team].of, fogged: true });
      }
    }
    this.bombMarkers(targets);
    const carrapeta = this.carrapeta;
    if (carrapeta?.kind === 'dropped') {
      targets.push({ x: carrapeta.x, y: carrapeta.y + 55, z: carrapeta.z, label: `${CARRAPETA_SYMBOL} Carrapeta no chão` });
    }
    if (carrapeta?.kind === 'held') {
      const at = this.carrierPose(carrapeta.holder);
      if (at && !at.firstPerson) targets.push({ x: at.x, y: at.y + 90, z: at.z, label: `${CARRAPETA_SYMBOL} ${this.nameOf(carrapeta.holder).name}`, fogged: true });
    }
    if (carrying && this.myTeam >= 0) {
      const base = this.flagBaseSpots[this.myTeam];
      targets.push({ ...base, y: base.y + 100, label: 'sua base · capture aqui' });
    }
    for (const a of targets) {
      v3.set(a.x, a.y, a.z);
      const dist = v3.distanceTo(this.camera.position);
      v3.project(this.camera);
      const behind = v3.z > 1;
      let x = (v3.x * 0.5 + 0.5) * w;
      let y = (-v3.y * 0.5 + 0.5) * h;
      if (behind) {
        x = w - x;
        y = h - 40;
      }
      const off = behind || x < 30 || x > w - 30 || y < 70 || y > h - 30;
      x = clamp(x, 30, w - 30);
      y = clamp(y, 70, h - 30);
      out.push({ x, y, label: a.label, dist, offscreen: off, sensed: a.sensed, fade: a.sensed ? senseFade(dist) : a.fogged ? this.fogVisibilityAt(fogDepthV.set(a.x, a.y, a.z)) : 1 });
    }
    return out;
  }

  /** Every healthy survivor, for a living zombie player: they know where all of them are, by the same rule the horde's bots hunt with. */
  private sensedSurvivors(): { x: number; y: number; z: number; label: string; sensed: true }[] {
    if (!this.zombieRound || this.spectator || !this.alive || this.myTeam !== ZOMBIE_TEAM || this.me.fallen) return [];
    const sensed: { x: number; y: number; z: number; label: string; sensed: true }[] = [];
    for (const r of this.remotes.values()) {
      const flags = r.buf.at(-1)?.flags ?? 0;
      const signs = { team: this.nameOf(r.id).team, alive: r.visible, coughing: (flags & RF_COUGH) !== 0, fallen: (flags & RF_FALLEN) !== 0 };
      if (!isHealthyPrey(signs)) continue;
      const { x, y, z } = r.avatar.root.position;
      sensed.push({ x, y: y + SENSE_MARK_UNITS, z, label: '', sensed: true });
    }
    return sensed;
  }

  /** How much of a point the fog lets through from the camera (1 clear, 0 lost in the air), by its depth in view. Tags and markers use it, as the bodies do. */
  private fogVisibilityAt(at: THREE.Vector3): number {
    const fog = this.world?.fog;
    if (!fog) return 1;
    fogDepthV.copy(at).sub(this.camera.position);
    return fogVisibility(fogDepthV.dot(this.camera.getWorldDirection(fogFwdV)), fog.near, fog.far);
  }

  private bombMarkers(targets: { x: number; y: number; z: number; label: string; fogged?: boolean }[]): void {
    const bomb = this.bomb;
    if (!bomb) return;
    const carrying = !this.spectator && (bomb.state === 'carried' || bomb.state === 'planting') && bomb.carrier === this.myId;
    if (carrying) {
      const { sites } = bombPlaces(this.map, this.bombBases, bomb.attackers);
      for (const site of sites) {
        targets.push({ ...site, y: site.y + 100, label: `site ${site.label} · segure ${this.controlLabels.use} para plantar` });
      }
      return;
    }
    const at = this.bombRenderer?.position() ?? bomb;
    const defending = this.myTeam >= 0 && this.myTeam !== bomb.attackers;
    targets.push({ x: at.x, y: at.y + 60, z: at.z, label: bomb.state === 'planted' ? `${defending ? 'desarme o bug' : 'o bug'} · site ${bomb.siteLabel}` : 'o bug', fogged: true });
  }

  ranked(): ScoreRow[] {
    const rows: ScoreRow[] = [];
    for (const id of this.online) {
      // A wave zombie has its tag and its kill-feed lines, and no line on the board.
      if (this.names.get(id)?.wave) continue;
      const n = this.nameOf(id);
      const sc = this.scores.get(id) ?? { kills: 0, deaths: 0, ping: 0, streak: 0, hs: 0, points: 0 };
      const points = hasPlayerPoints(this.match.mode) ? sc.points : undefined;
      const alive = id === this.myId ? this.alive : this.aliveRemotes.has(id);
      const fallen = isFallen(this.match.mode, this.match.phase, this.elimination, alive);
      rows.push({ id, name: n.name, color: n.color, team: n.team, bot: this.names.get(id)?.bot ?? false, kills: sc.kills, points, deaths: sc.deaths, hs: sc.hs, ping: sc.ping, me: id === this.myId, fallen, zombie: this.match.mode === 'zumbi' && n.team === ZOMBIE_TEAM });
    }
    rows.sort(compareScoreRows);
    return rows;
  }

  dispose(): void {
    this.running = false;
    this.clearReplay();
    this.shotFx.clear();
    this.hideBuy();
    cancelAnimationFrame(this.raf);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    if (document.pointerLockElement) document.exitPointerLock();
    this.input.dispose();
    this.sfx.dispose();
    this.clearCarrapeta();
    this.flagRenderer?.dispose();
    this.colleaguesView?.dispose();
    this.lunchTargetView?.dispose();
    this.deliveryView.dispose();
    this.bombRenderer?.dispose();
    this.lootView?.dispose();
    this.lootView = null;
    this.suppliesView?.dispose();
    this.antidoteView?.dispose();
    this.burnEdge?.dispose();
    this.sickOverlay?.dispose();
    this.hazardEdgeOverlay?.dispose();
    this.handProps?.dispose();
    this.burnView?.dispose();
    this.disposeVolcano();
    this.world?.dispose();
    this.nearbyLoops?.dispose();
    this.hazardLoops.dispose();
    this.lightRt?.dispose();
    this.effects.water.setEnabled(false);
    this.view.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
    this.hud.root.remove();
    this.net.close();
  }
}

export { PROTOCOL_VERSION };

function matchControlLabels(bindings: Bindings) {
  return {
    bindings,
    use: actionBindingLabel(bindings, 'use'),
    primary: actionBindingLabel(bindings, 'primary'),
    secondary: actionBindingLabel(bindings, 'secondary'),
    melee: actionBindingLabel(bindings, 'melee'),
    liftUp: actionBindingLabel(bindings, 'liftUp'),
    liftDown: actionBindingLabel(bindings, 'liftDown'),
    liftCall: actionBindingLabel(bindings, 'liftCall'),
  };
}
