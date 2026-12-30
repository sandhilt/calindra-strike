import { BLACK_FRIDAY_DISCOUNT_PERCENT, type RadioMenu, type TeamPair } from '@calindra-strike/shared';
import { type ActionId, type Bindings, actionBindingLabel } from '../game/bindings.ts';
import { BLACK_FRIDAY_PITCH, type BombRole, type CarryNotice } from '../game/bomb.ts';
import { CARRAPETA_BANNERS, CARRAPETA_SYMBOL, type CarrapetaBanner } from '../game/carrapeta.ts';
import type { FlagAlert } from '../game/flags.ts';
import type { ExpressTag } from '../game/express.ts';
import type { RewardNeedleHud, SchedulerHud } from '../game/base/reward-sync.ts';
import type { SandboxBanner } from '../game/base/reward-texts.ts';
import { FRIENDLY_FIRE_HINT, FRIENDLY_FIRE_LABEL } from '../game/friendly-fire.ts';
import { LAVA_DEATH_BY, LAVA_FEED_VERB } from '../game/lava-kill.ts';
import { dropEventBanner, emptyEventSlot, finishEventBanner, offerEventBanner, type EventBannerSlot, type EventSkin } from '../game/event-banner.ts';
import type { LeadBanner } from '../game/lead-banner.ts';
import type { EruptionBanner } from '../game/eruption.ts';
import type { RoundBanner } from '../game/round-banner.ts';
import type { InfectionHud } from '../game/zombie.ts';
import type { LunchRow } from '../game/lunch.ts';
import { paintLaptopOverlay, type LaptopOverlayScene } from '../game/laptop/overlay.ts';
import type { BombActivity } from '../game/spectate/activity.ts';
import { CAMERA_MODE_LABEL, type CameraMode } from '../game/spectate/camera.ts';
import type { SpectatorAction } from '../game/spectate/controls.ts';
import { zombieName } from '../game/zombie.ts';
import { boardTotals, spectatorStrip, totalsLabel, watchingLabel, watchTint, type SpectatorRow } from '../game/spectate/board.ts';
import type { ScopeOverlay } from '../game/render/ads-view.ts';
import { markerLook } from '../game/render/accent.ts';
import type { WeaponIcon } from '../game/render/weapon-icons.ts';
import { MODE_BRIEF_MS, type ModeBrief } from '../game/mode-brief.ts';
import { ICONS, h, svg } from './dom.ts';
import { harmIconSvg } from './harm-icons.ts';
import type { HarmIcon, HarmShown } from '../game/base/escape-texts.ts';
import { scopeElement } from './scope.ts';
import { STANCE, type Stance } from '@calindra-strike/shared';
import { STANCE_VIEWS, leanTilt } from './stance-view.ts';
import { formatCountdown } from './countdown.ts';
import { STAMINA_RESUME_FRACTION, type StaminaLevel, staminaLevel } from './stamina-meter.ts';
import { BRAND } from '../brand.ts';
import { formatZpc, quoteTrend, sparkPoints, type Trend } from '../game/zpc.ts';

export interface LeaderRow {
  name: string;
  color: string;
  score: number;
  rank: number;
  me: boolean;
  /** Out of the round in LMS or Gincana; the card fades. */
  fallen?: boolean;
}

export interface ScoreRow {
  id: number;
  name: string;
  color: string;
  kills: number;
  points?: number;
  deaths: number;
  hs: number;
  ping: number;
  me: boolean;
  team: number;
  bot: boolean;
  /** Out of the round in LMS or Gincana (`isFallen`); the row fades. */
  fallen?: boolean;
  /** A zombie process zombie: its name carries `<defunct>` on the board. */
  zombie?: boolean;
}

/** The custom properties `setMarkerAccent` sets on the markers container; `styles.css` falls back to the lime without them. */
const MARKER_LOOK_PROPERTIES = ['--marker-accent', '--marker-ink', '--marker-glow'] as const;

export interface Marker {
  x: number;
  y: number;
  label: string;
  dist: number;
  offscreen: boolean;
  /** A healthy survivor a zombie senses through the walls: a red heart in place of the star. */
  sensed?: boolean;
  /** Opacity 0 to 1: a marker on a player is faded by the fog (`fogVisibility`), anything else stays 1. */
  fade: number;
}

export type FeedInvolvement = 'kill' | 'death' | null;

/** The death panel: a shot names its killer and weapon, a lava burn names only the lava. */
export type DeathInfo = { killer: string; color: string; weapon: string; hs: boolean } | { lava: true };

/** What the bug HUD shows this frame; a null text hides the status line. */
export interface BombHud { text: string | null; plant: number; role: BombRole | null; blackFriday: boolean; carry: CarryNotice | null; activity: BombActivity | null }

/** What the always-visible spectator bar shows this frame. */
export interface SpectatorBar {
  target: { name: string; color: string } | null;
  mode: CameraMode;
  /** Team choice in team modes: the watched team (-1 until picked) and the pick countdown while the server waits. */
  teams: { active: number; pickSecondsLeft: number | null } | null;
  /** The realms of the two sides, which the watch buttons and the spectator icons name and colour. */
  sides: TeamPair;
  pointerLocked: boolean;
  canJoin: boolean;
}

/** How long the Black Friday banner stays on screen, in ms. */
const BLACK_FRIDAY_BANNER_MS = 4500;

/** How long the deathmatch lead banner stays on screen, in ms. */
const LEAD_BANNER_MS = 4500;

/** How long the round-end banner stays on screen, in ms; the start of the next round takes it down sooner. */
const ROUND_BANNER_MS = 4500;
const EXPRESS_BANNER_MS = 4500;

/** One banner in the shared slot: its skin, its content and how long it stays. */
interface EventBanner {
  skin: EventSkin;
  durationMs: number;
  /** Colour treatment of the lead and round skins: a gain, a keep, a loss, a draw or a plain change. */
  tone?: LeadBanner['tone'] | RoundBanner['tone'] | EruptionBanner['tone'];
  /** The eruption's banner moves up and shrinks once it has been up a while (`compact`, the `compact` class). */
  compact?: boolean;
  nodes: Node[];
}

const SANDBOX_BANNER_MS = 4500;
/** How long the lunch round banner stays on screen, in ms. */
const LUNCH_BANNER_MS = 4500;
const RANK_COLORS = ['#ffd23f', '#dfe4ea', '#e8a066'];

/** What the ZPC chip shows: the wallet, the quote now and the recent quotes, oldest first. */
export interface EconomyHud { balance: number; quote: number; series: readonly number[]; hint: string | null }

/** The base's row: each card the viewer holds, with its name and symbol (the colour is a border, never the only mark), and the blackout countdown. */
export interface BaseHud {
  readonly cards: readonly { readonly name: string; readonly symbol: string; readonly colour: string }[];
  readonly blackout: string | null;
}

const ZPC_CHART_WIDTH = 120;
const ZPC_CHART_HEIGHT = 34;
const ZPC_TREND_COLOR: Readonly<Record<Trend, string>> = { up: '#a5fa00', down: '#ff6b5b', flat: '#9b9b94' };

interface EconomyChip {
  root: HTMLElement;
  balance: HTMLElement;
  quote: HTMLElement;
  chart: CanvasRenderingContext2D | null;
  hint: HTMLElement;
}

