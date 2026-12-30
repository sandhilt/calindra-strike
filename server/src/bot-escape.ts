import { type CardAccess, type LyingCard, planDistance, tripTo } from './bot-access.ts';
import {
  boardingReady, CAN_FUEL, FUEL_FULL, gameId, SURVIVOR_TEAM, TICK_RATE,
  type CardId, type EscapeAnswer, type EscapePlace, type EscapeRef, type EscapeState, type Vec3,
} from '@calindra-strike/shared';

/**
 * The escape of the Base Militar, dealt to the survivor bots. `escapeDemands` reads what is missing now from the rule state
 * and its places; `dealEscapeJobs` gives one bot to each unit of it, nearest first, and keeps a bot on its job from tick to
 * tick until the job is done or it stops being needed. Both are pure: the game passes the state in and keeps the result.
 */

/** Priority of each demand, lowest first: the helicopter's call comes before anything it waits for. */
const PRIORITY = {
  codeRed: 0,
  satellite: 1,
  repair: 2,
  part: 4,
  pour: 5,
  can: 6,
  fill: 7,
  civilian: 8,
  lastCall: 9,
} as const;

/** A civilian a bot cannot reach within a minute is tried elsewhere, and comes back later (ticks, from the brief). */
export const CIVILIAN_GIVE_UP_TICKS = 60 * TICK_RATE;
/** Any other place a bot walks to for longer than this is given up (ticks, tuning value). */
export const JOB_GIVE_UP_TICKS = 120 * TICK_RATE;
/** A given-up place is not dealt again for this long (ticks, tuning value). */
export const JOB_BAN_TICKS = 60 * TICK_RATE;
/** A free bot restarts an overheated turret this close to it (units, tuning value). */
export const TURRET_DETOUR_UNITS = 700;
/** Where a bot stands to use the pad: a ring round its centre, inside the reach and outside the helicopter's box (units). */
export const PAD_STAND_RING_UNITS = 128;
/** Where a free bot patrols round the pad until the last call (units, tuning value). */
export const PAD_GUARD_RING_UNITS = 200;
/** A follower farther than this from its guide, or on another floor, is waited for (units, tuning value). */
export const ESCORT_WAIT_UNITS = 260;
export const ESCORT_FLOOR_UNITS = 60;
/** A guide calls another civilian on its way back when they wait this near (units, tuning value). */
export const GATHER_UNITS = 1100;
/** Nobody walks farther than this to a power panel: from the deepest floor the cab they need is the one that stopped (units, tuning value). */
export const POWER_WALK_UNITS = 3500;
/** Leave another runner time to reach a panel before power returns by itself (tuning). */
export const POWER_GIVE_UP_TICKS = 15 * TICK_RATE;
/** Satellite presses land this far below the signal's peak, at most (fraction of the peak, tuning value). */
export const SATELLITE_AIM_ERROR = 0.12;

/** A survivor bot as the deal reads it: where it stands and whether it is able to act. */
export interface EscapeBot {
  readonly id: number;
  readonly team: number;
  readonly alive: boolean;
  readonly state: Vec3 & { readonly fallen: boolean; readonly dropping: boolean };
}

/**
 * What a bot does for the escape. A `use` job walks to the place and presses USE there when the table answers it. With
 * `fetch` set, a card that opens the way lies on the floor and comes first. An
 * `escort` walks its civilians back to the pad. A `stand` and a `guard` keep a free bot at the pad, after the last call and
 * before it. A `power` goes to a panel in a blackout, because the cabs stop with somebody in them.
 */
export type EscapeJob =
  | { readonly kind: 'power'; readonly panel: Vec3 }
  | { readonly kind: 'use'; readonly answer: EscapeAnswer; readonly place: EscapePlace; readonly fetch: LyingCard | null }
  | { readonly kind: 'escort'; readonly pad: Vec3 }
  | { readonly kind: 'stand'; readonly pad: Vec3 }
  | { readonly kind: 'guard'; readonly pad: Vec3 };

