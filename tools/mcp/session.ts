import { perceive } from './perception.ts';
import {
  hasPlayerPoints, isTeamMode,
  CollisionWorld,
  HEARING_REF_UNITS,
  shotGain,
  anglesToward,
  dirFromAngles,
  eyeHeight,
  surfaceOf,
  getMap,
  PROTOCOL_VERSION,
  RF_DROP,
  radioLine,
  KICK_CLOSE_CODE,
  type KickReason,
  STAMINA_MAX,
  STANCE,
  STAND_HEIGHT,
  TICK_MS,
  encodeCmd,
  type ServerMsg,
  type GameEvent, type HazardEvent,
  type ClientMsg,
  weaponDef,
  canRaiseShieldWith,
  holdsShield,
  weaponSlot,
  cycleWeaponSlot,
  type WeaponCycleDirection,
  type PlayerState,
  type WeaponId,
  type BuyItem,
  LUNCH_COLLEAGUES,
  LUNCH_USE_RADIUS_UNITS,
  LOOT_USE_WINDOW_MS,
  inLootReach,
  isEliminationMode,
  inFootprint,
  ZOMBIE_TEAM,
} from '../../shared/src/index.ts';
import type { OutfitId } from '../../shared/src/index.ts';
import { NavGrid, type NavNode } from '../../server/src/nav.ts';
import { ActionOverlay, scopeRequestOn, weaponSlots, WEAPON_SLOT_REQUEST, type ActionEcho, type LeanSide, type WeaponSlot } from './actions.ts';
import { Pilot, type Intent } from './pilot.ts';
import { silent, type Log } from './log.ts';
import { timedPressFor } from './rewards.ts';
import { nearestBaseUse, type BaseUse } from './base.ts';
import { welcome, decodeSnapshot, renderView, bombProp, lunchColleagues, type ViewSound, type WorldView } from './view.ts';
/** Heard sounds waiting for the next read; older ones are dropped, as events are. */
/** A move_to height may be this far from the floor the grid has at that spot before it counts as a wrong floor (units). */
export const MOVE_TO_FLOOR_SLACK_UNITS = 48;
/** Floors listed in a refusal beyond the walkable ones, which are never dropped. */
const MOVE_TO_FLOORS_LISTED = 8;
/** How far a move_to target inside solid geometry may be moved to the nearest standable spot (units, a tuning value; a nav cell is 48). */
export const MOVE_TO_SNAP_RADIUS_UNITS = 160;
/** Where a move_to target can end up, judged once for the call itself and for every floor a refusal lists. */
type MoveToVerdict =
  | { kind: 'ok'; end: NavNode; shaft?: ShaftMove }
  | { kind: 'no-start' }
  | { kind: 'no-ground' }
  | { kind: 'trapped'; trappedAtY: number }
  | { kind: 'no-path'; end: NavNode; shaft?: ShaftMove }
  | { kind: 'wrong-floor'; end: NavNode; shaft?: ShaftMove }
  | { kind: 'solid'; end: NavNode; shaft?: ShaftMove };
/** The lift shaft rule replaced the node: `end` is the doorway of the floor, and the target point is its x,z. */
interface ShaftMove {
  requestedInShaft: boolean;
}
const reachCache = new WeakMap<NavGrid, Map<number, Set<number>>>();
/** Ids of the nodes walkable from `start`. The grid never changes, so one search serves every call from that node. */
function reachableIds(nav: NavGrid, start: NavNode): ReadonlySet<number> {
  let perStart = reachCache.get(nav);
  if (!perStart) reachCache.set(nav, (perStart = new Map()));
  let ids = perStart.get(start.id);
  if (!ids) {
    if (perStart.size >= 32) perStart.delete(perStart.keys().next().value!);
    perStart.set(start.id, (ids = new Set(nav.reachableFrom(start).map((n) => n.id))));
  }
  return ids;
}
/** A verdict that accepts the goal: the node the walker stands on. */
type OkVerdict = Extract<MoveToVerdict, { kind: 'ok' }>;
/**
 * The one acceptance rule of move_to, in the order the call checks it: ground within 72 units (`NavGrid.standTarget`, which
 * also moves a point in or beside a lift shaft to the floor's doorway, since the cab would carry anyone in the shaft away),
 * a path from `start`, the asked floor (when `y` was given) and a hull that fits at the point the walker will stand on.
 * The floor list of a refusal runs it per floor, so a floor it labels walkable is accepted when asked for with that `y`.
 */
export function judgeMoveTo(nav: NavGrid, world: CollisionWorld, start: NavNode | null, x: number, z: number, floorY: number, askedY: number | undefined): MoveToVerdict {
  if (!start) return { kind: 'no-start' };
  const stand = nav.standTarget(x, floorY, z);
  if (!stand) return { kind: 'no-ground' };
  if (!stand.node) return { kind: 'trapped', trappedAtY: stand.trappedAtY };
  const end = stand.node;
  const shaft = stand.moved ? { shaft: { requestedInShaft: stand.requestedInShaft } } : {};
  if (!reachableIds(nav, start).has(end.id)) return { kind: 'no-path', end, ...shaft };
  if (askedY !== undefined && Math.abs(end.y - askedY) > MOVE_TO_FLOOR_SLACK_UNITS) return { kind: 'wrong-floor', end, ...shaft };
  // a lift doorway is only shut for now: the target is judged with the doors open, like the grid
  const [px, pz] = stand.moved ? [end.x, end.z] : [x, z];
  if (world.withDoorsOpen(() => world.hullOverlaps(px, end.y + 0.1, pz, STAND_HEIGHT))) return { kind: 'solid', end, ...shaft };
  return { kind: 'ok', end, ...shaft };
}
/**
 * Without y, a goal the agent's own floor cannot reach may stand on another floor of the same x,z. Those floors are
 * tried nearest to the agent's height first (ties to the lower) and the first that judges ok is the answer.
 */
export function judgeOtherFloors(nav: NavGrid, world: CollisionWorld, start: NavNode, x: number, z: number, fromY: number): OkVerdict | undefined {
  const floors = nav.floorsAt(x, z).filter((y) => y !== fromY).toSorted((a, b) => Math.abs(a - fromY) - Math.abs(b - fromY) || a - b);
  for (const y of floors) {
    const verdict = judgeMoveTo(nav, world, start, x, z, y, y);
    if (verdict.kind === 'ok') return verdict;
  }
  return undefined;
}
/** A standable node a move_to target was moved to, and how far (horizontally, units) it lies from the asked x,z. */
export interface MoveToSnap {
  node: NavNode;
  offsetUnits: number;
}
/**
 * The nearest spot move_to can send a target that lies inside solid geometry: a node walkable from `start`, within
 * MOVE_TO_SNAP_RADIUS_UNITS of x,z, on the asked floor when `askedY` is given and outside every lift shaft (the cab would
 * carry the player off) and with room for a standing hull in the world as it is now (every node has it among the map's own
 * solids, pinned in session.test.ts, but not among a bug's desk or crate), so the snapped spot is accepted by the same rule as a plain call. Cost is the horizontal distance plus the height gap to `floorY`,
 * so a platform a step above beats the ground a long way off; ties go to the smaller height gap, then the lower id.
 */