export class Hud {
  readonly root = h('div', { class: 'hud' });
  private readonly timerT = h('div', { class: 't', text: '--:--' });
  private readonly timerS = h('div', { class: 's', text: '' });
  private readonly roundTimer = h('div', { class: 'round-timer' });
  private roundSeconds: number | null = null;
  private readonly timer = h('div', { class: 'timer glass' }, [
    h('div', { class: 'clocks' }, [
      h('div', { class: 'round-clock' }, [
        h('div', { class: 'clock-label', text: 'rodada' }),
        this.roundTimer,
      ]),
      h('div', {}, [
        h('div', { class: 'clock-label', text: 'total' }),
        this.timerT,
      ]),
    ]),
    this.timerS,
  ]);
  private readonly leadersLeft = h('div', { style: 'display:flex;gap:8px' });
  private readonly leadersRight = h('div', { style: 'display:flex;gap:8px' });
  private readonly flagStatus = h('div', { class: 'flag-status glass hidden' });
  private readonly flagAlertBox = h('div', { class: 'flag-alerts hidden', role: 'status' });
  private readonly bombRole = h('div', { class: 'bomb-role glass hidden' });
  /** Standing Entrega Expressa tag: shown to everyone (spectators too), so it is not the role badge. */
  private readonly expressTagBox = h('div', { class: 'express-tag glass hidden', role: 'status' });
  /** The left column: the Entrega Expressa tag over the viewer's backpack alerts, so they never overlap. */
  private readonly leftStack = h('div', { class: 'left-stack' }, [this.expressTagBox, this.flagAlertBox]);
  private readonly bombStatus = h('div', { class: 'bomb-status glass hidden' });
  /** The one big centred banner, shared by Black Friday and the deathmatch lead: skins differ, the slot and the box do not. */
  private readonly eventBanner = h('div', { class: 'event-banner hidden', role: 'alert' });
  private eventSlot: EventBannerSlot<EventBanner> = emptyEventSlot();
  private eventTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly lunchBanner = h('div', { class: 'lunch-banner hidden', role: 'alert' });
  private readonly modeBanner = h('div', { class: 'lunch-banner carrapeta-banner mode-banner hidden', role: 'status' });
  private modeBannerTimer: ReturnType<typeof setTimeout> | undefined;
  /** A brief that came while the lunch banner was up: the two share the middle of the screen, so it waits for the lunch one. */
  private waitingBrief: ModeBrief | undefined;
  private shownBrief: ModeBrief | undefined;
  private lunchBannerTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly carrapetaBanner = h('div', { class: 'lunch-banner carrapeta-banner hidden', role: 'alert' });
  private carrapetaBannerTimer: ReturnType<typeof setTimeout> | undefined;
  private carrapetaBannerKind: CarrapetaBanner | undefined;
  private queuedCarrapetaTake = false;
  private readonly carrapetaStatus = h('div', { class: 'lunch-followers carrapeta-status glass hidden' });
  private readonly carrapetaAura = h('div', { class: 'carrapeta-aura hidden', 'aria-hidden': 'true' });
  private readonly lunchFollowers = h('div', { class: 'lunch-followers glass hidden', role: 'status' });
  /** Built on the first `setEconomy`, so a match without the economy never creates it. */
  private economy: EconomyChip | null = null;
  private lunchFollowersText = '';
  private readonly bombCarry = h('div', { class: 'bomb-carry hidden', role: 'status' });
  /** The line above the ammo for the bag in reach (LMS and Gincana): hidden with null. */
  private readonly lootHint = h('div', { class: 'loot-hint glass', role: 'status', hidden: true });
  /** The jammed gun in hand, with the raps left to clear it: hidden with null (see `jamNotice`). */
  private readonly jamNotice = h('div', { class: 'jam-notice glass', role: 'status', hidden: true });
  /** The base's cards in hand and the blackout countdown: hidden with null (see `setBaseStatus`). */
  private readonly baseStatus = h('div', { class: 'base-status', role: 'status', hidden: true });
  /** The countdown of a sealed room, in one line (`setHazardLine`). */
  /** The teal veil over the view while the viewer's head is under water (`setUnderwater`). */
  private readonly underwater = h('div', { class: 'underwater-veil', hidden: true });
  private readonly hazardLine = h('div', { class: 'hazard-line', role: 'status', hidden: true });
  /** The viewer's own air, dose and cold (`setHazardMeters`). */
  private readonly hazardMeters = h('div', { class: 'hazard-meters', hidden: true });
  /** The survivor's one objective on the base (`setObjective`). */
  private readonly objectiveLine = h('div', { class: 'objective-line', role: 'status', hidden: true });
  /** The reactor's needle game, for the one who plays it (`setRewardNeedle`): the green zone, the needle, the hits so far. */
  private readonly needleZone = h('i', { class: 'reward-needle-zone' });
  private readonly needlePointer = h('i', { class: 'reward-needle-pointer' });
  private readonly needleLabel = h('span', { class: 'reward-needle-label' });
  private readonly rewardNeedle = h('div', { class: 'reward-needle glass', role: 'status', hidden: true }, [
    this.needleLabel, h('div', { class: 'reward-needle-track' }, [this.needleZone, this.needlePointer]),
  ]);
  /** The Escalonador's counts for who plays it (`setSchedulerPanel`); the lamp itself is watched in the room. */
  private readonly schedulerName = h('strong', {});
  private readonly schedulerCounts = h('span', {});
  private readonly schedulerPanel = h('div', { class: 'reward-needle scheduler-panel glass', role: 'status', hidden: true }, [
    this.schedulerName, this.schedulerCounts,
  ]);
  /** The viewer's active buffs, heat and items in hand (`setRewardChips`). */
  private readonly rewardChips = h('div', { class: 'reward-chips', role: 'status', hidden: true });
  private readonly plantFill = h('i', { style: 'width:0%' });
  private readonly plantBar = h('div', { class: 'bomb-bar glass hidden' }, [this.plantFill]);
  private readonly activityLabel = h('span', { class: 'activity-label' });
  private readonly activityFill = h('i', { style: 'width:0%' });
  private readonly bombActivity = h('div', { class: 'bomb-activity glass hidden', role: 'status' }, [this.activityLabel, h('div', { class: 'track' }, [this.activityFill])]);
  private readonly defuseCanvas = h('canvas', { class: 'defuse-overlay hidden' });
  private readonly feed = h('div', { class: 'killfeed' });
  private readonly hpV = h('div', { class: 'v', text: '100' });
  private readonly hpBar = h('i', { style: 'width:100%' });
  private readonly hp = h('div', { class: 'vital glass' }, [svg(ICONS.heart), h('div', {}, [this.hpV, h('div', { class: 'bar' }, [this.hpBar])])]);
  /** What hurt the viewer just now (`setHarms`): one icon and word per kind of harm, beside the health bar. */
  private readonly harmBox = h('div', { class: 'harms hidden' });
  private readonly harmTiles = new Map<HarmIcon, { readonly tile: HTMLElement; readonly word: HTMLElement }>();
  private readonly arV = h('div', { class: 'v', text: '0' });
  private readonly arBar = h('i', { style: 'width:0%' });
  private readonly armor = h('div', { class: 'vital armor glass' }, [svg(ICONS.shield), h('div', {}, [this.arV, h('div', { class: 'bar' }, [this.arBar])])]);
  private readonly staminaFill = h('i');
  private readonly staminaPct = h('b', { class: 'stamina-pct', text: '100%' });
  private readonly staminaBar = h('div', { class: 'stamina level-ok', role: 'meter', 'aria-label': 'fôlego', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '100', 'aria-hidden': 'true' }, [
    h('div', { class: 'stamina-head' }, [svg(ICONS.stamina), h('span', { class: 'stamina-name', text: 'fôlego' }), h('span', { class: 'stamina-winded', text: 'sem fôlego' }), this.staminaPct]),
    h('div', { class: 'stamina-track' }, [this.staminaFill, h('u', { class: 'stamina-tick', style: `left:${STAMINA_RESUME_FRACTION * 100}%` })]),
  ]);
  private readonly infectionFill = h('i', { style: 'transform:scaleX(0)' });
  private readonly infectionLabel = h('span', { class: 'infection-label' });
  private readonly infectionBar = h('div', { class: 'infection stage-meter', role: 'meter', 'aria-label': 'infecção', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-hidden': 'true' }, [
    h('div', { class: 'infection-head' }, [svg(ICONS.bug), this.infectionLabel]),
    h('div', { class: 'infection-track' }, [this.infectionFill]),
  ]);
  private staminaPercent = 100;
  private staminaVisible = false;
  private staminaLevel: StaminaLevel = 'ok';
  private readonly stanceIcon = h('span', { class: 'stance-icon', 'aria-hidden': 'true' });
  private readonly stanceName = h('span', { class: 'stance-name' });
  private readonly stanceChip = h('div', { class: 'vital stance glass', role: 'status' }, [this.stanceIcon, this.stanceName]);
  private stance: Stance | null = null;
  private stanceTilt = 0;
  private readonly wName = h('b', { text: '' });
  private readonly wTag = h('small', { text: '' });
  private readonly wBox = h('div', { class: 'wname' }, [this.wName, this.wTag]);
  private readonly ammoCount = h('div', { class: 'count' });
  private readonly slotsEl = h('div', { class: 'slots' });
  private readonly reloadI = h('i', { style: 'width:0%' });
  private readonly reloadBar = h('div', { class: 'reload-bar hidden' }, [this.reloadI]);
  private readonly ch = h('div', { class: 'crosshair' });
  private readonly chLines: HTMLElement[] = [];
  private readonly hitm = h('div', { class: 'hitmarker' });
  private readonly dmgRing = h('div', { class: 'dmg-ring' });
  private readonly vignette = h('div', { class: 'vignette' });
  private readonly protect = h('div', { class: 'protect-vignette' });
  private readonly scope = scopeElement();
  private readonly teamBadge = h('div', { class: 'team-badge hidden' });
  private readonly friendlyFireBadge = h('div', {
    class: 'friendly-fire-badge glass hidden',
    role: 'status',
    title: FRIENDLY_FIRE_HINT,
  }, [svg(ICONS.target), h('b', { text: FRIENDLY_FIRE_LABEL })]);
  /** Spectator controls call back here; the game decides what each action does. */
  onSpectate: (action: SpectatorAction) => void = () => {};
  private readonly watchName = h('b', { class: 'watch-name' });
  private readonly watchModeLabel = h('span');
  /** The watch buttons take the match's realms in `setSpectatorBar`, since a new match can bring new ones. */
  private readonly watchTeamNames = [h('span'), h('span')];
  private readonly watchTeamButtons = ([0, 1] as const).map(team =>
    h('button', { class: 'watch-btn watch-team', type: 'button', onclick: () => this.onSpectate({ kind: 'team', team }) }, [
      h('span', { class: 'kbd', text: String(team + 1) }),
      this.watchTeamNames[team],
    ]),
  );
  private readonly watchCountdown = h('span', { class: 'watch-countdown' });
  private readonly watchTeams = h('div', { class: 'watch-teams hidden' }, [...this.watchTeamButtons, this.watchCountdown]);
  private readonly watchJoin = h('button', { class: 'watch-btn watch-join', type: 'button', title: 'Entrar na partida como jogador (J)', onclick: () => this.onSpectate({ kind: 'join' }) }, [h('span', { class: 'kbd', text: 'J' }), 'entrar no jogo']);
  private readonly watchRoundWait = h('div', { text: 'aguardando a próxima rodada' });
  private readonly watchHint = h('div', { class: 'watch-hint' });
  private readonly watchBadge = h('div', { class: 'watch-bar glass hidden' }, [
    h('div', { class: 'watch-row' }, [
      h('i', { class: 'watch-dot' }),
      h('span', { class: 'watch-who' }, [h('span', { class: 'label', text: 'assistindo' }), this.watchName]),
      h('button', { class: 'watch-btn', type: 'button', title: 'Jogador anterior (seta esquerda)', 'aria-label': 'jogador anterior', text: '‹', onclick: () => this.onSpectate({ kind: 'prev' }) }),
      h('button', { class: 'watch-btn', type: 'button', title: 'Próximo jogador (seta direita)', 'aria-label': 'próximo jogador', text: '›', onclick: () => this.onSpectate({ kind: 'next' }) }),
      h('button', { class: 'watch-btn watch-mode', type: 'button', title: 'Trocar a câmera (Espaço)', onclick: () => this.onSpectate({ kind: 'mode' }) }, [h('span', { class: 'kbd', text: 'Espaço' }), this.watchModeLabel]),
      this.watchTeams,
      this.watchJoin,
    ]),
    this.watchHint,
    this.watchRoundWait,
  ]);
  private readonly center = h('div', { class: 'center' });
  private readonly dropAlt = h('div', { class: 'alt', text: '' });
  private readonly dropHint = h('div', { class: 'hint' });
  private readonly drop = h('div', { class: 'drop-hud glass hidden' }, [
    h('div', { class: 'label', text: 'em queda livre' }),
    this.dropAlt,
    this.dropHint,
  ]);
  private readonly deathBy = h('div', { class: 'by' });
  private readonly deathMeta = h('div', { class: 'meta' });
  private readonly deathWatching = h('div', { class: 'meta hidden' });
  private readonly deathRespawn = h('div', { class: 'respawn' });
  private readonly deadcam = h('div', { class: 'deadcam-vignette' });
  private readonly skipHint = h('span');
  private readonly replay = h('span', { class: 'replay-tag hidden' }, [h('strong', { text: 'REPLAY' }), this.skipHint]);
  private readonly death = h('div', { class: 'death glass hidden' }, [
    h('div', { class: 'death-heading' }, [h('div', { class: 'label', text: 'eliminado' }), this.replay]),
    this.deathBy, this.deathMeta, this.deathWatching, this.deathRespawn,
  ]);
  private readonly markersEl = h('div', { class: 'markers' });
  private readonly markerPool: HTMLElement[] = [];
  readonly chat = h('div', { class: 'chat' });
  readonly chatInput = h('input', { class: 'chat-input hidden', maxlength: 100, placeholder: 'mensagem para todos…', autocomplete: 'off', spellcheck: 'false' });
  private readonly radioMenu = h('div', { class: 'radio-menu glass hidden' });
  private readonly sbBody = h('tbody');
  private readonly sbScore = h('th', { text: 'kills' });
  private readonly sbTitle = h('span', { class: 'label', text: '' });
  private readonly sbStrip = h('div', { class: 'sb-strip hidden' });
  private readonly sbTotals = h('div', { class: 'sb-totals' });
  private readonly sbFoot = h('div', { class: 'sb-foot' }, [this.sbStrip, this.sbTotals]);
  readonly scoreboard = h('div', { class: 'scoreboard glass hidden' }, [
    h('header', {}, [h('h2', { text: 'placar' }), this.sbTitle]),
    h('div', { class: 'sb-scroll' }, [h('table', {}, [
      h('thead', {}, [h('tr', {}, [
        h('th', { text: '#' }), h('th', { text: 'jogador' }), this.sbScore,
        ...['mortes', 'hs', 'ping'].map((t) => h('th', { text: t })),
      ])]),
      this.sbBody,
    ])]),
    this.sbFoot,
  ]);
  private readonly netstat = h('div', { class: 'netstat hidden' });
  private dmgTimers = new Map<HTMLElement, number>();
  private last = new Map<string, string>();