/** One answer the escape needs: `open` units for free bots, and `holders` who already do it (a carrier, a filler, the aligner). */
export interface Demand {
  readonly answer: EscapeAnswer;
  readonly sites: readonly EscapePlace[];
  readonly holders: readonly number[];
  readonly open: number;
  readonly priority: number;
}

export interface EscapeDemands {
  readonly demands: readonly Demand[];
  /** Survivors who guide a civilian now: they stay with their followers. */
  readonly guides: readonly number[];
  /** The last call has been pressed and the helicopter is waiting for the survivors on the pad. */
  readonly lastCallStarted: boolean;
}

/** The deal of one tick, and what carries over to the next: each bot's job, since when, and the places given up for a while. */
export interface EscapeDeal {
  readonly jobs: ReadonlyMap<number, EscapeJob>;
  readonly since: ReadonlyMap<number, number>;
  /** Place key -> tick until which the place is not dealt. */
  readonly bans: ReadonlyMap<string, number>;
}

export const NO_ESCAPE_DEAL: EscapeDeal = { jobs: new Map(), since: new Map(), bans: new Map() };

/** Stable name of a place, for the bans and for the keep-or-drop check. */
export function refKey(ref: EscapeRef): string {
  switch (ref.kind) {
    case 'console':
    case 'turret':
    case 'code-red':
    case 'tank':
      return `${ref.kind}:${ref.index}`;
    case 'part':
      return `part:${ref.part}`;
    case 'can':
    case 'civilian':
      return `${ref.kind}:${ref.id}`;
    case 'satellite':
    case 'pad':
      return ref.kind;
  }
}

/** A place a bot may share with another bot: the pad and the tanks take any number, every other place takes one. */
const shareable = (answer: EscapeAnswer): boolean => answer === 'repair' || answer === 'pour' || answer === 'last-call' || answer === 'fill-can';

export function jobKeyOf(job: EscapeJob): string {
  switch (job.kind) {
    case 'use':
      return `${job.answer}|${refKey(job.place.ref)}${job.fetch ? `|${job.fetch.card}` : ''}`;
    case 'power':
      return `power|${job.panel.x},${job.panel.y},${job.panel.z}`;
    case 'escort':
    case 'stand':
    case 'guard':
      return job.kind;
  }
}

function nearestSite(from: Vec3, sites: readonly EscapePlace[]): EscapePlace | null {
  let best: EscapePlace | null = null;
  let bestD = Infinity;
  for (const site of sites) {
    const d = planDistance(from, site.at);
    if (d < bestD) {
      best = site;
      bestD = d;
    }
  }
  return best;
}