export function snapToStandable(nav: NavGrid, world: Pick<CollisionWorld, 'map' | 'withDoorsOpen' | 'hullOverlaps'>, start: NavNode, x: number, z: number, floorY: number, askedY: number | undefined): MoveToSnap | null {
  const reach = reachableIds(nav, start);
  let best: { node: NavNode; cost: number; gap: number; horizontal: number } | null = null;
  for (const node of nav.nodes) {
    const horizontal = Math.hypot(node.x - x, node.z - z);
    if (horizontal > MOVE_TO_SNAP_RADIUS_UNITS || !reach.has(node.id)) continue;
    if (askedY !== undefined && Math.abs(node.y - askedY) > MOVE_TO_FLOOR_SLACK_UNITS) continue;
    if (world.map.lifts.some((lift) => inFootprint(lift, node.x, node.z))) continue;
    // the grid knows only the map's own solids: a planted bug's desk or a crate stand is added to the world later
    if (world.withDoorsOpen(() => world.hullOverlaps(node.x, node.y + 0.1, node.z, STAND_HEIGHT))) continue;
    const gap = Math.abs(node.y - floorY);
    const cost = horizontal + gap;
    if (!best || cost < best.cost || (cost === best.cost && (gap < best.gap || (gap === best.gap && node.id < best.node.id)))) best = { node, cost, gap, horizontal };
  }
  return best && { node: best.node, offsetUnits: Math.round(best.horizontal) };
}
/** Whether a refused target is refused because its spot is inside solid geometry: the same test for the snap and the "solid" refusal. */
export function targetIsSolid(world: CollisionWorld, verdict: MoveToVerdict, x: number, z: number, floorY: number): boolean {
  if (verdict.kind === 'solid') return true;
  return (verdict.kind === 'no-ground' || verdict.kind === 'no-path') && world.withDoorsOpen(() => world.hullOverlaps(x, floorY + 0.1, z, STAND_HEIGHT));
}
/**
 * The floors near x,z that move_to can be asked for with `y`, as "[y=96 walkable from here; y=208 not reachable on foot from
 * here]", lowest first. A floor the call would refuse for another reason (the grid has another height there, or it is solid)
 * is left out. Past the cap the named floors of the map come after the walkable ones, which are always listed.
 */
export function floorsNear(nav: NavGrid, world: CollisionWorld, start: NavNode | null, x: number, z: number): string {
  const seen = new Map<number, { y: number; walkable: boolean; gap: number }>();
  for (const y of nav.floorsAt(x, z)) {
    const v = judgeMoveTo(nav, world, start, x, z, y, y);
    if (v.kind !== 'ok' && v.kind !== 'no-path') continue;
    const gap = Math.abs(v.end.y - y);
    const known = seen.get(v.end.id);
    if (!known || gap < known.gap) seen.set(v.end.id, { y, walkable: v.kind === 'ok', gap });
  }
  const named = world.map.floors.map((f) => f.y);
  const isNamed = (y: number) => named.some((n) => Math.abs(n - y) <= MOVE_TO_FLOOR_SLACK_UNITS);
  const rows = [...seen.values()];
  const rest = rows.filter((r) => !r.walkable).toSorted((a, c) => Number(isNamed(c.y)) - Number(isNamed(a.y)) || a.y - c.y);
  const listed = [...rows.filter((r) => r.walkable), ...rest.slice(0, Math.max(0, MOVE_TO_FLOORS_LISTED - rows.filter((r) => r.walkable).length))];
  if (!listed.length) return '';
  return `[${listed.toSorted((a, c) => a.y - c.y).map((r) => `y=${r.y} ${r.walkable ? 'walkable from here' : 'not reachable on foot from here'}`).join('; ')}]`;
}
const MAX_SOUNDS = 48;
const MAX_IMPACTS_PER_SHOT = 4;
const MAX_OWN_SHOTS_PER_SNAPSHOT = 4;
/** Pitch the agent can look, short of straight up or down where yaw loses meaning. */
const AIM_PITCH_LIMIT_DEG = 89;
/** How far ahead an aim reports what a shot would hit. */
const AIM_PROBE_UNITS = 3000;
const inUseReach = (c: { x: number; y: number; z: number }, self: PlayerState) =>
  Math.hypot(c.x - self.x, c.y - self.y, c.z - self.z) <= LUNCH_USE_RADIUS_UNITS;
/** What a held USE works on: the debug defusion laptop, a colleague of hora de almoçar, a loot bag, a base reward, a base place (one press) or the reboot terminal (a hold). */
type UseObjective = 'bomb' | 'lunch' | 'loot' | 'reward' | 'base' | 'reboot';
/** The hazard event that answers a press at each hazard place (the breaker cuts, the valve turns, the rubble is dug). */
const HAZARD_ANSWER_EVENT: Readonly<Partial<Record<string, HazardEvent['kind']>>> = { cut: 'shock', valve: 'flood', dig: 'rubble' };
/** How long a buy waits for the server's `buy` event (ms, tuning value; the server answers within a tick or two). */
const BUY_ANSWER_MS = 1000;
/**
 * How long move_to waits for a living snapshot (tuning value). It covers the first snapshot after joining or a map change
 * (about 50 ms) and a kill-mode respawn (5 s), but not an objective-mode respawn (12 s) or a podium (15 s): an agent should
 * get the reason back instead of being blocked for a whole podium.
 */
const MOVE_TO_WAIT_MS = 8000;
type MoveWaiter = { ready: () => boolean; finish: (outcome?: MoveWaitOutcome) => void };
type MoveWaitOutcome = { kind: 'ready' } | { kind: 'still-dropping'; waited: number } | { kind: 'error'; error: Error };
/** A purchase answer: `bought`, or the reason the server refused it (`no-answer` when it never came). */
export type BuyAnswer = { bought: true; gold?: true } | { bought: false; why: string };
export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(): void;
  addEventListener(type: string, listener: (event: { data?: unknown; reason?: string; code?: number }) => void): void;
  removeEventListener(type: string, listener: (event: { data?: unknown; reason?: string; code?: number }) => void): void;
}
/** What a kicked agent reads on its next tool call: the bare close reason ("idle") says nothing about what to do. */
const KICKED = new Map<string, string>([
  ['idle', 'Kicked for inactivity: no tool call for too long. Call join to play again.'],
  ['afk', 'Kicked: never confirmed ready in time. Call join to play again.'],
  ['podium', 'Kicked: the match ended before you confirmed ready. Call join to play again.'],
] satisfies [KickReason, string][]);

function closeReason(e: { reason?: string; code?: number }): string {
  if (e.code === KICK_CLOSE_CODE) return KICKED.get(e.reason ?? '') ?? 'Kicked by the server. Call join to play again.';
  return e.reason || 'Socket closed';
}

export interface Clock {
  now(): number;
  setInterval(fn: () => void, ms: number): ReturnType<typeof setInterval>;
  clearInterval(id: ReturnType<typeof setInterval>): void;
}
type State =
  | { phase: 'idle' }
  | { phase: 'connecting'; socket: SocketLike }
  | {
      phase: 'playing';
      socket: SocketLike;
      view: WorldView;
      nav: NavGrid;
      world: CollisionWorld;
      pilot: Pilot;
    }
  | { phase: 'closed'; reason: string };