  setBindings(bindings: Bindings): void {
    const jump = actionBindingLabel(bindings, 'jump');
    this.skipHint.textContent = `${jump} pula · Shift+${jump} desliga nesta partida`;
    const movement = (['forward', 'left', 'back', 'right'] satisfies ActionId[])
      .map((id) => actionBindingLabel(bindings, id)).join(' · ');
    this.dropHint.replaceChildren(hintKey(movement), 'planar · ', hintKey(actionBindingLabel(bindings, 'crouch')), 'mergulhar');
  }

  constructor(parent: HTMLElement, bindings: Bindings) {
    this.setBindings(bindings);
    for (let i = 0; i < 4; i++) {
      const l = h('i');
      this.chLines.push(l);
      this.ch.append(l);
    }
    this.ch.append(h('i', { class: 'dot hidden' }));
    for (let i = 0; i < 4; i++) {
      const l = h('i');
      l.style.transform = `rotate(${45 + i * 90}deg)`;
      this.hitm.append(l);
    }
    this.root.append(
      this.underwater,
      this.vignette,
      this.protect,
      this.scope,
      this.deadcam,
      this.markersEl,
      h('div', { class: 'topbar' }, [this.leadersLeft, this.timer, this.leadersRight]),
      this.feed,
      this.flagStatus,
      this.leftStack,
      this.bombRole,
      this.bombStatus,
      this.bombCarry,
      this.lootHint,
      this.baseStatus,
      this.hazardLine,
      this.hazardMeters,
      this.objectiveLine,
      this.rewardNeedle,
      this.schedulerPanel,
      this.rewardChips,
      this.jamNotice,
      this.eventBanner,
      this.lunchBanner,
      this.modeBanner,
      this.carrapetaAura,
      this.carrapetaBanner,
      this.carrapetaStatus,
      this.lunchFollowers,
      this.plantBar,
      this.bombActivity,
      this.defuseCanvas,
      this.staminaBar,
      this.infectionBar,
      h('div', { class: 'vitals' }, [this.teamBadge, this.friendlyFireBadge, this.hp, this.harmBox, this.armor, this.stanceChip]),
      h('div', { class: 'ammo' }, [this.reloadBar, h('div', { class: 'main glass' }, [this.wBox, this.ammoCount]), this.slotsEl]),
      this.ch,
      this.hitm,
      this.dmgRing,
      this.center,
      this.watchBadge,
      this.drop,
      this.death,
      this.chat,
      this.radioMenu,
      this.scoreboard,
      this.netstat,
    );
    this.chat.append(this.chatInput);
    parent.append(this.root);
  }

  private set(key: string, v: string, apply: () => void): void {
    if (this.last.get(key) === v) return;
    this.last.set(key, v);
    apply();
  }

  /** Shows the round clock beside the total; null drops the `dual` layout, so the total stands alone (see `roundClockSeconds`). */
  setRoundTimer(seconds: number | null): void {
    if (seconds === this.roundSeconds) return;
    this.roundSeconds = seconds;
    this.timer.classList.toggle('dual', seconds !== null);
    if (seconds === null) return;
    this.roundTimer.textContent = formatCountdown(seconds);
    this.roundTimer.classList.toggle('urgent', seconds <= 10);
  }

  setTimer(text: string, sub: string, urgent: boolean): void {
    this.set('timer', `${text}|${sub}|${urgent}`, () => {
      this.timerT.textContent = text;
      this.timerS.textContent = sub;
      this.timer.classList.toggle('urgent', urgent);
    });
  }

  setLeaders(rows: LeaderRow[], me: LeaderRow | null, unit: string): void {
    const key = JSON.stringify([rows, me, unit]);
    this.set('leaders', key, () => {
      const card = (r: LeaderRow | null, rank: number) => {
        if (!r) return h('div', { class: 'leader glass empty' }, [h('div', { class: 'rank', style: `background:${RANK_COLORS[rank - 1] ?? '#444'}`, text: String(rank) }), h('div', { class: 'who' }, [h('div', { class: 'name', text: '—' }), h('div', { class: 'k', text: `0 ${unit}` })])]);
        return h('div', { class: `leader glass${r.me ? ' me' : ''}${r.fallen ? ' fallen' : ''}` }, [
          h('div', { class: 'rank', style: `background:${RANK_COLORS[r.rank - 1] ?? r.color}`, text: String(r.rank) }),
          h('div', { class: 'who' }, [h('div', { class: 'name', text: r.name }), h('div', { class: 'k', text: `${r.score} ${r.score === 1 ? unit.replace(/s$/, '') : unit}` })]),
        ]);
      };
      this.leadersLeft.replaceChildren(card(rows[0] ?? null, 1), card(rows[1] ?? null, 2));
      const right = [card(rows[2] ?? null, 3)];
      if (me && me.rank > 3) right.push(card(me, me.rank));
      this.leadersRight.replaceChildren(...right);
    });
  }