/** What the escape needs now. Before the reboot only the Code Red call and a satellite that blocks it are needed. */
export function escapeDemands(state: EscapeState, places: readonly EscapePlace[]): EscapeDemands {
  const demands: Demand[] = [];
  const guides: number[] = [];
  if (!state.active) return { demands, guides, lastCallStarted: false };
  const sitesOf = (match: (ref: EscapeRef) => boolean): EscapePlace[] => places.filter((p) => match(p.ref));
  const pad = sitesOf((r) => r.kind === 'pad');
  const push = (answer: EscapeAnswer, sites: readonly EscapePlace[], holders: readonly number[], open: number, priority: number): void => {
    if (sites.length === 0 || (open === 0 && holders.length === 0)) return;
    demands.push({ answer, sites, holders, open, priority });
  };
  const { helicopter: heli, satellite: sat, supplies } = state;

  const helicopterAway = heli.phase === 'gone' && !sat.pendingCall;
  push('activate-code-red', sitesOf((r) => r.kind === 'code-red'), [], state.codeRed.cooldownTicks === 0 && helicopterAway ? 1 : 0, PRIORITY.codeRed);
  const dish = sitesOf((r) => r.kind === 'satellite');
  if (sat.status === 'down' && (state.rebooted || sat.pendingCall)) {
    const aligner = sat.aligningBy === null ? [] : [gameId(sat.aligningBy)];
    push('align-satellite', dish, aligner, aligner.length === 0 ? 1 : 0, PRIORITY.satellite);
  }
  if (!state.rebooted) return { demands: sortDemands(demands), guides, lastCallStarted: false };

  if (heli.phase === 'broken') {
    const holder = supplies.parts[heli.part];
    push('take-part', sitesOf((r) => r.kind === 'part' && r.part === heli.part), [], holder.kind === 'floor' ? 1 : 0, PRIORITY.part);
    push('repair', pad, holder.kind === 'carried' ? [gameId(holder.by)] : [], 0, PRIORITY.repair);
  }

  if (supplies.percent < FUEL_FULL) {
    const carried = supplies.cans.flatMap((can) => (can.holder.kind === 'carried' ? [gameId(can.holder.by)] : []));
    const fillers = supplies.jobs.filter((job) => job.kind === 'fill').map((job) => gameId(job.by));
    push('pour', pad, carried, 0, PRIORITY.pour);
    let short = Math.ceil((FUEL_FULL - supplies.percent) / CAN_FUEL) - carried.length - fillers.length;
    for (const can of supplies.cans) {
      if (short <= 0) break;
      if (can.holder.kind !== 'floor') continue;
      push('take-can', sitesOf((r) => r.kind === 'can' && r.id === can.id), [], 1, PRIORITY.can);
      short--;
    }
    push('fill-can', sitesOf((r) => r.kind === 'tank'), fillers, Math.max(0, short), PRIORITY.fill);
  }

  for (const civilian of state.civilians.civilians) {
    if (civilian.status === 'wait') {
      push('call-civilian', sitesOf((r) => r.kind === 'civilian' && r.id === civilian.id), [], 1, PRIORITY.civilian);
    } else if (civilian.status === 'follow' && civilian.guide !== null && !guides.includes(gameId(civilian.guide))) {
      guides.push(gameId(civilian.guide));
    }
  }

  const lastCallOpen = heli.phase === 'ok' && heli.takeOffAtTick === null && boardingReady(state) ? 1 : 0;
  push('last-call', pad, [], lastCallOpen, PRIORITY.lastCall);
  return { demands: sortDemands(demands), guides, lastCallStarted: heli.phase === 'ok' && heli.takeOffAtTick !== null };
}

const sortDemands = (demands: Demand[]): Demand[] => demands.toSorted((a, b) => a.priority - b.priority);

interface DealContext {
  readonly free: Map<number, EscapeBot>;
  readonly jobs: Map<number, EscapeJob>;
  readonly since: Map<number, number>;
  readonly bans: Map<string, number>;
  readonly claimed: Set<string>;
  readonly access: CardAccess;
  /** Cards on the floor that a bot already goes to fetch. */
  readonly fetching: Set<CardId>;
  readonly tick: number;
}

/** Site access and hands stay fixed for one deal. Fetch claims change after each assignment. */
function accessForDeal(access: CardAccess): CardAccess {
  const sites = new Map<Vec3, readonly CardId[]>();
  const hands = new Map<number, readonly CardId[]>();
  return {
    lying: access.lying,
    openers(at) {
      const cached = sites.get(at);
      if (cached) return cached;
      const cards = access.openers(at);
      sites.set(at, cards);
      return cards;
    },
    held(id) {
      const cached = hands.get(id);
      if (cached) return cached;
      const cards = access.held(id);
      hands.set(id, cards);
      return cards;
    },
  };
}

/**
 * Deals the escape's jobs for one tick. Holders keep the job they hold. Guides keep their followers. Then each open unit
 * goes to the nearest free bot, a bot keeps the place it was walking to while the place is still needed, and a free bot
 * left over guards the pad (after the reboot), stands on it (once the last call is pressed) or restarts a turret nearby.
 * The operator and dead or fallen bots never get a job. Last call sends every eligible survivor to the pad.
 */