export interface JoinArgs {
  name: string;
  color: number;
  primary: WeaponId;
  /** The outfit over the soldier, an index in `OUTFITS`. Absent is the plain soldier. */
  outfit?: OutfitId;
  code: string;
}
export class GameSession {
  state: State = { phase: 'idle' };
  intent: Intent = { kind: 'idle' };
  private seq = 0;
  private using: {
    objective: UseObjective;
    finish: (outcome: string, reason: string) => void;
    initial: number;
    started: boolean;
    green?: boolean;
    /** The base place a press works on; set for the base and reboot objectives. */
    target: BaseUse | null;
    /** The cards held when the press began, so a card taken from the floor answers it. */
    heldBefore: number;
  } | undefined;
  private moveWaiters = new Set<MoveWaiter>();
  /** True once a snapshot arrived since joining or the last map change; tells "no snapshot yet" from "dead". */
  private snapSeen = false;
  /** Waits that end early when an urgent event arrives (the volcano's warning or flood). */
  private readonly urgentWaiters = new Set<() => void>();
  private buying: { offer: WeaponId | BuyItem; finish: (answer: BuyAnswer) => void } | undefined;
  private readonly actions = new ActionOverlay();
  private names = new Map<number, string>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastPresentAt = -Infinity;
  private cancelJoin: (() => void) | undefined;
  private cleanup: (() => void) | undefined;
  private options: {
    url: string;
    origin: string;
    connect: (url: string, origin: string) => SocketLike;
    clock: Clock;
    random: () => number;
    skill?: number;
    omniscient?: boolean;
    autoVote?: boolean;
    log?: Log;
  };
  private readonly log: Log;
  constructor(options: GameSession['options']) {
    this.options = options;
    this.log = options.log ?? silent;
  }
  async join(args: JoinArgs): Promise<object> {
    if (this.state.phase === 'playing') return this.getState();
    if (this.state.phase === 'connecting') throw new Error('Already connecting');
    const socket = this.options.connect(this.options.url, this.options.origin);
    this.state = { phase: 'connecting', socket };
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const started = this.options.clock.now();
      const finish = (reason?: string) => {
        if (settled) return;
        settled = true;
        this.options.clock.clearInterval(timeout);
        this.cancelJoin = undefined;
        if (reason) {
          this.close(reason);
          reject(new Error(reason));
        } else resolve();
      };
      const timeout = this.options.clock.setInterval(() => {
        if (this.options.clock.now() - started >= 8000) finish('Join timed out');
      }, 100);
      this.cancelJoin = () => finish('Left game');
      const open = () => {
        try {
          socket.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, ...args }));
        } catch (e) {
          finish(String(e));
        }
      };
      const message = (event: { data?: unknown }) => {
        try {
          const m: ServerMsg = JSON.parse(String(event.data));
          if (m.t === 'reject') {
            this.log('reject', m.reason);
            if (settled) this.close(m.reason);
            else finish(m.reason);
            return;
          }
          if (m.t === 'welcome' && this.state.phase === 'connecting') {
            socket.send(JSON.stringify({ t: 'ready' }));
            const map = getMap(m.match.map);
            const world = new CollisionWorld(map);
            this.state = {
              phase: 'playing',
              socket,
              view: welcome(m),
              world,
              nav: new NavGrid(world, map),
              pilot: new Pilot(this.options.skill ?? 0.7, this.options.random),
            };
            this.state.view.perception = this.options.omniscient ? 'omniscient' : 'line-of-sight';
            this.log('join', JSON.stringify(args.name), `players=${m.roster.filter((r) => r[6] !== 1).length}`, `mode=${m.match.mode}`, `map=${m.match.map}`);
            this.names.clear();
            for (const r of m.roster) this.names.set(r[0], r[1]);
            this.seq = 0;
            this.intent = { kind: 'idle' };
            this.snapSeen = false;
            this.actions.reset();
            this.timer = this.options.clock.setInterval(() => this.tick(), Math.ceil(TICK_MS * 2));
            finish();
          } else if (this.state.phase === 'playing') this.receive(m);
        } catch (e) {
          const reason = `Invalid server message: ${String(e)}`;
          if (settled) this.close(reason);
          else finish(reason);
        }
      };
      const closed = (e: { reason?: string; code?: number }) => {
        const reason = closeReason(e);
        if (!settled) finish(reason);
        else this.close(reason);
      };
      const error = () => closed({ reason: 'WebSocket connection failed' });
      socket.addEventListener('open', open);
      socket.addEventListener('message', message);
      socket.addEventListener('close', closed);
      socket.addEventListener('error', error);
      this.cleanup = () => {
        socket.removeEventListener('open', open);
        socket.removeEventListener('message', message);
        socket.removeEventListener('close', closed);
        socket.removeEventListener('error', error);
      };
    });
    return this.getState();
  }
  private receive(m: ServerMsg): void {
    if (this.state.phase !== 'playing') return;
    const v = this.state.view;
    let targetOutOfSight = false;
    if (m.t === 'snap') {
      this.snapSeen = true;
      const previousWeapon = v.self?.weapon;
      const wasDropping = v.self?.dropping ?? false;
      const before = v.self && v.self.health > 0 ? { weapon: v.self.weapon, mag: v.self.mag[v.self.weapon] } : null;
      const raw = decodeSnapshot(v, m);
      if (v.self?.weapon !== previousWeapon) {
        this.actions.adsZoom = null;
        if (v.self) this.actions.zoom = scopeRequestOn(this.actions.zoom, v.self.weapon);
      }
      v.sounds.push(...this.ownShotSounds(v, before));
      this.state.world.setProp(bombProp(v));
      this.actions.ack = m.ack;
      const perceived = perceive(raw, v.self, this.state.world, v.lastSeen, v.time, this.options.omniscient, isTeamMode(v.match.mode));
      v.peers = perceived.peers;
      v.lastSeen = perceived.lastSeen;
      // reset on the snapshot, not on a tick: a respawn can arrive between two ticks.
      // Every spawn starts a skydive, including the warmup-to-live respawn of a living player.
      if (!v.self || v.self.health <= 0 || (v.self.dropping && !wasDropping)) this.actions.reset();
      if (this.intent.kind === 'attack') {
        const targetId = this.intent.targetId;
        targetOutOfSight = raw.some((p) => p.id === targetId && p.alive && p.enemy && !(p.flags & RF_DROP));
      }
    }
    if (m.t === 'roster') {
      v.roster = m.roster;
      for (const r of m.roster) this.names.set(r[0], r[1]);
      while (this.names.size > 256) {
        const oldest = this.names.keys().next();
        if (!oldest.done) this.names.delete(oldest.value);
      }
    }
    if (m.t === 'match') {
      if (v.match.map !== m.match.map || v.match.mode !== m.match.mode
        || (v.match.phase !== m.match.phase && m.match.phase !== 'podium')) {
        v.sprays = [];
        v.bomb = [];
        v.lunch = [];
        v.deliveryIndex = undefined;
        if ([v.match.mode, m.match.mode].some(hasPlayerPoints)) v.scores = [];
        v.carrapeta = undefined;
        v.colleagues = [];
        this.state.world.setProp(null);
      }
      if (m.match.phase !== 'live') v.elimination = undefined;
      if (m.match.phase !== 'live' || m.match.mode !== 'ctf' || v.match.mode !== m.match.mode || v.match.map !== m.match.map) v.expressUntil = undefined;
      if (!m.match.economy || m.match.phase === 'podium') v.buyUntil = null;
      const enteringPodium = v.match.phase !== 'podium' && m.match.phase === 'podium';
      if (v.match.map !== m.match.map) {
        const map = getMap(m.match.map);
        this.state.world = new CollisionWorld(map);
        this.state.nav = new NavGrid(this.state.world, map);
        this.state.pilot = new Pilot(this.options.skill ?? 0.7, this.options.random);
        // A hunt has no map-bound target, so it resumes by itself on the new map. A moveTo point belongs to the old map
        // and an attack target to the old match, so those end.
        if (this.intent.kind !== 'hunt') this.intent = { kind: 'idle' };
        this.snapSeen = false;
        this.actions.reset();
        v.peers = [];
        v.lastSeen.clear();
      }
      if (v.match.mode !== m.match.mode || v.match.map !== m.match.map || v.match.phase !== m.match.phase) this.log('match', m.match.mode, m.match.map, m.match.phase);
      v.match = m.match;
      if (this.options.autoVote && enteringPodium && m.match.vote?.options.length) {
        const option = Math.floor(this.options.random() * m.match.vote.options.length);
        this.send({ t: 'vote', option });
      }
    }
    if (m.t === 'readiness') this.send({ t: 'ready' });
    if (m.t === 'score') {
      v.scores = m.s;
      v.match.teams = m.ts;
    }
    if (m.t === 'votes' && v.match.vote) v.match.vote.counts = m.counts;
    if (m.t === 'pong') v.time = m.s;
    if (m.t === 'chat') v.chat.push({ name: this.names.get(m.id), ...m });
    if (m.t === 'radio') {
      const line = radioLine(m.line);
      if (line) v.chat.push({ t: 'chat', id: m.id, name: this.names.get(m.id), text: line.text, radio: true });
    }
    if (m.t === 'ev')
      for (const e of m.e) {
        if (e.k === 'wallet') v.wallet = e.zpc;
        if (e.k === 'buyopen' && v.match.economy && v.match.phase !== 'podium') v.buyUntil = e.until;
        if (e.k === 'kill' && e.to === v.id) v.buyUntil = null;
        if (e.k === 'buy') this.answerBuy(e);
        if (e.k === 'hit' && e.to === v.id && e.by !== v.id && v.self) {
          const attacker = v.roster.find(row => row[0] === e.by);
          const self = v.roster.find(row => row[0] === v.id);
          if (!isTeamMode(v.match.mode) || (attacker && self && attacker[3] !== self[3])) {
            this.state.pilot.noteEnemyHit(Math.hypot(v.self.x - e.from[0], v.self.y - e.from[1], v.self.z - e.from[2]));
          }
        }
        if (e.k === 'shot' || e.k === 'hit') v.sounds.push(...this.soundsOf(e, v));
        if (e.k === 'spray') {
          v.sprays.push({ id: e.id, by: this.names.get(e.id) ?? String(e.id),
            x: e.p[0], y: e.p[1], z: e.p[2], nx: e.n[0], ny: e.n[1], nz: e.n[2], ...(e.rb ? { rainbow: true as const } : {}) });
          v.sprays = v.sprays.slice(-64);
        } else if (e.k === 'kill')
          v.events.push({ ...e, byName: this.names.get(e.by), toName: this.names.get(e.to), ...(e.fb === 1 ? { firstBlood: true as const } : {}), ...(e.ns === 1 ? { noScope: true as const } : {}) });
        else if (e.k === 'flag' || e.k === 'bomb') v.events.push({ ...e, byName: this.names.get(e.by) });
        else if (e.k === 'lead') v.events.push(e);
        else if (e.k === 'carrapeta' || e.k === 'blast') v.events.push({ ...e, byName: this.names.get(e.by) });
        else if (e.k === 'frenzy') v.events.push(e);
        else if (e.k === 'delivery') {
          v.deliveryIndex = e.index;
          v.events.push(e);
        }
        else if (e.k === 'eruption') {
          // The event is newer than the snapshot field: it sets the state now, so a read after the warning shows it.
          v.eruption = e.phase === 'quiet' ? undefined : [e.phase === 'flood' ? 1 : 0, e.until];
          v.events.push(e);
          if (e.phase !== 'quiet') for (const wake of [...this.urgentWaiters]) wake();
        }
        else if (e.k === 'express') {
          v.expressUntil = e.on ? e.until : 0;
          v.events.push(e);
        }
        else if (e.k === 'lunch') v.events.push({ ...e, byName: this.names.get(e.by), colleague: LUNCH_COLLEAGUES[e.who] });
        else if (e.k === 'join' || e.k === 'leave') v.events.push({ ...e, name: this.names.get(e.id) });
        else if (e.k === 'supply') v.events.push({ ...e, name: this.names.get(e.id) });
        else if (e.k === 'take') v.events.push(e);
        else if (e.k === 'door' || e.k === 'power' || e.k === 'denied' || e.k === 'refused') v.events.push(e);
      }
    if (this.using) {
      const self = v.self;
      const bomb = v.bomb;
      if (!self || self.health <= 0) this.using.finish('interrupted', 'Player died');
      else if (self.dropping) this.using.finish('interrupted', 'Player respawned or dropping');
      else if (this.using.objective === 'lunch') this.watchLunchUse(m, v, self);
      else if (this.using.objective === 'loot') this.watchLootUse(m, v);
      else if (this.using.objective === 'reward') this.watchRewardUse(m, v);
      else if (this.using.objective === 'base') this.watchBaseUse(m, v);
      else if (this.using.objective === 'reboot') this.watchRebootUse(m, v);
      else if (m.t === 'match' || !bomb.length) this.using.finish('interrupted', 'Match changed');
      else if (m.t === 'ev') {
        for (const event of m.e) {
          if (event.k !== 'bomb') continue;
          if (event.what === 'plant' || event.what === 'defused') {
            this.using?.finish(event.by === v.id ? event.what === 'plant' ? 'planted' : 'defused' : 'interrupted',
              event.by === v.id ? 'Objective completed' : 'Another player completed the objective');
          } else if (event.what === 'exploded') this.using?.finish('interrupted', 'Bomb exploded');
          else if (event.what === 'expired') this.using?.finish('interrupted', 'Plant window ran out');
        }
      } else if (m.t === 'snap') {
        const active = (bomb[0] === 2 || (bomb[0] === 4 && bomb[6] > 0)) && bomb[1] === v.id;
        if (active) this.using.started = true;
        else if (this.using.started || bomb[0] !== this.using.initial) this.using.finish(
          this.using.initial !== 4 && bomb[0] === 4 ? 'planted' : 'interrupted', 'Bomb state changed');
      }
    }
    if (m.t === 'snap' && this.intent.kind === 'attack' && !this.intent.ended) {
      const id = this.intent.targetId;
      if (!v.peers.some((p) => p.id === id && p.alive && p.enemy && !(p.flags & RF_DROP))) {
        this.intent = { kind: 'attack', targetId: id, ended: true };
        this.state.pilot.setIntent({ kind: 'idle' }, 0);
        v.events.push({ k: 'intent', reason: targetOutOfSight ? 'Target out of sight' : 'Target dead, missing, friendly or dropping', id });
      }
    }
    if (m.t === 'snap') for (const waiter of [...this.moveWaiters]) if (waiter.ready()) waiter.finish();
    v.events = v.events.slice(-20);
    v.sounds = v.sounds.slice(-MAX_SOUNDS);
    v.chat = v.chat.slice(-10);
  }
  /**
   * The server never sends a player their own shots, since a browser plays them from its own prediction, so the agent's are
   * worked out from the magazine dropping between snapshots, with the impact where the crosshair meets the map.
   */
  private ownShotSounds(v: WorldView, before: { weapon: number; mag: number } | null): ViewSound[] {
    const self = v.self;
    if (this.state.phase !== 'playing' || !before || !self || self.health <= 0 || self.dropping || self.weapon !== before.weapon) return [];
    const rounds = Math.min(MAX_OWN_SHOTS_PER_SNAPSHOT, before.mag - self.mag[self.weapon]);
    if (rounds <= 0) return [];
    const weapon = weaponDef(self.weapon);
    const by = this.names.get(v.id);
    const eye = { x: self.x, y: self.y + eyeHeight(self), z: self.z };
    const sounds: ViewSound[] = Array.from({ length: rounds }, () => ({ kind: 'shot', pos: [eye.x, eye.y, eye.z], ref: HEARING_REF_UNITS.shot, weapon: weapon.name, gain: shotGain(weapon), by, own: true }));
    const dir = dirFromAngles(self.yaw, self.pitch);
    const hit = this.state.world.trace(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, weapon.range);
    if (hit) sounds.push({ kind: 'impact', pos: [eye.x + dir.x * hit.t, eye.y + dir.y * hit.t, eye.z + dir.z * hit.t], ref: HEARING_REF_UNITS.impact, material: hit.mat, surface: surfaceOf(hit.mat), by });
    return sounds;
  }
  /** What the server's shot and hit events sound like from where we stand: the shot itself, the impacts it made and a hit on us. */
  private soundsOf(shot: Extract<GameEvent, { k: 'shot' | 'hit' }>, v: WorldView): ViewSound[] {
    if (this.state.phase !== 'playing') return [];
    if (shot.k === 'hit') return shot.to === v.id ? [{ kind: 'hurt', pos: shot.from, ref: HEARING_REF_UNITS.impact }] : [];
    const weapon = weaponDef(shot.w);
    const by = this.names.get(shot.id);
    const [ox, oy, oz] = shot.o;
    const sounds: ViewSound[] = [{ kind: 'shot', pos: shot.o, ref: weaponSlot(weapon) === 3 ? HEARING_REF_UNITS.hammer : HEARING_REF_UNITS.shot, weapon: weapon.name, gain: shotGain(weapon), by, own: shot.id === v.id }];
    if (weaponSlot(weapon) === 3) return sounds;
    for (let i = 0; i < shot.e.length && sounds.length <= MAX_IMPACTS_PER_SHOT; i += 3) {
      const length = Math.hypot(shot.e[i] - ox, shot.e[i + 1] - oy, shot.e[i + 2] - oz);
      if (length === 0) continue;
      const hit = this.state.world.trace(ox, oy, oz, (shot.e[i] - ox) / length, (shot.e[i + 1] - oy) / length, (shot.e[i + 2] - oz) / length, length + 2);
      if (hit && Math.abs(hit.t - length) < 3) {
        sounds.push({ kind: 'impact', pos: [shot.e[i], shot.e[i + 1], shot.e[i + 2]], ref: HEARING_REF_UNITS.impact, material: hit.mat, surface: surfaceOf(hit.mat), by });
      }
    }
    return sounds;
  }
  private tick(): void {
    if (this.state.phase !== 'playing') return;
    try {
      const { view, nav, world, pilot } = this.state;
      const commands = Array.from({ length: 2 }, () =>
        this.actions.apply(pilot.nextCmd(view, this.intent, nav, world, ++this.seq, this.actions.manualWeaponControl), view.self),
      );
      this.send({ t: 'in', c: commands }, JSON.stringify({ t: 'in', c: commands.map(encodeCmd) }));
      // The brain ends an attack when the target is gone, gliding or nobody can hurt it for a grace (protection, lift cab): tell the agent.
      if (this.intent.kind === 'attack' && !this.intent.ended && pilot.directiveEnded) {
        this.intent = { kind: 'attack', targetId: this.intent.targetId, ended: true };
        view.events.push({ k: 'intent', reason: 'Attack ended: target gone, gliding or cannot be hurt (spawn protection, lift cab)', id: this.intent.targetId });
      }
    } catch (e) {
      this.close(String(e));
    }
  }
  /** Every tool call proves the agent is still answering, even a wait that leaves the pilot standing still. */
  markPresent(): void {
    if (this.state.phase !== 'playing' || this.state.socket.readyState !== 1) return;
    const now = this.options.clock.now();
    if (now - this.lastPresentAt < 1000) return;
    this.lastPresentAt = now;
    this.send({ t: 'active' });
  }
  requirePlaying(): Extract<State, { phase: 'playing' }> {
    if (this.state.phase !== 'playing')
      throw new Error(this.state.phase === 'closed' ? this.state.reason : 'Not joined');
    if (this.state.socket.readyState !== 1) {
      this.close('Socket closed');
      throw new Error('Socket closed');
    }
    return this.state;
  }
  send(msg: Exclude<ClientMsg, { t: 'hello' }>, raw?: string): void {
    const { socket, view } = this.requirePlaying();
    if (socket.readyState !== 1) {
      this.close('Socket closed');
      throw new Error('Socket closed');
    }
    if (msg.t === 'vote') {
      const chosen = view.match.vote?.options[msg.option];
      this.log('vote', `option=${msg.option}`, `map=${chosen?.map}`, `mode=${chosen?.mode}`);
    }
    socket.send(raw ?? JSON.stringify(msg));
  }
  /** Sleeps ms, or less when an urgent event arrives first, so `wait` hands the turn back in time to climb. */
  waitOrUrgent(ms: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const wake = (): void => {
        clearTimeout(timer);
        this.urgentWaiters.delete(wake);
        resolve();
      };
      const timer = setTimeout(wake, ms);
      this.urgentWaiters.add(wake);
    });
  }

  getState() {
    const { view, pilot, world } = this.requirePlaying();
    const intent = this.intent.kind === 'moveTo' ? { ...this.intent, arrived: pilot.arrived } : this.intent;
    return renderView(view, intent, this.actionState(), world);
  }
  /**
   * The move_to entry point: waits (up to MOVE_TO_WAIT_MS) for a snapshot of a living player that has landed, then
   * validates and applies like `setIntent`. A later move_to, hunt, stop or aim supersedes a waiting one, so the last intent
   * wins. Waiting for the landing: without `y`, the destination floor is the player's own height, and a skydiving player
   * is up to 1000 units up, so the check snaps the goal to a high ledge with no way up and fails with
   * "Target unreachable on navigation grid" for a goal that works once landed. With `y` the floor is the caller's, so
   * the drop does not matter.
   */
  async setIntentWhenReady(requested: Intent): Promise<object> {
    this.requirePlaying();
    if (requested.kind !== 'moveTo') return this.setIntent(requested);
    const ready = () => this.moveToReady(requested.y !== undefined);
    if (ready()) return this.applyIntent(requested);
    this.cancelMoveWaiters('Superseded by a later move_to');
    const startedAt = this.options.clock.now();
    const done: { outcome: MoveWaitOutcome } = { outcome: { kind: 'ready' } };
    await new Promise<void>((resolve, reject) => {
      const waiter: MoveWaiter = {
        ready,
        finish: (result = { kind: 'ready' }) => {
          this.options.clock.clearInterval(timer);
          this.moveWaiters.delete(waiter);
          done.outcome = result;
          if (result.kind === 'error') reject(result.error);
          else resolve();
        },
      };
      const timer = this.options.clock.setInterval(() => {
        const waited = this.options.clock.now() - startedAt;
        if (waited < MOVE_TO_WAIT_MS) return;
        const self = this.requirePlaying().view.self;
        // still skydiving when the wait runs out: check now rather than fail, and say so if the goal looks unreachable
        if (self && self.health > 0 && self.dropping) waiter.finish({ kind: 'still-dropping', waited });
        else waiter.finish({ kind: 'error', error: new Error(this.noLivingSnapshotReason(waited)) });
      }, 25);
      this.moveWaiters.add(waiter);
    });
    try {
      return this.applyIntent(requested);
    } catch (e) {
      if (done.outcome.kind === 'still-dropping' && e instanceof Error && /unreachable|No floor near|no walkable way out|No standing spot/.test(e.message))
        throw new Error(
          `${e.message}: checked while you were still skydiving, waited ${(done.outcome.waited / 1000).toFixed(1)} s without landing; retry after landing or give y`,
        );
      throw e;
    }
  }
  /** A living snapshot, landed unless the caller picked the floor with `y`. */
  private moveToReady(floorGiven: boolean): boolean {
    if (this.state.phase !== 'playing') return false;
    const self = this.state.view.self;
    return !!self && self.health > 0 && (floorGiven || !self.dropping);
  }
  private cancelMoveWaiters(reason: string): void {
    for (const waiter of [...this.moveWaiters]) waiter.finish({ kind: 'error', error: new Error(reason) });
  }
  private noLivingSnapshotReason(waitedMs: number): string {
    const seconds = `Waited ${(waitedMs / 1000).toFixed(1)} s for a living player snapshot: `;
    const { view } = this.requirePlaying();
    if (view.match.phase === 'podium') return `${seconds}the match is on the podium, so nobody is in the world until the next match starts; retry then`;
    if (view.elimination && view.elimination.kind !== 'playing')
      return `${seconds}the elimination round is ${view.elimination.kind}, so nobody is in the world until the next round starts; retry then`;
    if (!this.snapSeen) return `${seconds}no snapshot received yet since joining or the last map change`;
    return `${seconds}you are dead and waiting to respawn; retry after you respawn`;
  }
  setIntent(requested: Intent): object {
    this.cancelMoveWaiters('Superseded by a later intent');
    return this.applyIntent(requested);
  }
  private applyIntent(requested: Intent): object {
    const { view, nav, world, pilot } = this.requirePlaying();
    let intent = requested;
    let distance: number | undefined;
    let note: string | undefined;
    let snapped: { from: { x: number; z: number; y?: number }; to: { x: number; z: number; y: number }; offsetUnits: number } | undefined;
    if (intent.kind === 'moveTo') {
      const s = view.self;
      if (!s) throw new Error('No living player snapshot yet');
      const floorY = intent.y ?? s.y;
      const start = nav.nearest(s.x, s.y, s.z);
      const { x: targetX, z: targetZ } = intent;
      let verdict = judgeMoveTo(nav, world, start, targetX, targetZ, floorY, intent.y);
      if (verdict.kind === 'no-start')
        throw new Error('No standing spot found for you on the navigation grid (you are not on walkable ground yet); retry after landing');
      // in the skydive the floor is the air, so a floor list measured from there would only mislead
      const inAir = s.dropping && intent.y === undefined;
      // without y, a goal this height cannot reach may stand on another floor of x,z (a roof, the anvil); never while skydiving
      const askedY = intent.y;
      const otherFloor = (): OkVerdict | undefined =>
        askedY === undefined && !inAir ? judgeOtherFloors(nav, world, start!, targetX, targetZ, s.y) : undefined;
      let altFloor: OkVerdict | undefined;
      // built only for a refusal
      const floorList = () => (inAir ? '' : floorsNear(nav, world, start, targetX, targetZ));
      const solid = (y: number) => {
        const floors = floorList();
        return new Error(
          `Target intersects solid map geometry at y=${Math.round(y)} (a wall, a stair or escalator body, or a planted bug's desk)${floors ? `. Floors with ground near that x,z: ${floors}; retry with y, or move about 45 units off` : '; move about 45 units off'}`,
        );
      };
      if (verdict.kind === 'trapped') throw new Error(`Target is inside the lift shaft and floor y=${verdict.trappedAtY} has no walkable way out of it`);
      // a point in or beside the lift shaft was moved to the floor's doorway: that is where the walker goes and what a snap measures from
      const shaftMove = verdict.kind === 'ok' || verdict.kind === 'solid' ? verdict.shaft : undefined;
      const shaftNote = (end: NavNode, shaft: ShaftMove) => {
        const where = shaft.requestedInShaft ? 'is inside the lift shaft, where the cab carries you away' : 'has its nearest walkable spot inside the lift shaft, where the cab carries you away';
        return `target (${targetX}, ${targetZ}) ${where}: moved to the exit of floor y=${end.y}, (${end.x}, ${end.z})`;
      };
      // the sky over a roof is a solid clip column, so a skydiving goal is judged on the ground it will land on, not here
      const inSolid = !inAir && targetIsSolid(world, verdict, targetX, targetZ, verdict.kind === 'solid' ? verdict.end.y : floorY);
      const solidY = verdict.kind === 'solid' ? verdict.end.y : floorY;
      const [fromX, fromZ] = shaftMove && verdict.kind === 'solid' ? [verdict.end.x, verdict.end.z] : [targetX, targetZ];
      const snap = inSolid ? snapToStandable(nav, world, start!, fromX, fromZ, shaftMove && verdict.kind === 'solid' ? verdict.end.y : floorY, intent.y) : null;
      // a solid point is snapped first, as before; the other floors get the points the walk cannot reach with no solid
      // in them, and the solid ones that no spot on this floor is near enough for
      const walkFailed = verdict.kind === 'no-ground' || verdict.kind === 'no-path';
      if (!snap && (inSolid || walkFailed)) {
        altFloor = otherFloor();
        if (altFloor) verdict = altFloor;
        else if (inSolid) throw solid(solidY);
      }
      if (snap) {
        const { node, offsetUnits } = snap;
        if (shaftMove && verdict.kind === 'solid') note = shaftNote(verdict.end, shaftMove);
        const next = `target (${Math.round(fromX)}, ${Math.round(fromZ)}) is inside solid geometry at y=${Math.round(solidY)}: moved to the nearest reachable standable spot, (${Math.round(node.x)}, ${Math.round(node.z)}) at y=${Math.round(node.y)}, ${offsetUnits} units away`;
        note = note ? `${note}; ${next}` : next;
        snapped = { from: { x: fromX, z: fromZ, ...(intent.y !== undefined && { y: intent.y }) }, to: { x: node.x, z: node.z, y: node.y }, offsetUnits };
        intent = { ...intent, x: node.x, z: node.z, y: node.y };
      } else {
        // skydiving without y: the snap is off, but a goal solid at its node's height is still refused, never handed to the pilot
        if (verdict.kind === 'solid') throw solid(verdict.end.y);
        if (verdict.kind === 'no-ground' || verdict.kind === 'no-path') {
          const floors = floorList();
          throw new Error('Target unreachable on navigation grid' + (floors ? `. Floors with ground near that x,z: ${floors}` : inAir ? '' : ' (outside the map or in lava)'));
        }
        if (verdict.kind === 'wrong-floor')
          throw new Error('No floor near y=' + intent.y + ' at that x,z (the nearest is at y=' + verdict.end.y + ')');
        const notes: string[] = [];
        if (verdict.shaft) {
          notes.push(shaftNote(verdict.end, verdict.shaft));
          intent = { ...intent, x: verdict.end.x, z: verdict.end.z };
        }
        if (altFloor) notes.push(`target (${targetX}, ${targetZ}) is not reachable from your height y=${Math.round(s.y)}: using floor y=${verdict.end.y}, the nearest other floor the walk reaches`);
        if (notes.length) note = notes.join('; ');
        // the pilot arrives at a walkable height, so a floor the agent asked for is the one the grid has there; a target
        // moved out of the shaft or onto another floor carries that floor's y, or the pilot would aim at the wrong height
        if (intent.y !== undefined || verdict.shaft || altFloor) intent = { ...intent, y: verdict.end.y };
      }
      distance = Math.hypot(intent.x - s.x, intent.z - s.z);
    }
    if (
      intent.kind === 'attack' &&
      !view.peers.some((p) => p.id === intent.targetId && p.alive && p.enemy && !(p.flags & RF_DROP))
    )
      throw new Error('Target not currently perceived or unavailable; consult lastSeen and use move_to to search');
    pilot.setIntent(intent, view.self?.y ?? 0);
    // The note lives on the stored intent so get_state shows why the point moved for as long as this move_to is the intent
    // (also after it arrived); every other intent replaces the object, which drops it.
    this.intent = note && intent.kind === 'moveTo' ? { ...intent, note } : intent;
    this.actions.aim = null;
    return { intent: this.intent, distance, ...(note && { note }), ...(snapped && { snapped }) };
  }
  /**
   * Holds the crosshair on a world point or at an angle, with the pilot standing still, and reports what a shot from here
   * would hit. Any later move, attack, hunt or stop gives the view back to the pilot.
   */
  aim(at: { x: number; y: number; z: number } | { yawDeg: number; pitchDeg: number }): object {
    const self = this.livingSelf();
    const { pilot, world } = this.requirePlaying();
    if (self.dropping) throw new Error('Player is dropping');
    const eye = { x: self.x, y: self.y + eyeHeight(self), z: self.z };
    const angles = 'yawDeg' in at
      ? { yaw: (at.yawDeg * Math.PI) / 180, pitch: (Math.max(-AIM_PITCH_LIMIT_DEG, Math.min(AIM_PITCH_LIMIT_DEG, at.pitchDeg)) * Math.PI) / 180 }
      : anglesToward(eye, at);
    this.cancelMoveWaiters('Superseded by aim');
    pilot.setIntent({ kind: 'idle' }, self.y);
    this.intent = { kind: 'idle' };
    this.actions.aim = angles;
    const dir = dirFromAngles(angles.yaw, angles.pitch);
    const hit = world.trace(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, AIM_PROBE_UNITS);
    return {
      yawDeg: (angles.yaw * 180) / Math.PI,
      pitchDeg: (angles.pitch * 180) / Math.PI,
      expect: hit ? { distance: Math.round(hit.t), mat: hit.mat, surface: surfaceOf(hit.mat) } : null,
    };
  }
  /** Holds the trigger for `ms` where the crosshair points; the pilot stays idle, so it fires nothing by itself. */
  fire(ms: number, heavy = false): object {
    const self = this.livingSelf();
    if (self.dropping) throw new Error('Player is dropping');
    const def = weaponDef(self.weapon);
    if (heavy && !def.heavy) throw new Error(`${def.name} has no heavy swing; switch_weapon to the hammer first and read it in get_state`);
    if (heavy && this.actions.leavingHammer()) throw new Error('Switching away from the hammer; read get_state before a heavy swing');
    this.actions.requestFire(ms, heavy);
    return { firing: ms, heavy, weapon: def.name, mag: self.mag[self.weapon], aimed: this.actions.aim !== null };
  }
  private actionState(): ActionEcho {
    return this.actions.echo(this.requirePlaying().view.self?.weapon);
  }
  private livingSelf(): PlayerState {
    const s = this.requirePlaying().view.self;
    if (!s || s.health <= 0) throw new Error('No living player snapshot yet');
    return s;
  }
  use(ms = 10000, green = false): Promise<object> {
    const self = this.livingSelf();
    const { view } = this.requirePlaying();
    if (self.dropping) throw new Error('Player is dropping');
    if (!Number.isFinite(ms) || ms <= 0 || ms > 10000) throw new Error('Invalid ms');
    if (this.using) throw new Error('Already using');
    const timed = green ? timedPressFor(getMap(view.match.map), view.rewards, view.id) : null;
    if (green && !timed) throw new Error('No game of yours to time; start the reactor needle at the tank or core, or the Escalonador at its console, first');
    const objective = green ? 'reward' : this.useObjective(view, self);
    const target = objective === 'base' || objective === 'reboot' ? this.baseUseOf(view) : null;
    // A loot take or a base press is one press: the hold waits only for its answer, and gives up after a short window.
    const limit = objective === 'loot' || objective === 'base' ? Math.min(ms, LOOT_USE_WINDOW_MS) : ms;
    const limitReason = objective === 'loot' ? 'No loot taken from the bag in reach'
      : objective === 'base' ? 'The base gave no answer to the press'
      : 'Duration elapsed';
    const pressNow = !timed || timed.due;
    this.actions.use = pressNow;
    return new Promise(resolve => {
      const startedAt = this.options.clock.now();
      const timer = this.options.clock.setInterval(() => {
        if (this.options.clock.now() - startedAt < limit) return;
        const reason = this.using?.green && !this.using.started ? 'The moment to press did not come in time' : limitReason;
        this.using?.finish('interrupted', reason);
      }, 25);
      this.using = { objective, initial: view.bomb[0] ?? -1, started: green && pressNow, ...(green ? { green: true } : {}), target, heldBefore: view.held.length, finish: (outcome, reason) => {
        this.options.clock.clearInterval(timer);
        this.actions.use = false;
        this.using = undefined;
        resolve({ outcome, reason });
      } };
    });
  }
  /** In an economy match the server ignores the loadout: the weapons come from the buy menu. False before the player has joined. */
  loadoutLocked(): boolean {
    return this.state.phase === 'playing' && this.state.view.match.economy !== undefined;
  }
  /**
   * A buy asks the server and waits for its `buy` event, which the server sends to the buyer only. The answer
   * normally comes within a tick; without one the purchase is reported as `no-answer` so the agent is not left waiting.
   */
  buy(weapon: WeaponId, gold = false): Promise<BuyAnswer> {
    return this.ask(weapon, { t: 'buy', weapon, ...(gold ? { gold } : {}) });
  }
  /** Buys a non-weapon offer (armour) the same way. */
  buyItem(item: BuyItem): Promise<BuyAnswer> {
    return this.ask(item, { t: 'buy', item });
  }
  private ask(offer: WeaponId | BuyItem, request: Exclude<ClientMsg, { t: 'hello' }>): Promise<BuyAnswer> {
    const { view } = this.requirePlaying();
    if (!view.match.economy) throw new Error('No buy menu in this match');
    if (this.buying) throw new Error('Already buying');
    this.send(request);
    return new Promise(resolve => {
      const startedAt = this.options.clock.now();
      const timer = this.options.clock.setInterval(() => {
        if (this.options.clock.now() - startedAt >= BUY_ANSWER_MS) this.buying?.finish({ bought: false, why: 'no-answer' });
      }, 25);
      this.buying = { offer, finish: (answer) => {
        this.options.clock.clearInterval(timer);
        this.buying = undefined;
        resolve(answer);
      } };
    });
  }
  private answerBuy(e: Extract<GameEvent, { k: 'buy' }>): void {
    if (!this.buying || this.buying.offer !== ('item' in e ? e.item : e.w)) return;
    if (e.ok !== 1) this.buying.finish({ bought: false, why: e.why ?? 'unknown' });
    else this.buying.finish({ bought: true, ...('g' in e && e.g === 1 ? { gold: true } : {}) });
  }
  private isZombie(view: WorldView): boolean {
    return view.match.mode === 'zumbi' && view.roster.find((r) => r[0] === view.id)?.[3] === ZOMBIE_TEAM;
  }
  private useObjective(view: WorldView, self: PlayerState): UseObjective {
    // A bag in reach is one cheap press, so it comes before the bomb and the colleagues: step away from it to plant or call.
    const bagInReach = view.loot.some(bag => inLootReach(self, bag));
    if (bagInReach) return 'loot';
    // The base answers the press nearest first (the reactor needle, the doors, the escape, the hazards, the rewards), so its
    // place comes before the bomb and the colleagues.
    const nearest = this.baseUseOf(view);
    if (nearest?.system === 'reward') return 'reward';
    if (nearest?.hold) return 'reboot';
    if (nearest) return 'base';
    if (isEliminationMode(view.match.mode)) throw new Error('No loot bag within reach; move_to one first');
    if (view.match.mode === 'defuse' && view.match.phase === 'live' && view.bomb.length) return 'bomb';
    const colleagues = lunchColleagues(view);
    if (!colleagues || view.match.phase === 'podium') throw new Error('No live debug defusion or hora de almoçar objective');
    if (view.roster.find((r) => r[0] === view.id)?.[3] !== view.lunch[0]) throw new Error('Only the attacking team takes colleagues to lunch');
    if (!colleagues.some((c) => c.kind === 'waiting' && inUseReach(c, self))) throw new Error(`No waiting colleague within ${LUNCH_USE_RADIUS_UNITS} units; move_to one first`);
    return 'lunch';
  }
  /**
   * The server answers a reward press with a reward event for this player. `green` waits to press until the needle is in
   * the green band, or the Escalonador's lamp is on the stirring tube.
   */
  private watchRewardUse(m: ServerMsg, v: WorldView): void {
    if (m.t === 'match') {
      this.using?.finish('interrupted', 'Match changed');
      return;
    }
    if (m.t === 'ev') {
      for (const event of m.e) {
        if (event.k !== 'reward') continue;
        const ev = event.ev;
        if (ev.kind === 'reactor-game' && ev.target === v.id) {
          if (ev.phase === 'started') {
            if (!this.using?.green) this.using?.finish('started', `Started reactor needle at ${ev.station}`);
          } else this.using?.finish(ev.phase, `Reactor needle ${ev.phase} at ${ev.station}`);
          return;
        }
        if (ev.kind === 'sandbox' && ev.target === v.id) {
          if (ev.phase !== 'started') this.using?.finish(ev.phase, `Escalonador ${ev.phase}`);
          else if (!this.using?.green) this.using?.finish('started', 'Started the Escalonador');
          return;
        }
        if (this.using?.green) continue;
        if (ev.kind === 'armed' && ev.target === v.id) { this.using?.finish('armed', `Equipped ${weaponDef(ev.weapon).name}`); return; }
        if (ev.kind === 'cache' && ev.target === v.id) { this.using?.finish('cache', `Took ${ev.reward} cache`); return; }
        if (ev.kind === 'boon' && ev.phase === 'found' && ev.target === v.id) { this.using?.finish('boon', `Found ${ev.reward}`); return; }
        if (ev.kind === 'reactor-item' && ev.target === v.id) { this.using?.finish('taken', `Took ${ev.item}`); return; }
      }
      return;
    }
    if (m.t !== 'snap' || !this.using?.green) return;
    const timed = timedPressFor(getMap(v.match.map), v.rewards, v.id);
    if (!timed) {
      this.using.finish('interrupted', 'The game ended');
      return;
    }
    if (!this.using.started && timed.due) {
      this.using.started = true;
      this.actions.use = true;
    }
  }
  /** The base place a USE press would answer for this viewer now (the escape, hazards and rewards included), or null. */
  private baseUseOf(view: WorldView): BaseUse | null {
    return nearestBaseUse({
      map: getMap(view.match.map), base: view.base, held: view.held, self: view.self, selfId: view.id, time: view.time,
      escape: view.escape, hazards: view.hazards, rewards: view.rewards, zombie: this.isZombie(view), rebooting: view.zombie?.phase === 'reboot',
    });
  }
  /** The server answers a base press with an event that names this player or the place the press worked on. */
  private watchBaseUse(m: ServerMsg, v: WorldView): void {
    const target = this.using?.target;
    if (m.t === 'match' || !target) {
      this.using?.finish('interrupted', 'Match changed');
      return;
    }
    if (m.t === 'snap' && target.answer === 'take' && v.held.length > (this.using?.heldBefore ?? 0)) {
      this.using?.finish('took', 'Took the card from the floor');
      return;
    }
    if (m.t !== 'ev') return;
    for (const event of m.e) {
      const answer = baseAnswer(event, v.id, target);
      if (answer) {
        this.using?.finish(answer.outcome, answer.reason);
        return;
      }
    }
  }
  /** The reboot terminal is held: the hold lasts while this survivor keeps USE down, and the round leaves the reboot phase when it is done. */
  private watchRebootUse(m: ServerMsg, v: WorldView): void {
    if (m.t === 'match') {
      this.using?.finish('interrupted', 'Match changed');
      return;
    }
    if (m.t !== 'snap' || !this.using) return;
    const zombie = v.zombie;
    if (!zombie) {
      this.using.finish('interrupted', 'Round ended');
      return;
    }
    if (zombie.phase !== 'reboot') {
      this.using.finish('rebooted', 'The system is rebooted');
      return;
    }
    if (zombie.reboot?.by === v.id) {
      this.using.started = true;
      return;
    }
    if (this.using.started) this.using.finish('interrupted', zombie.reboot ? 'Another survivor took the reboot' : 'Reboot hold ended');
  }
  /** The server answers a loot press with a take for this player, or with nothing (cooldown, nothing useful in the bag). */
  private watchLootUse(m: ServerMsg, v: WorldView): void {
    if (m.t === 'match') {
      this.using?.finish('interrupted', 'Match changed');
      return;
    }
    if (m.t !== 'ev') return;
    const take = m.e.find(e => e.k === 'take' && e.id === v.id);
    if (take?.k === 'take') this.using?.finish('took', take.swap ? `Swapped for ${weaponDef(take.w).name}` : `Took ${weaponDef(take.w).name} rounds`);
  }
  /**
   * A colleague taking the call ends the hold. The round ending wins over a call in the same batch, since the next round
   * puts the colleagues back. A snapshot with nobody left to call (an ally took them) ends it too, instead of freezing.
   */
  private watchLunchUse(m: ServerMsg, v: WorldView, self: PlayerState): void {
    const colleagues = lunchColleagues(v);
    if (m.t === 'match' || !colleagues) {
      this.using?.finish('interrupted', 'Match changed');
      return;
    }
    const followingMe = (names: string[]) => this.using?.finish('following', `${names.join(', ')} now ${names.length > 1 ? 'follow' : 'follows'} you`);
    if (m.t === 'ev') {
      const lunch = m.e.flatMap((e) => e.k === 'lunch' ? [e] : []);
      if (lunch.some((e) => e.what === 'served' || e.what === 'full')) this.using?.finish('interrupted', 'Round ended');
      const followers = lunch.filter((e) => e.what === 'follow' && e.by === v.id).map((e) => LUNCH_COLLEAGUES[e.who]);
      if (followers.length) followingMe(followers);
      return;
    }
    if (m.t !== 'snap' || colleagues.some((c) => c.kind === 'waiting' && inUseReach(c, self))) return;
    const mine = colleagues.flatMap((c, i) => c.kind === 'following' && c.leader === v.id ? [LUNCH_COLLEAGUES[i]] : []);
    if (mine.length) followingMe(mine);
    else this.using?.finish('interrupted', 'No waiting colleague left in reach');
  }
  jump(): object {
    const self = this.livingSelf();
    if (!self.onGround) throw new Error('Not on the ground');
    if (self.stance === STANCE.PRONE) throw new Error('Cannot jump while prone; call prone(false) first');
    this.actions.requestJump();
    return this.actionState();
  }
  setCrouch(on: boolean): object {
    this.livingSelf();
    this.actions.crouch = on;
    return this.actionState();
  }
  walk(on: boolean): object {
    this.livingSelf();
    this.actions.walk = on;
    return this.actionState();
  }
  sprint(on: boolean): object {
    const self = this.livingSelf();
    this.actions.sprint = on;
    return { ...this.actionState(), blockedBy: this.actions.sprintBlockers(self.weapon) };
  }
  /** Asks for a slide when the last snapshot says it would start, and says why not otherwise. */
  slide(): object {
    const self = this.livingSelf();
    const reason = this.actions.slideBlocker(self);
    const speed = Math.round(Math.hypot(self.vx, self.vz));
    const stamina = Math.round((self.stamina / STAMINA_MAX) * 100) / 100;
    if (reason !== null) return { requested: false, reason, sprinting: self.sprinting, speed, stamina };
    this.actions.requestSlide();
    return { requested: true, sprinting: self.sprinting, speed, stamina };
  }
  setLean(side: LeanSide): object {
    this.livingSelf();
    this.actions.lean = side;
    return this.actionState();
  }
  setProne(on: boolean): object {
    this.livingSelf();
    this.actions.prone = on;
    return this.actionState();
  }
  reload(): object {
    const self = this.livingSelf();
    if (weaponDef(self.weapon).mag <= 0) throw new Error('Weapon cannot reload');
    this.actions.requestReload();
    return this.actionState();
  }
  switchWeapon(slot: WeaponSlot): object {
    const self = this.livingSelf();
    const target = weaponSlots(self)[slot === 'pistol' ? 'secondary' : slot];
    if (target === null) throw new Error('No previous weapon');
    this.actions.requestWeapon(WEAPON_SLOT_REQUEST[slot]);
    return { ...this.actionState(), weapon: weaponDef(target).name };
  }
  /** The mouse wheel: steps from the weapon in hand through primary, secondary and hammer, wrapping around. */
  cycleWeapon(direction: WeaponCycleDirection): object {
    const self = this.livingSelf();
    const slot = cycleWeaponSlot(self, direction);
    const slots = weaponSlots(self);
    const target = slot === 1 ? slots.primary : slot === 2 ? slots.secondary : slots.hammer;
    this.actions.requestWeapon(slot);
    return { ...this.actionState(), weapon: weaponDef(target).name };
  }
  /** Sends the spray key. The server places it only on a wall in reach, so the reply says what to check next. */
  spray(): object {
    if (this.livingSelf().dropping) throw new Error('Player is dropping');
    this.send({ t: 'spray' });
    return { requested: true, check: 'get_state scene.facing.spray or scene.sprays shows whether it landed' };
  }
  setZoom(level: number): object {
    const self = this.livingSelf();
    const def = weaponDef(self.weapon);
    if (holdsShield(self) && canRaiseShieldWith(self.weapon)) {
      if (level !== 0 && level !== 1) throw new Error('Zoom level out of range');
      this.actions.shieldZoom = level;
      return { ...this.actionState(), zoom: level };
    }
    if (def.ads) {
      if (level !== 0 && level !== 1) throw new Error('Zoom level out of range');
      this.actions.adsZoom = level;
    } else {
      if (def.zoomFov.length === 0) throw new Error('Weapon has no scope or aim down sights');
      if (level > def.zoomFov.length) throw new Error('Zoom level out of range');
      this.actions.zoom = level;
    }
    return this.actionState();
  }
  close(reason = 'Left game'): void {
    if (this.cancelJoin) {
      const cancel = this.cancelJoin;
      this.cancelJoin = undefined;
      cancel();
      return;
    }
    this.using?.finish('interrupted', reason);
    this.cancelMoveWaiters(reason);
    this.buying?.finish({ bought: false, why: 'no-answer' });
    const previous = this.state;
    if (previous.phase === 'playing') this.log('leave', reason);
    this.state = { phase: 'closed', reason };
    this.intent = { kind: 'idle' };
    this.actions.reset();
    if (this.timer) this.options.clock.clearInterval(this.timer);
    this.timer = undefined;
    this.cleanup?.();
    this.cleanup = undefined;
    if (previous.phase === 'playing' || previous.phase === 'connecting') previous.socket.close();
  }
}