  /** Team scores share the same cards across team modes. */
  setTeams(scores: number[], limit: number, myTeam: number, sides: TeamPair, unit = 'kills'): void {
    this.set('leaders', JSON.stringify(['teams', scores, limit, myTeam, sides, unit]), () => {
      const card = (t: number) =>
        h('div', { class: `team-card glass${t === myTeam ? ' mine' : ''}`, style: `--team:${sides[t].color}` }, [
          h('div', { class: 'team-meta' }, [h('div', { class: 'team-name', text: sides[t].name }), h('div', { class: 'k', text: limit ? `meta ${limit} ${unit}` : t === myTeam ? 'seu time' : '' })]),
          h('div', { class: 'team-score', text: String(scores[t] ?? 0) }),
        ]);
      this.leadersLeft.replaceChildren(card(0));
      this.leadersRight.replaceChildren(card(1));
    });
  }

  /** Per-team status rows, plus the viewer's own backpack warnings (carrying, stolen, dropped), which the state decision in flags.ts builds. */
  setFlags(flags: (LunchRow | { team: number; text: string })[], alerts: readonly FlagAlert[], sides: TeamPair): void {
    this.set('flags', JSON.stringify([flags, alerts, sides]), () => {
      this.flagStatus.classList.toggle('hidden', !flags.length);
      this.flagAlertBox.classList.toggle('hidden', !alerts.length);
      this.flagAlertBox.replaceChildren(...alerts.map(alert => h('div', { class: 'flag-alert', 'data-kind': alert.kind }, [
        svg(ICONS.backpack),
        h('div', { class: 'flag-alert-text' }, [h('b', { text: alert.title }), h('span', { text: alert.detail })]),
      ])));
      this.flagStatus.replaceChildren(...flags.map(flag => {
        if (!('big' in flag)) {
          return h('span', { class: 'flag-chip', style: '--team:' + sides[flag.team].color }, [
            svg(ICONS.backpack),
            h('b', { text: sides[flag.team].name }),
            h('span', { text: flag.text }),
          ]);
        }
        const label = h('span', { text: sides[flag.team].name + ': ' + flag.text });
        return h('span', { class: 'lunch-row', style: 'color:' + sides[flag.team].color }, [
          ...(flag.tag ? [h('strong', { class: 'lunch-row-tag', text: flag.tag })] : []),
          label,
          h('b', { class: 'lunch-row-big', text: flag.big }),
          h('small', { text: flag.unit }),
        ]);
      }));
    });
  }

  /** Status line for the bug, the plant progress (0..1, negative hides the bar), the viewer's side and the warning for whoever carries the bug. */
  setBomb({ text, plant, role, blackFriday, carry, activity }: BombHud): void {
    const percent = Math.round(plant * 100);
    this.set('bomb-activity', JSON.stringify(activity && [activity.kind, activity.label, activity.color, Math.round(activity.progress * 100)]), () => {
      this.bombActivity.classList.toggle('hidden', activity === null);
      if (!activity) return;
      this.bombActivity.dataset.kind = activity.kind;
      this.bombActivity.style.setProperty('--actor', activity.color);
      this.activityLabel.textContent = activity.label;
      this.activityFill.style.width = Math.round(activity.progress * 100) + '%';
    });
    this.set('bomb-carry', JSON.stringify(carry), () => {
      this.bombCarry.classList.toggle('hidden', carry === null);
      if (carry) this.bombCarry.replaceChildren(svg(ICONS.target), h('b', { text: carry.title }), h('span', { text: carry.hint }));
    });
    this.set('bomb-role', JSON.stringify(role), () => {
      this.bombRole.classList.toggle('hidden', role === null);
      if (!role) return;
      this.bombRole.dataset.side = role.side;
      this.bombRole.classList.toggle('has-event', role.event !== undefined);
      this.bombRole.replaceChildren(
        svg(role.side === 'attack' ? ICONS.target : ICONS.shield), h('b', { text: role.label }), h('span', { text: role.goal }),
        ...(role.event === undefined ? [] : [h('i', { class: 'bomb-role-event', text: role.event })]),
      );
    });
    this.set('bomb', JSON.stringify([text, percent, blackFriday, activity !== null]), () => {
      this.bombStatus.classList.toggle('hidden', text === null);
      this.bombStatus.classList.toggle('black-friday', blackFriday);
      this.bombStatus.textContent = text ?? '';
      this.plantBar.classList.toggle('hidden', percent < 0 || activity !== null);
      this.plantFill.style.width = Math.max(0, percent) + '%';
    });
  }

  /** Full-size laptop shown to the player who is defusing, redrawn every frame. */
  setDefuse(scene: LaptopOverlayScene | null): void {
    this.set('defuse', String(scene !== null), () => this.defuseCanvas.classList.toggle('hidden', scene === null));
    if (scene) paintLaptopOverlay(this.defuseCanvas, scene);
  }

  setTeamBadge(team: number, sides: TeamPair): void {
    this.set('badge', JSON.stringify([team, sides]), () => {
      this.teamBadge.classList.toggle('hidden', team < 0);
      if (team < 0) return;
      this.teamBadge.textContent = sides[team].name;
      this.teamBadge.style.setProperty('--team', sides[team].color);
    });
  }

  setFriendlyFire(on: boolean): void {
    this.set('friendlyFire', String(on), () => {
      this.friendlyFireBadge.classList.toggle('hidden', !on);
    });
  }

  /** Spectator bar at the bottom of the screen; `undefined` hides it for players. */
  setSpectatorBar(bar: SpectatorBar | undefined): void {
    this.set('watch', JSON.stringify(bar ?? false), () => {
      this.watchBadge.classList.toggle('hidden', !bar);
      if (!bar) return;
      bar.sides.forEach((side, team) => {
        this.watchTeamButtons[team].style.setProperty('--team', side.color);
        this.watchTeamButtons[team].title = `Assistir ${side.name} (${team + 1})`;
        this.watchTeamNames[team].textContent = side.name;
      });
      this.watchJoin.classList.toggle('hidden', !bar.canJoin);
      this.watchRoundWait.classList.toggle('hidden', bar.canJoin);
      const choosing = bar.teams?.pickSecondsLeft != null;
      this.watchBadge.classList.toggle('idle', bar.target === null);
      this.watchBadge.dataset.mode = bar.mode;
      this.watchBadge.style.setProperty('--team', bar.target?.color ?? 'var(--muted)');
      this.watchName.textContent = bar.target ? bar.target.name : choosing ? 'escolha um time' : 'aguardando jogadores';
      this.watchModeLabel.textContent = CAMERA_MODE_LABEL[bar.mode];
      this.watchTeams.classList.toggle('hidden', bar.teams === null);
      if (bar.teams) {
        const { active, pickSecondsLeft: left } = bar.teams;
        this.watchTeamButtons.forEach((button, team) => button.setAttribute('aria-pressed', String(active === team)));
        this.watchCountdown.textContent = left === null ? '' : left > 0 ? `escolha em ${left} s` : 'o servidor escolhe…';
      }
      this.watchHint.replaceChildren(...spectatorHints(bar));
    });
  }

  /** `icon` is the weapon's silhouette; without one (no WebGL to bake it) the text tag stands in. */
  killfeed(killer: string, kc: string, victim: string, vc: string, weapon: string, icon: WeaponIcon | null, hs: boolean, involvement: FeedInvolvement): void {
    const el = h('div', { class: `kf glass${involvement ? ` mine-${involvement}` : ''}` }, [
      h('span', { style: `color:${kc}`, text: killer }),
      icon
        ? h('img', { class: 'w-icon', src: icon.src, alt: weapon, title: weapon, width: icon.width, height: icon.height, draggable: 'false' })
        : h('span', { class: 'w', text: weapon }),
      hs ? h('span', { class: 'hs', title: 'headshot', 'aria-label': 'headshot' }, [svg(ICONS.headshot)]) : null,
      h('span', { style: `color:${vc}`, text: victim }),
    ]);
    this.pushFeed(el);
  }

  /** A lava death has no killer: the victim, then the burn where the weapon goes. */
  lavaFeed(victim: string, vc: string, involvement: FeedInvolvement): void {
    const el = h('div', { class: `kf glass${involvement ? ` mine-${involvement}` : ''}` }, [
      h('span', { style: `color:${vc}`, text: victim }),
      h('span', { class: 'w', text: LAVA_FEED_VERB }),
    ]);
    this.pushFeed(el);
  }

  /** A death with no killer, by the base's own harm (`env` on the kill): the victim, then the cause where the weapon goes. */
  envFeed(victim: string, vc: string, cause: string, involvement: FeedInvolvement): void {
    const el = h('div', { class: `kf glass${involvement ? ` mine-${involvement}` : ''}` }, [
      h('span', { style: `color:${vc}`, text: victim }),
      h('span', { class: 'w', text: cause }),
    ]);
    this.pushFeed(el);
  }