export function dealEscapeJobs(
  input: { readonly state: EscapeState; readonly places: readonly EscapePlace[]; readonly bots: readonly EscapeBot[]; readonly tick: number; readonly operator: number | null; readonly access: CardAccess; readonly panels: readonly Vec3[] },
  previous: EscapeDeal,
): EscapeDeal {
  const { state, places, tick } = input;
  const pad = places.find((p) => p.ref.kind === 'pad');
  if (!state.active || !pad) return NO_ESCAPE_DEAL;
  const { demands, guides, lastCallStarted } = escapeDemands(state, places);
  const free = new Map<number, EscapeBot>();
  for (const bot of input.bots) {
    if (bot.team === SURVIVOR_TEAM && bot.alive && !bot.state.fallen && !bot.state.dropping && bot.id !== input.operator) free.set(bot.id, bot);
  }
  const ctx: DealContext = {
    free, jobs: new Map(), since: new Map(),
    bans: new Map([...previous.bans].filter(([, until]) => until > tick)),
    claimed: new Set(), access: accessForDeal(input.access), fetching: new Set(), tick,
  };
  const sinceFor = (id: number, job: EscapeJob): number => {
    const before = previous.jobs.get(id);
    return before !== undefined && jobKeyOf(before) === jobKeyOf(job) ? (previous.since.get(id) ?? tick) : tick;
  };
  const assign = (id: number, job: EscapeJob, since: number): void => {
    ctx.jobs.set(id, job);
    ctx.since.set(id, since);
    ctx.free.delete(id);
    if (job.kind !== 'use') return;
    if (!shareable(job.answer)) ctx.claimed.add(refKey(job.place.ref));
    if (job.fetch) ctx.fetching.add(job.fetch.card);
  };

  if (lastCallStarted) {
    const stand: EscapeJob = { kind: 'stand', pad: pad.at };
    for (const id of free.keys()) assign(id, stand, sinceFor(id, stand));
    return { jobs: ctx.jobs, since: ctx.since, bans: ctx.bans };
  }

  // Holders keep what they hold: the carrier of a part or a can, the aligner, the filler, the guide of a civilian.
  for (const demand of demands) {
    for (const holder of demand.holders) {
      const bot = ctx.free.get(holder);
      const site = bot && nearestSite(bot.state, demand.sites);
      if (!bot || !site) continue;
      const job: EscapeJob = { kind: 'use', answer: demand.answer, place: site, fetch: null };
      assign(holder, job, sinceFor(holder, job));
    }
  }
  // Restore the cabs before dealing open work. A stuck runner sits out the rest of this blackout.
  if (!state.powered) {
    let best: { id: number; panel: Vec3; cost: number } | undefined;
    for (const bot of free.values()) {
      const id = bot.id;
      if (guides.includes(id) || ctx.bans.has(`power|${id}`)) continue;
      const keeping = previous.jobs.get(id)?.kind === 'power';
      if (keeping && tick - (previous.since.get(id) ?? tick) > POWER_GIVE_UP_TICKS) {
        ctx.bans.set(`power|${id}`, tick + JOB_BAN_TICKS);
        continue;
      }
      for (const panel of input.panels) {
        const distance = planDistance(bot.state, panel);
        const cost = keeping ? distance - POWER_WALK_UNITS : distance;
        if (distance < POWER_WALK_UNITS && (!best || cost < best.cost)) best = { id, panel, cost };
      }
    }
    if (best) {
      const job: EscapeJob = { kind: 'power', panel: best.panel };
      assign(best.id, job, sinceFor(best.id, job));
    }
  }

  const keep = (demand: Demand): number => {
    let open = demand.open;
    for (const [id, before] of previous.jobs) {
      if (open <= 0) break;
      const bot = free.get(id);
      if (!bot || before.kind !== 'use' || before.answer !== demand.answer) continue;
      const guide = guides.includes(id);
      if (guide && demand.answer !== 'call-civilian') continue;
      const site = demand.sites.find((s) => refKey(s.ref) === refKey(before.place.ref));
      if (!site || (ctx.claimed.has(refKey(site.ref)) && !shareable(demand.answer))) continue;
      const trip = tripTo(bot, site.at, ctx.access, ctx.fetching);
      if (!trip || (guide && (trip.fetch || trip.cost >= GATHER_UNITS))) continue;
      const job: EscapeJob = { kind: 'use', answer: demand.answer, place: site, fetch: trip.fetch };
      const since = sinceFor(id, job);
      if (tick - since > giveUpTicks(demand.answer)) {
        ctx.bans.set(banKey(demand.answer, site.ref), tick + JOB_BAN_TICKS);
        continue;
      }
      assign(id, job, since);
      open--;
    }
    return open;
  };

  // Reserve existing calls before a passing guide looks for another follower.
  for (const demand of demands) if (demand.answer === 'call-civilian') keep(demand);
  for (const guide of guides) {
    const bot = ctx.free.get(guide);
    if (!bot) continue;
    const next = nextOnTheWay(ctx, bot, demands);
    if (next) {
      assign(guide, next, sinceFor(guide, next));
      continue;
    }
    assign(guide, { kind: 'escort', pad: pad.at }, sinceFor(guide, { kind: 'escort', pad: pad.at }));
  }

  for (const demand of demands) {
    let open = demand.answer === 'call-civilian' ? demand.open : keep(demand);
    while (open > 0) {
      const pick = nearestPair(ctx, demand);
      if (!pick) break;
      assign(pick.bot.id, { kind: 'use', answer: demand.answer, place: pick.site, fetch: pick.fetch }, tick);
      open--;
    }
  }

  // Free bots: a turret in the way is restarted, and then the pad is held.
  if (state.rebooted) {
    const turrets = places.filter((p) => p.ref.kind === 'turret');
    for (const bot of [...ctx.free.values()]) {
      const turret = nearestSite(bot.state, turrets);
      if (turret && planDistance(bot.state, turret.at) < TURRET_DETOUR_UNITS) {
        const job: EscapeJob = { kind: 'use', answer: 'restart-turret', place: turret, fetch: null };
        turrets.splice(turrets.indexOf(turret), 1);
        assign(bot.id, job, sinceFor(bot.id, job));
        continue;
      }
      const job: EscapeJob = { kind: 'guard', pad: pad.at };
      assign(bot.id, job, sinceFor(bot.id, job));
    }
  }

  return { jobs: ctx.jobs, since: ctx.since, bans: ctx.bans };
}