/**
 * The event that answers a base press of this player, or null. A refusal or denial names the player; a door or a panel is the
 * one the press worked on; an escape step by the player answers it; a hazard answers with its own kind, or refuses the player.
 */
function baseAnswer(event: GameEvent, selfId: number, target: BaseUse): { outcome: string; reason: string } | null {
  if (event.k === 'refused' && event.id === selfId) return { outcome: 'refused', reason: `Refused: ${event.why}` };
  if (event.k === 'denied' && event.id === selfId) return { outcome: 'denied', reason: `The card was denied at ${target.place}` };
  if (event.k === 'door' && event.index === target.door) return { outcome: 'door', reason: `${target.place} moved` };
  if (event.k === 'power' && target.answer === 'restore') return { outcome: 'power', reason: event.on === 1 ? 'Power is on' : 'Power is out' };
  if (event.k === 'hazard' && event.ev.kind === 'refused') return { outcome: 'refused', reason: `Refused: ${event.ev.why}` };
  if (event.k === 'hazard' && target.system === 'hazard' && event.ev.kind === HAZARD_ANSWER_EVENT[target.answer]) return { outcome: 'hazard', reason: `${target.place} answered` };
  if (target.system === 'escape' && 'by' in event && event.by === selfId) return { outcome: event.k, reason: `${target.place}: ${event.k}` };
  return null;
}