  /** What hurt the viewer just now, beside the health bar: each kind of harm with its icon and word, in the order they hit. */
  setHarms(harms: readonly HarmShown[]): void {
    this.set('harms', harms.map((harm) => `${harm.icon}:${harm.word}`).join('|'), () => {
      this.harmBox.classList.toggle('hidden', harms.length === 0);
      for (const { tile } of this.harmTiles.values()) tile.classList.add('hidden');
      for (const harm of harms) {
        const { tile, word } = this.harmTile(harm.icon);
        word.textContent = harm.word;
        tile.classList.remove('hidden');
        this.harmBox.append(tile);
      }
    });
  }

  /** One harm's tile, built the first time that icon hurts the viewer and kept after. */
  private harmTile(icon: HarmIcon): { readonly tile: HTMLElement; readonly word: HTMLElement } {
    const found = this.harmTiles.get(icon);
    if (found) return found;
    const word = h('span', { class: 'w' });
    const tile = h('span', { class: `harm harm-${icon} hidden` }, [svg(harmIconSvg(icon)), word]);
    const made = { tile, word };
    this.harmTiles.set(icon, made);
    return made;
  }

  /** Big centred banner for the moment Black Friday switches on; it restarts its animation if it fires again. */
  announceBlackFriday(durationMs = BLACK_FRIDAY_BANNER_MS): void {
    this.offerEvent({ skin: 'black-friday', durationMs, nodes: [
      h('b', { text: 'BLACK FRIDAY' }),
      h('strong', { class: 'black-friday-off', text: `${BLACK_FRIDAY_DISCOUNT_PERCENT}% OFF` }),
      h('span', { text: BLACK_FRIDAY_PITCH }),
    ] });
  }

  /** The volcano in the big banner: the climb line and its countdown, the flood's seconds left, or the calm line after it. */
  announceEruption(banner: EruptionBanner, durationMs: number): void {
    this.offerEvent({ skin: 'eruption', durationMs, tone: banner.tone, compact: banner.compact, nodes: [
      h('b', { class: 'eruption-big', text: banner.title }),
      h('span', { class: 'eruption-sub', text: banner.subtitle }),
    ] });
  }

  /** The deathmatch lead in the big banner's lead skin: whose lead it is, what happened and the score it had at the time. */
  announceLead(banner: LeadBanner, durationMs = LEAD_BANNER_MS): void {
    this.offerEvent({ skin: 'lead', durationMs, tone: banner.tone, nodes: [
      h('small', { class: 'event-kicker', text: 'liderança' }),
      h('b', { class: 'lead-big', text: banner.big, style: banner.color ? `color:${banner.color}` : '' }),
      h('span', { class: 'lead-verb', text: banner.verb }),
      ...(banner.detail ? [h('span', { class: 'lead-detail', text: banner.detail })] : []),
      h('strong', { class: 'lead-score', text: banner.score }),
    ] });
  }

  /** The round's end in the big banner: which round it was, who won it and, for the viewer, whether it was theirs. */
  announceRound(banner: RoundBanner, durationMs = ROUND_BANNER_MS): void {
    this.offerEvent({ skin: 'round', durationMs, tone: banner.tone, nodes: [
      h('small', { class: 'event-kicker', text: 'fim de rodada' }),
      h('b', { class: 'round-big', text: banner.title, style: banner.color ? `color:${banner.color}` : '' }),
      h('span', { class: 'round-verb', text: banner.subtitle }),
    ] });
  }

  announceExpress(banner: { title: string; subtitle: string }): void {
    this.offerEvent({ skin: 'express', durationMs: EXPRESS_BANNER_MS, tone: 'gain', nodes: [
      h('b', { class: 'round-big', text: banner.title }),
      h('span', { class: 'round-verb', text: banner.subtitle }),
    ] });
  }

  private offerEvent(next: EventBanner): void {
    const before = this.eventSlot.shown;
    this.eventSlot = offerEventBanner(this.eventSlot, next);
    if (this.eventSlot.shown !== before) this.playEvent();
  }

  /** Shows the banner in the slot, restarting its animation and its own timer. */
  private playEvent(): void {
    clearTimeout(this.eventTimer);
    const shown = this.eventSlot.shown;
    this.eventBanner.classList.toggle('hidden', shown === null);
    this.root.classList.toggle('round-over', shown?.skin === 'round');
    if (!shown) return;
    this.eventBanner.dataset.skin = shown.skin;
    this.eventBanner.dataset.tone = shown.tone ?? '';
    this.eventBanner.classList.toggle('compact', shown.compact === true);
    this.eventBanner.replaceChildren(...shown.nodes);
    this.eventBanner.style.animation = 'none';
    void this.eventBanner.offsetWidth;
    this.eventBanner.style.animation = '';
    this.eventTimer = setTimeout(() => {
      this.eventSlot = finishEventBanner(this.eventSlot);
      this.playEvent();
    }, shown.durationMs);
  }

  /** Big centred banner at the start of a lunch round: the restaurant's logo and name, and the rush hour call when it is one. */
  announceLunch(logo: HTMLCanvasElement, restaurant: string, rush: { tag: string; pitch: string } | null, durationMs = LUNCH_BANNER_MS): void {
    clearTimeout(this.lunchBannerTimer);
    // A mode brief on screen steps aside and comes back whole when the lunch banner goes.
    if (this.shownBrief && !this.modeBanner.classList.contains('hidden')) {
      this.waitingBrief = this.shownBrief;
      clearTimeout(this.modeBannerTimer);
      this.modeBanner.classList.add('hidden');
    }
    logo.className = 'lunch-logo';
    const nodes: Node[] = [h('span', { class: 'lunch-kicker', text: 'destino do almoço' }), logo, h('b', { class: 'lunch-name', text: restaurant })];
    if (rush) nodes.push(h('strong', { class: 'lunch-rush', text: rush.tag }), h('span', { class: 'lunch-pitch', text: rush.pitch }));
    this.lunchBanner.replaceChildren(...nodes);
    this.lunchBanner.classList.toggle('rush', rush !== null);
    this.lunchBanner.classList.remove('hidden');
    this.lunchBanner.style.animation = 'none';
    void this.lunchBanner.offsetWidth;
    this.lunchBanner.style.animation = '';
    this.lunchBannerTimer = setTimeout(() => this.clearLunchBanner(), durationMs);
  }

  clearLunchBanner(): void {
    clearTimeout(this.lunchBannerTimer);
    this.lunchBanner.classList.add('hidden');
    const waiting = this.waitingBrief;
    this.waitingBrief = undefined;
    if (waiting) this.announceModeBrief(waiting);
  }

  /** The mode's explanation as the match starts, drawn like the Carrapeta banners. */
  announceModeBrief(brief: ModeBrief): void {
    if (!this.lunchBanner.classList.contains('hidden')) {
      this.waitingBrief = brief;
      return;
    }
    clearTimeout(this.modeBannerTimer);
    this.shownBrief = brief;
    this.modeBanner.replaceChildren(
      h('strong', { class: 'carrapeta-symbol', 'aria-hidden': 'true' }, [svg(ICONS[brief.icon])]),
      h('b', { class: 'lunch-name', text: brief.title }),
      h('span', { text: brief.text }),
    );
    this.modeBanner.style.setProperty('--carrapeta-banner-duration', `${MODE_BRIEF_MS}ms`);
    this.modeBanner.classList.add('hidden');
    void this.modeBanner.offsetWidth;
    this.modeBanner.classList.remove('hidden');
    this.modeBannerTimer = setTimeout(() => this.clearModeBrief(), MODE_BRIEF_MS);
  }

  /** A mode brief waits behind the lunch banner and has not been shown yet. */
  modeBriefQueued(): boolean {
    return this.waitingBrief !== undefined;
  }

  clearModeBrief(): void {
    this.waitingBrief = undefined;
    this.shownBrief = undefined;
    clearTimeout(this.modeBannerTimer);
    this.modeBanner.classList.add('hidden');
  }

  announceCarrapeta(kind: CarrapetaBanner): void {
    if (kind === 'take' && this.carrapetaBannerKind === 'on') {
      this.queuedCarrapetaTake = true;
      return;
    }
    if (kind === 'on' && this.carrapetaBannerKind === 'take') this.queuedCarrapetaTake = true;
    this.carrapetaBannerKind = kind;
    clearTimeout(this.carrapetaBannerTimer);
    this.carrapetaBanner.classList.add('hidden');
    const { icon, title, text, durationMs } = CARRAPETA_BANNERS[kind];
    this.carrapetaBanner.replaceChildren(
      h('strong', { class: 'carrapeta-symbol', 'aria-hidden': 'true' }, [svg(ICONS[icon])]),
      h('b', { class: 'lunch-name', text: title }),
      h('span', { text }),
    );
    this.carrapetaBanner.classList.toggle('rush', kind === 'on');
    this.carrapetaBanner.style.setProperty('--carrapeta-banner-duration', `${durationMs}ms`);
    void this.carrapetaBanner.offsetWidth;
    this.carrapetaBanner.classList.remove('hidden');
    this.carrapetaBannerTimer = setTimeout(() => {
      const queuedTake = this.queuedCarrapetaTake;
      this.clearCarrapetaBanner();
      if (queuedTake) this.announceCarrapeta('take');
    }, durationMs);
  }