function giveUpTicks(answer: EscapeAnswer): number {
  return answer === 'call-civilian' ? CIVILIAN_GIVE_UP_TICKS : JOB_GIVE_UP_TICKS;
}

const banKey = (answer: EscapeAnswer, ref: EscapeRef): string => `${answer}|${refKey(ref)}`;

/** Another waiting civilian the guide can call before it turns back: near it, and behind no card it lacks. */
function nextOnTheWay(ctx: DealContext, guide: EscapeBot, demands: readonly Demand[]): Extract<EscapeJob, { kind: 'use' }> | null {
  let best: EscapePlace | null = null;
  let bestCost = GATHER_UNITS;
  for (const { answer, sites } of demands) {
    if (answer !== 'call-civilian') continue;
    for (const site of sites) {
      if (ctx.claimed.has(refKey(site.ref)) || (ctx.bans.get(banKey(answer, site.ref)) ?? 0) > ctx.tick) continue;
      const trip = tripTo(guide, site.at, ctx.access, ctx.fetching);
      if (!trip || trip.fetch || trip.cost >= bestCost) continue;
      best = site;
      bestCost = trip.cost;
    }
  }
  return best && { kind: 'use', answer: 'call-civilian', place: best, fetch: null };
}

/**
 * The free bot and the place of a demand that are nearest to each other, skipping banned and claimed places, and places
 * behind a card the bot neither holds nor can pick up.
 */
function nearestPair(ctx: DealContext, demand: Demand): { bot: EscapeBot; site: EscapePlace; fetch: LyingCard | null } | null {
  let best: { bot: EscapeBot; site: EscapePlace; fetch: LyingCard | null; cost: number } | null = null;
  for (const bot of ctx.free.values()) {
    for (const site of demand.sites) {
      if ((ctx.bans.get(banKey(demand.answer, site.ref)) ?? 0) > ctx.tick) continue;
      if (!shareable(demand.answer) && ctx.claimed.has(refKey(site.ref))) continue;
      const trip = tripTo(bot, site.at, ctx.access, ctx.fetching);
      if (trip && (!best || trip.cost < best.cost)) best = { bot, site, fetch: trip.fetch, cost: trip.cost };
    }
  }
  return best;
}