  clearCarrapetaBanner(): void {
    clearTimeout(this.carrapetaBannerTimer);
    this.carrapetaBanner.classList.add('hidden');
    this.carrapetaBannerKind = undefined;
    this.queuedCarrapetaTake = false;
  }

  clearCarrapetaTake(): void {
    this.queuedCarrapetaTake = false;
    if (this.carrapetaBannerKind === 'take') this.clearCarrapetaBanner();
  }

  setCarrapetaStatus(text: string | null): void {
    this.set('carrapeta', text ?? '', () => {
      this.carrapetaStatus.classList.toggle('hidden', text === null);
      this.carrapetaStatus.textContent = text ? `${CARRAPETA_SYMBOL} ${text}` : '';
    });
  }

  /** The first-person screen-edge glow: gold while held, gold and red during Batata Quente. */
  setCarrapetaAura(active: boolean, frenzy: boolean): void {
    const mode = !active ? 'off' : frenzy ? 'frenzy' : 'gold';
    this.set('carrapeta-aura', mode, () => {
      this.carrapetaAura.classList.toggle('hidden', mode === 'off');
      this.carrapetaAura.classList.toggle('frenzy', mode === 'frenzy');
    });
  }

  /** The bag hint is redrawn only when its text changes, so a steady hint costs no DOM work. */
  /** The Entrega Expressa tag on the left, or null once the event is over. Built only when it changes. */
  setExpressTag(tag: ExpressTag | null): void {
    this.set('express-tag', JSON.stringify(tag), () => {
      this.expressTagBox.classList.toggle('hidden', tag === null);
      if (tag) this.expressTagBox.replaceChildren(h('b', { text: tag.title }), h('span', { text: tag.subtitle }));
    });
  }

  setLootHint(text: string | null): void {
    this.set('loot-hint', text ?? '', () => {
      this.lootHint.hidden = text === null;
      this.lootHint.textContent = text ?? '';
    });
  }

  /** Redrawn only when the text changes, like the bag hint. */
  setJamNotice(text: string | null): void {
    this.set('jam-notice', text ?? '', () => {
      this.jamNotice.hidden = text === null;
      this.jamNotice.textContent = text ?? '';
    });
  }

  /** The base's row: the cards in hand, each with its name and symbol, and the blackout countdown. Hidden with null. */
  /** A sealed room's countdown in one line, with the seconds before the doors lock or left inside. Null hides it. */
  setHazardLine(text: string | null): void {
    this.set('hazard-line', text ?? '', () => {
      this.hazardLine.hidden = text === null;
      this.hazardLine.textContent = text ?? '';
    });
  }

  setUnderwater(under: boolean): void {
    this.underwater.hidden = !under;
  }

  /** The viewer's own meters, each a label and a bar filled to its share; an empty list hides the row. */
  setHazardMeters(meters: readonly { readonly label: string; readonly share: number; readonly colour: string }[]): void {
    this.set('hazard-meters', JSON.stringify(meters), () => {
      this.hazardMeters.hidden = meters.length === 0;
      this.hazardMeters.replaceChildren(...meters.map((m) => h('div', { class: 'hz-meter' }, [
        h('span', { text: m.label }),
        h('div', { class: 'hz-bar' }, [h('i', { style: `width:${Math.round(m.share * 100)}%;background:${m.colour}` })]),
      ])));
    });
  }

  /** The survivor's objective line on the base. Null hides it. */
  setObjective(text: string | null): void {
    this.set('objective', text ?? '', () => {
      this.objectiveLine.hidden = text === null;
      this.objectiveLine.textContent = text ?? '';
    });
  }

  /** The needle bar for the one who plays the reactor's game; null hides it. The needle moves each frame as the phase blends. */
  setRewardNeedle(needle: RewardNeedleHud | null): void {
    this.set('reward-needle', JSON.stringify(needle), () => {
      this.rewardNeedle.hidden = needle === null;
      if (!needle) return;
      this.needleLabel.textContent = `Reator: acertos ${needle.hits}/${needle.needed}`;
      this.needleZone.style.left = `${Math.round(needle.green * 100)}%`;
      this.needleZone.style.width = `${Math.round(needle.zone * 100)}%`;
      this.needlePointer.style.left = `${Math.round(needle.at * 100)}%`;
    });
  }

  /** The Escalonador's panel for the one who plays it; null hides it. */
  setSchedulerPanel(game: SchedulerHud | null): void {
    this.set('scheduler', JSON.stringify(game), () => {
      this.schedulerPanel.hidden = game === null;
      if (!game) return;
      this.schedulerName.textContent = game.creature;
      this.schedulerCounts.textContent = `Escalonador: acertos ${game.hits}/${game.needed}, erros ${game.misses}/${game.allowed}`;
    });
  }

  /** How the Escalonador ended, in the big banner. */
  announceSandbox(banner: SandboxBanner, durationMs = SANDBOX_BANNER_MS): void {
    this.offerEvent({ skin: 'sandbox', durationMs, tone: banner.tone, nodes: [
      h('b', { class: 'round-big', text: banner.title }),
      h('span', { class: 'round-verb', text: banner.subtitle }),
    ] });
  }

  /** The viewer's reward chips, one text each; an empty list hides the row. */
  setRewardChips(chips: readonly string[]): void {
    this.set('reward-chips', JSON.stringify(chips), () => {
      this.rewardChips.hidden = chips.length === 0;
      this.rewardChips.replaceChildren(...chips.map((text) => h('span', { class: 'reward-chip', text })));
    });
  }

  setBaseStatus(view: BaseHud | null): void {
    this.set('base-status', JSON.stringify(view), () => {
      if (!view || (view.cards.length === 0 && view.blackout === null)) {
        this.baseStatus.hidden = true;
        return;
      }
      this.baseStatus.hidden = false;
      const blackout = view.blackout === null ? [] : [h('span', { class: 'base-blackout', text: view.blackout })];
      const cards = view.cards.map((card) => h('span', { class: 'base-card', style: `border-color: ${card.colour}`, text: `${card.symbol} ${card.name}` }));
      this.baseStatus.replaceChildren(...blackout, ...cards);
    });
  }

  /** The colleagues following this player; hidden at zero, so only a leader sees it. */
  setLunchFollowers(count: number, total: number, text: string): void {
    const key = `${count}/${total}`;
    if (this.lunchFollowersText === key) return;
    this.lunchFollowersText = key;
    this.lunchFollowers.classList.toggle('hidden', count === 0);
    if (count === 0) return;
    const dots = Array.from({ length: total }, (_, i) => h('i', { class: i < count ? 'on' : '' }));
    this.lunchFollowers.replaceChildren(...dots, h('span', { text }));
  }

  /** The ZPC chip in a match with the economy: hidden with null. It is built on the first show, so other modes build nothing. */
  setEconomy(view: EconomyHud | null): void {
    if (view === null) {
      if (this.economy && !this.economy.root.hidden) this.economy.root.hidden = true;
      return;
    }
    const chip = this.economyChip();
    chip.root.hidden = false;
    const balance = formatZpc(view.balance);
    const quote = formatZpc(view.quote);
    this.set('zpc-balance', balance, () => { chip.balance.textContent = balance; });
    this.set('zpc-quote', quote, () => { chip.quote.textContent = quote; });
    this.set('zpc-hint', view.hint ?? '', () => {
      chip.hint.hidden = view.hint === null;
      chip.hint.textContent = view.hint;
    });
    this.drawQuotes(chip, view.series);
  }

  private economyChip(): EconomyChip {
    if (this.economy) return this.economy;
    const balance = h('b');
    const quote = h('span');
    const canvas = h('canvas', { class: 'zpc-chart', width: ZPC_CHART_WIDTH, height: ZPC_CHART_HEIGHT, 'aria-hidden': 'true' });
    const coin = h('div', { class: 'zpc-chip glass', role: 'status' }, [
      h('img', { class: 'zpc-coin', src: BRAND.zupoCoin, alt: '' }),
      h('div', { class: 'zpc-text' }, [balance, h('small', {}, ['cotação ', quote])]),
      canvas,
    ]);
    const hint = h('div', { class: 'zpc-buy-hint glass', hidden: true });
    const root = h('div', { class: 'zpc-hud' }, [coin, hint]);
    this.root.append(root);
    this.economy = { root, balance, quote, hint, chart: canvas.getContext('2d') };
    return this.economy;
  }

  private drawQuotes(chip: EconomyChip, series: readonly number[]): void {
    const ctx = chip.chart;
    if (!ctx) return;
    ctx.clearRect(0, 0, ZPC_CHART_WIDTH, ZPC_CHART_HEIGHT);
    const points = sparkPoints(series, ZPC_CHART_WIDTH, ZPC_CHART_HEIGHT);
    if (points.length === 0) return;
    ctx.strokeStyle = ZPC_TREND_COLOR[quoteTrend(series)];
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  }

  /** Drops one skin from the slot, shown or waiting (its event ended, or the match changed). */
  clearEventBanner(skin: EventSkin): void {
    const before = this.eventSlot.shown;
    this.eventSlot = dropEventBanner(this.eventSlot, skin);
    if (this.eventSlot.shown !== before) this.playEvent();
  }

  info(text: string, color?: string): void {
    this.pushFeed(h('div', { class: 'kf glass info', text, style: color ? `color:${color}` : '' }));
  }

  private pushFeed(el: HTMLElement): void {
    this.feed.append(el);
    while (this.feed.children.length > 6) this.feed.firstElementChild?.remove();
    setTimeout(() => el.remove(), 6500);
  }

  /**
   * Standing, crouched or lying down: the icon follows the local player and is only redrawn when the stance changes.
   * A dead player shows standing, the stance the next spawn starts in, instead of the pose they died in.
   */
  setStance(stance: Stance, alive = true, lean = 0): void {
    const shown = alive ? stance : STANCE.STAND;
    const { degrees, arrow } = leanTilt(alive ? lean : 0);
    if (this.stance === shown && this.stanceTilt === degrees) return;
    const view = STANCE_VIEWS[shown];
    if (this.stance !== shown) {
      this.stance = shown;
      this.stanceIcon.replaceChildren(svg(ICONS[view.icon]));
      this.stanceChip.classList.toggle('lowered', shown !== STANCE.STAND);
    }
    this.stanceTilt = degrees;
    this.stanceIcon.style.transform = degrees === 0 ? '' : `rotate(${degrees}deg)`;
    this.stanceName.textContent = arrow === '' ? view.label : `${view.label} ${arrow}`;
    this.stanceChip.setAttribute('aria-label', `postura: ${view.label}${arrow === '' ? '' : arrow === '‹' ? ', inclinado à esquerda' : ', inclinado à direita'}`);
  }

  setStamina(fraction: number, visible: boolean, winded: boolean): void {
    const percent = Math.round(fraction * 100);
    if (this.staminaPercent !== percent) {
      this.staminaPercent = percent;
      this.staminaFill.style.transform = `scaleX(${percent / 100})`;
      this.staminaPct.textContent = `${percent}%`;
      this.staminaBar.setAttribute('aria-valuenow', String(percent));
    }
    if (this.staminaVisible !== visible) {
      this.staminaVisible = visible;
      this.staminaBar.classList.toggle('active', visible);
      this.staminaBar.setAttribute('aria-hidden', String(!visible));
    }
    const level = staminaLevel(fraction, winded);
    if (this.staminaLevel !== level) {
      this.staminaBar.classList.replace(`level-${this.staminaLevel}`, `level-${level}`);
      this.staminaLevel = level;
    }
  }

  /**
   * The viewer's own infection under the crosshair: hidden while clean, filling with each claw, then red through the
   * cough and the fall. Text and CSS only, so it costs nothing on the performance tier.
   */
  setInfection(view: InfectionHud | null): void {
    this.set('infection', JSON.stringify(view), () => {
      this.infectionBar.classList.toggle('active', view !== null);
      this.infectionBar.setAttribute('aria-hidden', String(view === null));
      if (!view) return;
      this.infectionBar.className = `infection active stage-${view.stage}`;
      this.infectionBar.setAttribute('aria-valuenow', String(Math.round(view.percent)));
      this.infectionFill.style.transform = `scaleX(${view.percent / 100})`;
      this.infectionLabel.textContent = view.label;
    });
  }

  /** The siren's caption: the one big banner in its alarm skin, red and loud, for as long as the siren runs. */
  announceAlarm(title: string, caption: string, durationMs: number): void {
    this.offerEvent({ skin: 'alarm', durationMs, nodes: [
      h('b', { class: 'alarm-big', text: title }),
      h('span', { class: 'alarm-caption', text: caption }),
    ] });
  }

  setVitals(hp: number, armor: number): void {
    this.set('vitals', `${hp}|${armor}`, () => {
      this.hpV.textContent = String(hp);
      this.hpBar.style.width = `${Math.min(100, hp)}%`;
      this.hp.classList.toggle('low', hp <= 25);
      this.arV.textContent = String(armor);
      this.arBar.style.width = `${Math.min(100, armor)}%`;
      this.armor.classList.toggle('hidden', armor <= 0);
      this.vignette.style.opacity = hp <= 25 ? '0.7' : '0';
    });
  }

  setWeapon(name: string, tag: string, mag: number, reserve: number | '∞', legendary: boolean, noAmmo: boolean, slots: { key: string; label: string; active: boolean }[], capacity: number | null = null): void {
    this.set('weapon', JSON.stringify([name, mag, reserve, slots, capacity]), () => {
      this.wName.textContent = name;
      this.wTag.textContent = legendary ? 'LENDÁRIA' : tag;
      this.wBox.classList.toggle('legendary', legendary);
      if (noAmmo) this.ammoCount.replaceChildren('∞');
      else this.ammoCount.replaceChildren(String(mag), h('small', { text: ` / ${reserve}` }));
      if (capacity !== null) this.ammoCount.append(h('small', { class: 'ammo-capacity', text: `pente máx. ${capacity}` }));
      this.ammoCount.classList.toggle('empty', !noAmmo && mag === 0);
      // A slot with no label reads empty: the survivor's primary slot while the hammer is the only weapon.
      this.slotsEl.replaceChildren(...slots.map((s) => h('div', {
        class: `slot glass${s.active ? ' active' : ''}${s.label ? '' : ' empty'}`,
        text: s.label ? `${s.key} ${s.label}` : s.key,
      })));
    });
  }

  setReload(frac: number): void {
    const show = frac >= 0;
    this.reloadBar.classList.toggle('hidden', !show);
    if (show) this.reloadI.style.width = `${Math.round(frac * 100)}%`;
  }

  setCrosshair(gapPx: number, sizePx: number, color: string, visible: boolean): void {
    const g = Math.round(gapPx);
    const size = Math.round(sizePx);
    this.set('ch', `${g}|${size}|${color}|${visible}`, () => {
      this.ch.style.display = visible ? '' : 'none';
      this.ch.style.setProperty('--ch-color', color);
      const t = 2;
      const [up, down, left, right] = this.chLines;
      Object.assign(up.style, { width: `${t}px`, height: `${size}px`, left: `${-t / 2}px`, top: `${-g - size}px` });
      Object.assign(down.style, { width: `${t}px`, height: `${size}px`, left: `${-t / 2}px`, top: `${g}px` });
      Object.assign(left.style, { width: `${size}px`, height: `${t}px`, top: `${-t / 2}px`, left: `${-g - size}px` });
      Object.assign(right.style, { width: `${size}px`, height: `${t}px`, top: `${-t / 2}px`, left: `${g}px` });
    });
  }

  hit(kind: 'body' | 'head' | 'kill'): void {
    this.hitm.className = `hitmarker ${kind}`;
    void this.hitm.offsetWidth;
    this.hitm.classList.add('show');
  }

  damage(angle: number): void {
    const el = h('i');
    el.style.transform = `rotate(${angle}rad)`;
    el.style.opacity = '1';
    this.dmgRing.append(el);
    requestAnimationFrame(() => {
      setTimeout(() => (el.style.opacity = '0'), 350);
    });
    setTimeout(() => el.remove(), 1100);
    this.vignette.style.opacity = '0.8';
    const prev = this.dmgTimers.get(this.vignette);
    if (prev) clearTimeout(prev);
    this.dmgTimers.set(
      this.vignette,
      window.setTimeout(() => {
        this.last.delete('vitals');
        this.vignette.style.opacity = '0';
      }, 180),
    );
  }

  setProtect(on: boolean): void {
    this.protect.style.opacity = on ? '1' : '0';
  }

  setScope(overlay: ScopeOverlay): void {
    this.scope.classList.toggle('on', overlay !== 'none');
  }

  announce(text: string, sub?: string, white = false): void {
    const nodes: Node[] = [h('div', { class: `announce${white ? ' white' : ''}`, text })];
    if (sub) nodes.push(h('div', { class: 'announce-sub glass', text: sub }));
    this.center.replaceChildren(...nodes);
  }

  setDrop(alt: number | null): void {
    this.drop.classList.toggle('hidden', alt === null);
    if (alt !== null) this.dropAlt.textContent = `${Math.max(0, Math.round(alt * 0.0254))} m`;
  }

  setDeathCamera(vignette: boolean, playing: boolean): void {
    this.deadcam.classList.toggle('on', vignette);
    this.replay.classList.toggle('hidden', !playing);
    this.death.classList.toggle('replaying', playing);
  }

  /** Fades the "eliminado" banner out (the box stays in the tree, so the next death shows it again). */
  setDeathFaded(faded: boolean): void {
    this.death.classList.toggle('faded', faded);
  }

  setDeath(info: DeathInfo | null): void {
    this.death.classList.toggle('hidden', !info);
    this.death.classList.remove('faded');
    this.deathWatching.classList.add('hidden');
    this.deathWatching.textContent = '';
    if (!info) return;
    if ('lava' in info) {
      this.deathBy.replaceChildren(LAVA_DEATH_BY);
      this.deathMeta.textContent = '';
      return;
    }
    this.deathBy.replaceChildren('por ', h('span', { style: `color:${info.color}`, text: info.killer }));
    this.deathMeta.textContent = `${info.weapon}${info.hs ? ' · headshot' : ''}`;
  }

  setRespawn(text: string, followed: string | null): void {
    this.deathRespawn.textContent = text;
    this.deathWatching.classList.toggle('hidden', followed === null);
    const watching = followed === null ? '' : `assistindo ${followed} · clique para trocar`;
    if (this.deathWatching.textContent !== watching) this.deathWatching.textContent = watching;
  }

  /** Paints the markers in the map's accent (`MapTheme.accent`); a map without one keeps the lime of `styles.css`. */
  setMarkerAccent(accent: string | undefined): void {
    if (accent === undefined) {
      for (const prop of MARKER_LOOK_PROPERTIES) this.markersEl.style.removeProperty(prop);
      return;
    }
    const { ink, glow } = markerLook(accent);
    this.markersEl.style.setProperty('--marker-accent', accent);
    this.markersEl.style.setProperty('--marker-ink', ink);
    this.markersEl.style.setProperty('--marker-glow', glow);
  }

  setMarkers(list: Marker[]): void {
    while (this.markerPool.length < list.length) {
      const el = h('div', { class: 'marker' }, [h('div', { class: 'icon', text: '★' }), h('span'), h('span')]);
      this.markerPool.push(el);
      this.markersEl.append(el);
    }
    this.markerPool.forEach((el, i) => {
      const m = list[i];
      el.classList.toggle('hidden', !m);
      if (!m) return;
      el.style.left = `${m.x}px`;
      el.style.top = `${m.y}px`;
      el.classList.toggle('offscreen', m.offscreen);
      el.style.opacity = String(m.fade);
      el.classList.toggle('sensed', m.sensed === true);
      const [icon, a, b] = el.children;
      icon.textContent = m.sensed ? '♥' : '★';
      a.textContent = m.label;
      b.textContent = `${Math.round(m.dist * 0.0254)} m`;
    });
  }

  chatLine(name: string, color: string, text: string): void {
    const line = h('div', { class: 'chat-line' }, [h('b', { style: `color:${color}`, text: name }), text]);
    this.chat.insertBefore(line, this.chatInput);
    const lines = this.chat.querySelectorAll('.chat-line');
    if (lines.length > 7) lines[0].remove();
  }

  /** A radio line in the chat column, tagged and tinted with the sender's team colour. */
  radioLine(name: string, color: string, text: string): void {
    const line = h('div', { class: 'chat-line radio' }, [h('b', { style: `color:${color}`, text: `(RÁDIO) ${name}:` }), text]);
    this.chat.insertBefore(line, this.chatInput);
    const lines = this.chat.querySelectorAll('.chat-line');
    if (lines.length > 7) lines[0].remove();
  }

  /** The numbered radio menu on the left, or hidden when `menu` is null. */
  showRadioMenu(menu: RadioMenu | null): void {
    this.radioMenu.classList.toggle('hidden', !menu);
    if (!menu) return;
    const rows = menu.lines.map((line, i) =>
      h('div', { class: 'radio-row' }, [h('span', { class: 'kbd', text: String(i + 1) }), h('span', { text: line.text })]),
    );
    this.radioMenu.replaceChildren(
      h('div', { class: 'label', text: `rádio · ${menu.label}` }),
      ...rows,
      h('div', { class: 'radio-row radio-close' }, [h('span', { class: 'kbd', text: '0' }), h('span', { text: 'fechar' })]),
    );
  }

  openChat(open: boolean): void {
    this.chat.classList.toggle('open', open);
    this.chatInput.classList.toggle('hidden', !open);
    if (open) {
      this.chatInput.value = '';
      this.chatInput.focus();
    } else this.chatInput.blur();
  }

  showScoreboard(show: boolean, rows: ScoreRow[], title: string, teams: number[] | null, sides: TeamPair, unit = 'kills', spectators: readonly SpectatorRow[] = []): void {
    this.scoreboard.classList.toggle('hidden', !show);
    if (!show) return;
    // The board's inner width decides whether the strip carries the names; it is in the key, so a resize redraws.
    const strip = spectatorStrip(spectators.length, spectators.length > 0 ? this.sbFoot.clientWidth : 0);
    this.set('sb', JSON.stringify([rows, title, teams, sides, unit, spectators, strip]), () => {
      this.sbTitle.textContent = title;
      this.sbScore.textContent = teams ? 'kills' : unit;
      const line = (r: ScoreRow, i: number) =>
        h('tr', { class: [r.me ? 'me' : '', r.fallen ? 'fallen' : ''].join(' ').trim() }, [
          h('td', { text: String(i + 1) }),
          h('td', {}, [h('span', { class: 'pdot', style: `background:${r.color}` }), zombieName(r.name, r.zombie === true)]),
          h('td', { text: String(r.points ?? r.kills) }),
          h('td', { text: String(r.deaths) }),
          h('td', { text: String(r.hs) }),
          h('td', { class: r.bot ? 'bot-tag' : '', text: r.bot ? 'bot' : String(r.ping) }),
        ]);
      const out: HTMLElement[] = [];
      if (teams) {
        for (const t of [0, 1]) {
          const mine = rows.filter((r) => r.team === t);
          out.push(
            h('tr', { class: 'team-row', style: `--team:${sides[t].color}` }, [
              h('td', { colspan: 6 }, [h('span', { class: 'team-name', text: sides[t].name }), h('span', { class: 'team-total', text: `${teams[t] ?? 0} ${unit} · ${mine.length} jogador${mine.length === 1 ? '' : 'es'}` })]),
            ]),
            ...mine.map(line),
          );
        }
      } else out.push(...rows.map(line));
      if (strip.show && !strip.names) out.push(...spectatorLines(spectators, teams !== null, sides));
      this.sbBody.replaceChildren(...out);
      this.sbStrip.classList.toggle('hidden', !strip.show);
      this.sbStrip.classList.toggle('names', strip.names);
      this.sbStrip.replaceChildren(...spectatorChips(spectators, strip.show, strip.names, teams !== null, sides));
      this.sbTotals.textContent = totalsLabel(boardTotals(rows, spectators.length));
    });
  }

  setNetstat(text: string | null): void {
    this.netstat.classList.toggle('hidden', text === null);
    if (text !== null) this.netstat.textContent = text;
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }
}

/** The Tab board's spectator section: a heading with the count, then one row per spectator with the side it watches. */
const spectatorLines = (spectators: readonly SpectatorRow[], teamMode: boolean, sides: TeamPair): HTMLElement[] => [
  h('tr', { class: 'team-row', style: '--team:var(--muted)' }, [
    h('td', { colspan: 6 }, [h('span', { class: 'team-name', text: 'espectadores' }), h('span', { class: 'team-total', text: String(spectators.length) })]),
  ]),
  ...spectators.map((s) => h('tr', { class: s.me ? 'me spectator' : 'spectator' }, [
    h('td', { text: '' }),
    h('td', {}, [h('span', { class: 'spectator-name', text: s.name })]),
    h('td', { class: 'spectator-watch', colspan: 4, text: watchingLabel(s.watching, teamMode, (t) => sides[t].name) }),
  ])),
];

/** The Tab board's spectator strip: the count, then one icon per spectator tinted by the side it watches, with its name when the strip carries names. */
const spectatorChips = (spectators: readonly SpectatorRow[], show: boolean, names: boolean, teamMode: boolean, sides: TeamPair): HTMLElement[] => {
  if (!show) return [];
  return [
    h('b', { class: 'sb-strip-count', text: String(spectators.length) }),
    ...spectators.map((s) => {
      const title = `${s.me ? 'você · ' : ''}${s.name} · ${watchingLabel(s.watching, teamMode, (t) => sides[t].name)}`;
      return h('span', { class: s.me ? 'spectator-chip me' : 'spectator-chip', style: `--team:${watchTint(s.watching, sides)}`, title }, [
        svg(ICONS.spectator),
        names ? h('span', { class: 'spectator-chip-name', text: s.name }) : null,
      ]);
    }),
  ];
};

const hintKey = (text: string): HTMLElement => h('span', { class: 'kbd', text });

function spectatorEscapeHint(bar: SpectatorBar): string {
  return bar.canJoin ? 'Esc solta o mouse' : 'Esc abre o menu';
}

/** Key hints under the spectator bar; they depend on the camera mode. */
function spectatorHints(bar: SpectatorBar): (Node | string)[] {
  if (bar.mode === 'free') {
    return [hintKey('WASD'), 'voar', hintKey('Shift'), 'rápido', hintKey('E'), hintKey('Q'), 'subir e descer', bar.pointerLocked ? spectatorEscapeHint(bar) : 'clique para travar o mouse'];
  }
  if (bar.mode === 'orbit' && !bar.pointerLocked) return ['clique para girar com o mouse', hintKey('→'), 'próximo', hintKey('←'), 'anterior'];
  if (bar.mode === 'orbit') return ['mouse gira', 'clique ou', hintKey('→'), 'próximo', hintKey('←'), 'anterior', spectatorEscapeHint(bar)];
  return ['clique ou', hintKey('→'), 'próximo', hintKey('←'), 'anterior', ...(bar.teams ? [hintKey('1'), hintKey('2'), 'time'] : [])];
}
