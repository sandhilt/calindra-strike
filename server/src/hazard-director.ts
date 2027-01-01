import {
  DRIP_DEPTH_UNITS, DRIP_DOSE, DRIP_DOSE_CAP, DRIP_FALLING_MAX, DRIP_FIRST_TICKS, DRIP_GAP_MIN_TICKS, DRIP_GAP_SPREAD_TICKS,
  dripCeiling, dripSources, fallingCount, inBox, pickDripSpot, stepDrips, type Drip,
  RESTING_MINE_LIGHTS, stepMineLights, type MineLightsState,
  AIR_MAX_TICKS, blockedSite, CASK_PEAK, RESTING_ACCIDENTS, RESTING_DUCT, RESTING_FLOOD, RESTING_LAVA, RESTING_LIGHTNING, RESTING_MINE,
  RESTING_NITROGEN, RESTING_QUAKE, RESTING_SHOCK, SEEP_PEAK, SHOCK_SLOW_SPEED, SHOCK_HIT_HP, SHOCK_ZOMBIE_STUN_TICKS, SHORT_TIMING,
  SPILL_TIMING, TICK_RATE, blazeDamage, caskLevel, cutShock, coldSpeed, contaminated, digRubble, ductEffect, fireDamage, inCloud,
  hailDamagePerHit, insideBox, isSubmerged, lavaDamage, radiationAt, reachesPerson, reachesZombie, restingSeal, seepLevel, shockPerson, shockPulsing,
  shockRadius, shockZombie, spillLevel, stepAccidents, stepAir, stepCold, stepDose, stepDuct, stepFlood, stepFreeze, stepLava,
  stepLightning, stepMinefield, stepNitrogen, stepQuake, stepShock, stepShort, stepSpill, startLeak, startSpill, startShort, shootMine as shootMineFuse,
  surfaceAt, toggleValve, ventIn, wadeSpeed, hazardChoice, hazardRows, type AccidentState, type BarrierBox, type BaseHazards, type HazardTarget, type BodyHazard, type DuctKind,
  type DuctState, type FloodState, type HazardCause, type HazardChoice, type HazardEvent, type HazardRows, type HazardState, type HazardWorld, type LavaState,
  type LightningState, type MineState, type NitrogenState, type QuakeState, type RadSource, type RoomSeal, type RoomSealStep,
  type ShockSpot, type ShockState, type Vec3,
} from '@calindra-strike/shared';

/**
 * The base's hazards for one round: the eleven rules of `shared/src/base/hazards/` joined into one state. The server asks it
 * three things: `step` once a tick (the timers, the damage, the orders for other systems), `use` and `shoot*` when a player
 * acts, and `snapshot` for the wire. It reads no clock and no `Game`: `random` comes in through `reset`, and the tick is
 * counted here.
 */

/** A body the hazards act on: a living person who can be hurt, or a zombie. Callers pass only those. */
export interface HazardBody extends Vec3 {
  readonly id: number;
  readonly zombie: boolean;
  /** A zombie that is up and can act. A person is always awake. */
  readonly awake: boolean;
  /** Walking, not down on the floor. */
  readonly onFoot: boolean;
  readonly crouched: boolean;
  /** Stands in a lift cab. The steel platforms are checked here. */
  readonly sheltered: boolean;
  /** A person who is neither ill nor falling: the only one dose can make ill. */
  readonly healthy: boolean;
}

export interface HazardInput {
  /** The first zombie is up: the round's timers run. */
  readonly active: boolean;
  /** The base has power (the base director's answer). */
  readonly powered: boolean;
  /** The weather is a storm this tick. */
  readonly storm: boolean;
  /** Radiation carried by open-air rain, already faded by weather blending. */
  readonly weatherRadiation?: number;
  /** Hail level on open ground, already faded by weather blending. */
  readonly weatherHail?: number;
  readonly bodies: readonly HazardBody[];
  /** How much faster the disasters' countdowns run this tick: 1 when calm, see `disasterPace`. */
  readonly pace?: number;
  /** Whether a roof covers a point: roofed bodies and spots are safe from lightning. */
  readonly roofed: (at: Vec3) => boolean;
  /** Whether a solid stands within `units` above a point: a drip spot under one is refused. */
  readonly solidAbove: (at: Vec3, units: number) => boolean;
  /** Whether nothing solid stands between two points: a mine's blast stops at a wall. */
  readonly clear: (from: Vec3, to: Vec3) => boolean;
}

export interface HazardPlayer extends Vec3 {
  readonly id: number;
  readonly zombie: boolean;
}

/** What a hazard does to a body this tick. Instant damage is already whole; the rest is per tick. */

export interface HazardHarm {
  readonly target: number;
  readonly damage: number;
  readonly cause: HazardCause;
}

/** What another system must do. The game applies them; the hazards never touch a player. */
export type HazardOrder =
  | { readonly kind: 'blackout' }
  | { readonly kind: 'seal-room'; readonly room: number }
  | { readonly kind: 'open-room'; readonly room: number }
  | { readonly kind: 'contaminate'; readonly target: number }
  | { readonly kind: 'freeze'; readonly target: number; readonly ticks: number }
  | { readonly kind: 'stun'; readonly target: number; readonly ticks: number }
  | { readonly kind: 'throw'; readonly target: number; readonly x: number };

export interface HazardStep {
  readonly events: readonly HazardEvent[];
  readonly harm: readonly HazardHarm[];
  readonly orders: readonly HazardOrder[];
}

export interface HazardDirectorOptions {
  readonly places: BaseHazards;
}

/* Tuning and the owner's rules' numbers that have no home in the rule modules. */

/** The quake crushes whoever stands under the rubble for this much (owner's rules, section 5). */
const CRUSH_HP = 45;
/** Zombies set mines off only beyond the base's walls, on any of the four sides (half sizes, world units). */
const MINE_WALLS = { halfX: 2459, halfZ: 1922 };
/** A cask's puddle reaches this far (owner's rules, section 3.2). */
const CASK_RADIUS_UNITS = 150;
/** The mine's lamps check only for a person on foot below this height (owner's rules, section 13; the preview's `me.y < -800`). */
const MINE_DEPTH_UNITS = -800;
/** An accident is not picked within this of a hot source, and a source counts when stronger than this (owner's rules, section 12). */
const HOT_MARGIN_UNITS = 80;
const HOT_LEVEL = 0.05;
const HOT_HEIGHT_UNITS = 60;
/** The duct a crouched person sets off lies this far ahead, within this height (owner's rules, section 8). */
const DUCT_AHEAD_MIN_UNITS = 95;
const DUCT_AHEAD_MAX_UNITS = 560;
const DUCT_AHEAD_HEIGHT_UNITS = 240;
/** A person's dose and cold top out at this percent. */
const FULL_PERCENT = 100;
/** Survivor hit spacing keeps a dash between roofs survivable at full strength. */
const HAIL_SURVIVOR_MIN_INTERVAL_SECONDS = 1.5;
const HAIL_SURVIVOR_INTERVAL_SPREAD_SECONDS = 0.5;
const HAIL_ZOMBIE_INTERVAL_SECONDS = 0.8;
/** Hail wears down exposed zombies over a sustained exposure. */
const HAIL_ZOMBIE_DAMAGE_HP = 12;
/** Drowning takes the whole life: no hazard gives a number for it, so the game just sees a lethal blow. */
const DROWN_DAMAGE = Number.POSITIVE_INFINITY;
/** A blackout starts by itself: there is no preview value, so these are tuning values. */
const BLACKOUT_FIRST_TICKS = 200 * TICK_RATE;
const BLACKOUT_GAP_MIN_TICKS = 180 * TICK_RATE;
const BLACKOUT_GAP_SPREAD_TICKS = 120 * TICK_RATE;
/** Two big events (quake, lava, the fire seal, the valve opening) never start within this many ticks. */
const BIG_SPACING_TICKS = TICK_RATE;

/** The per-body numbers the hazards keep, mutable while a tick works on them. */
interface BodyTally {
  dose: number;
  cold: number;
  air: number;
  ice: number;
  stun: number;
  slow: number;
}

interface Out {
  readonly events: HazardEvent[];
  readonly harm: HazardHarm[];
  readonly orders: HazardOrder[];
}

interface Zap {
  readonly spot: ShockSpot;
  readonly radius: number;
  readonly pulsing: boolean;
}

/** The countdown after `extra` faster ticks: never below 1, so the event comes on this tick rather than never. */
const hastenNext = (next: number, extra: number): number => Math.max(1, next - extra);

const unseeded = (): number => {
  throw new Error('HazardDirector: call reset(random) before the first step');
};

const restingTally = (): BodyTally => ({ dose: 0, cold: 0, air: AIR_MAX_TICKS, ice: 0, stun: 0, slow: 0 });

const isRest = (t: BodyTally): boolean =>
  t.dose === 0 && t.cold === 0 && t.air === AIR_MAX_TICKS && t.ice === 0 && t.stun === 0 && t.slow === 0;

const horizontal = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.z - b.z);
const distance3 = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const DUCT_CAUSE: Readonly<Record<DuctKind, HazardCause>> = { fire: 'fire', steam: 'burn', shock: 'shock', cold: 'cold', rad: 'radiation' };

export interface BotHazards {
  dose(id: number): number;
  unsafe(at: Vec3): boolean;
  readonly warning?: BarrierBox;
}

/** The rules for one round, joined: `reset` at the round start, then `step` every tick. */
export class HazardDirector {
  /** One view per tick, sharing the sources and roof test used to apply damage. */
  botHazards?: BotHazards;

  private readonly places: BaseHazards;
  /** Where each wreck lands: the rule and the blaze work from the ground, not from the pole or the wall. */
  private readonly wreckLandings: readonly Vec3[];
  private random: () => number = unseeded;
  private flood: FloodState = RESTING_FLOOD;
  private short: RoomSeal = restingSeal(SHORT_TIMING);
  private spill: RoomSeal = restingSeal(SPILL_TIMING);
  private shock: ShockState = RESTING_SHOCK;
  private quake: QuakeState = RESTING_QUAKE;
  private lava: LavaState = RESTING_LAVA;
  private duct: DuctState = RESTING_DUCT;
  private nitrogen: NitrogenState = RESTING_NITROGEN;
  private accidents: AccidentState = RESTING_ACCIDENTS;
  private mines: readonly MineState[];
  private lightning: LightningState = RESTING_LIGHTNING;
  private drips: readonly Drip[] = [];
  /** Ticks to the next drip of each person underground. */
  private readonly dripTimers = new Map<number, number>();
  /** Drips that hit each person this tick: the dose takes them. */
  private readonly dripHits = new Map<number, number>();
  private lamps: MineLightsState = RESTING_MINE_LIGHTS;
  private blackoutNext = BLACKOUT_FIRST_TICKS;
  private readonly bodies = new Map<number, BodyHazard>();
  private readonly shockReady = new Map<number, number>();
  private readonly hailReady = new Map<number, number>();
  private tick = 0;
  /** Ticks the round has been running: the seeps' clock. */
  private activeTicks = 0;
  private lastBigTick = Number.NEGATIVE_INFINITY;
  private powered = true;
  /** Extra countdown ticks this tick, from the pace; set by `step`. */
  private extra = 0;
  /** The part of a tick the pace has not yet turned into a whole extra tick. */
  private paceCarry = 0;

  constructor({ places }: HazardDirectorOptions) {
    this.places = places;
    this.wreckLandings = places.wrecks.map((wreck) => wreck.at);
    this.mines = places.mines.map(() => RESTING_MINE);
  }

  /** A new round: everything starts at rest, and `random` is the source for the round's timers. */
  reset(random: () => number): void {
    this.random = random;
    this.flood = RESTING_FLOOD;
    this.short = restingSeal(SHORT_TIMING);
    this.spill = restingSeal(SPILL_TIMING);
    this.shock = RESTING_SHOCK;
    this.quake = RESTING_QUAKE;
    this.lava = RESTING_LAVA;
    this.duct = RESTING_DUCT;
    this.nitrogen = RESTING_NITROGEN;
    this.accidents = RESTING_ACCIDENTS;
    this.mines = this.places.mines.map(() => RESTING_MINE);
    this.lightning = RESTING_LIGHTNING;
    this.drips = [];
    this.dripTimers.clear();
    this.lamps = RESTING_MINE_LIGHTS;
    this.blackoutNext = BLACKOUT_FIRST_TICKS;
    this.botHazards = undefined;
    this.bodies.clear();
    this.shockReady.clear();
    this.hailReady.clear();
    this.tick = 0;
    this.activeTicks = 0;
    this.lastBigTick = Number.NEGATIVE_INFINITY;
    this.powered = true;
    this.extra = 0;
    this.paceCarry = 0;
  }

  /** One tick of every rule. Nothing happens, and nothing hurts, before the round is active. */
  step(input: HazardInput): HazardStep {
    this.tick++;
    this.powered = input.powered;
    this.extra = input.active ? this.extraTicks(input.pace ?? 1) : 0;
    if (input.active) this.activeTicks++;
    const out: Out = { events: [], harm: [], orders: [] };
    const { bodies, active } = input;
    const onFoot = active && bodies.some((b) => !b.zombie && b.onFoot);
    const sources = this.radiationSources();
    const zap = this.zap();

    this.dripHits.clear();
    this.flood = stepFlood(this.flood);
    this.stepDrips(input, out);
    this.stepLamps(bodies, active, out);
    this.stepAccidents(bodies, onFoot, sources, out);
    this.stepQuake(bodies, onFoot, out);
    this.stepLava(onFoot, out);
    this.stepShortCircuit(onFoot, out);
    this.stepSpill(onFoot, out);
    this.stepShock(bodies, onFoot, out);
    this.stepDuctEvents(bodies, active, out);
    this.stepNitrogen(bodies, active, out);
    this.stepMines(input, out);
    this.stepLightning(input, out);
    this.stepBlackout(onFoot, out);
    const seal = this.short.phase === 'warning' ? this.short : this.spill;
    const warning = seal.phase === 'warning' ? this.places.rooms[seal.room] : undefined;
    const weather = (input.weatherRadiation ?? 0) > 0 || (input.weatherHail ?? 0) > 0;
    this.botHazards = active ? {
      warning,
      dose: id => this.bodies.get(id)?.dose ?? 0,
      unsafe: at => (warning !== undefined && insideBox(warning, at)) || radiationAt(sources, at) > 0
        || spillLevel(this.spill, this.places.rooms, at) > 0 || (weather && !input.roofed(at)),
    } : undefined;
    if (active) for (const b of bodies) this.affect(b, sources, zap, out, input);
    return { events: out.events, harm: out.harm, orders: out.orders };
  }

  /** What USE does for this player now, or null. A rival USE action nearer than every place wins. */
  interactionFor(player: HazardPlayer, rival?: number): HazardChoice | null {
    return hazardChoice(this.places, this.world(), player, rival);
  }

  /** Resolves a fresh USE press with `interactionFor` and applies it. */
  use(player: HazardPlayer, rival?: number): HazardEvent[] {
    const choice = this.interactionFor(player, rival);
    if (!choice) return [];
    const { answer } = choice;
    switch (answer.kind) {
      case 'cut':
        return this.cutLoose();
      case 'valve':
        return this.turnValve();
      case 'dig':
        return this.dig(answer.site);
    }
  }

  /** A bullet hit something of the base. */
  shoot({ kind, index }: HazardTarget): HazardEvent[] {
    if (kind === 'tank') return this.shootTank(index);
    if (kind === 'breaker') return this.shootBreaker(index);
    this.shootMine(index);
    return [];
  }

  /** A shot at a mine sets its fuse off. Nothing happens before the round. */
  shootMine(index: number): void {
    if (this.activeTicks === 0) return;
    this.mines = shootMineFuse(this.mines, index);
  }

  /** A shot at a nitrogen tank opens a leak in its room. */
  shootTank(index: number): HazardEvent[] {
    if (this.activeTicks === 0) return [];
    const step = startLeak(this.nitrogen, this.places.nitrogenTanks[index].room);
    this.nitrogen = step.state;
    return step.events.map((e): HazardEvent => (e.kind === 'leaked'
      ? { kind: 'nitrogen', phase: 'leaked', room: e.room }
      : { kind: 'refused', why: 'busy' }));
  }

  /** A shot at a fuse box starts a short circuit in the room it feeds. */
  shootBreaker(index: number): HazardEvent[] {
    const room = this.places.breakers[index].room;
    if (this.activeTicks === 0 || room === null) return [];
    if (!this.bigOpen()) return [{ kind: 'refused', why: 'busy' }];
    const step = startShort(this.short, room, { powered: this.powered, blocked: this.spill.phase !== 'idle' });
    this.short = step.state;
    if (step.events.some((e) => e.kind === 'warned')) this.startBig();
    return step.events.map((e): HazardEvent => (e.kind === 'warned'
      ? { kind: 'seal', by: 'short', room, phase: 'warned' }
      : { kind: 'refused', why: 'busy' }));
  }

  /** The reactor went past its limit: radiation leaks into its room, unless another room is already shut. */
  leakRoom(room: number): HazardEvent[] {
    const step = startSpill(this.spill, room, { powered: true, blocked: this.short.phase !== 'idle' });
    this.spill = step.state;
    return step.events.flatMap((e): HazardEvent[] => (e.kind === 'warned' ? [{ kind: 'seal', by: 'spill', room, phase: 'warned' }] : []));
  }

  /** Clean water washes radiation and cold off a person. */
  cleanse(id: number): void {
    const t = this.bodies.get(id);
    if (t) this.bodies.set(id, { ...t, dose: 0, cold: 0 });
  }

  clearDose(id: number): void {
    const t = this.bodies.get(id);
    if (t) this.bodies.set(id, { ...t, dose: 0 });
  }

  /** A person's forgotten state, when they die or leave: their dose, cold and shock go with them. */
  forget(id: number): void {
    this.bodies.delete(id);
    this.shockReady.delete(id);
    this.dripTimers.delete(id);
    this.hailReady.delete(id);
  }

  /** How far a person's walking is slowed by cold and by a shock: 1 when not slowed. */
  speedShare(id: number): number {
    const t = this.bodies.get(id);
    if (!t) return 1;
    return coldSpeed(t.cold) * (t.slow > 0 ? SHOCK_SLOW_SPEED : 1);
  }

  /** What the hazards put in the way now: the rubble that has landed. */
  solids(): BarrierBox[] {
    const site = blockedSite(this.quake);
    return site === null ? [] : [this.places.rubble[site]];
  }

  /** A frozen or stunned zombie does nothing at all. */
  helpless(id: number): boolean {
    const t = this.bodies.get(id);
    return t !== undefined && (t.ice > 0 || t.stun > 0);
  }

  /** Walking speed at a player's place, 0 to 1: water, cold and a shock slow a person down. */
  paceOf(id: number, at: Vec3): number {
    return this.helpless(id) ? 0 : this.speedShare(id) * wadeSpeed(this.places.water, this.flood, at);
  }

  /** The rows a client needs: only what is not at rest. */
  snapshot(): HazardRows {
    return hazardRows(this.state());
  }

  private state(): HazardState {
    return {
      ...this.world(),
      flood: this.flood,
      short: this.short,
      spill: this.spill,
      lava: this.lava,
      duct: this.duct,
      nitrogen: this.nitrogen,
      accidents: this.accidents,
      mines: this.mines,
      lightning: this.lightning,
      drips: this.drips,
      lamps: this.lamps,
      bodies: [...this.bodies.values()],
    };
  }

  private world(): HazardWorld {
    return { active: this.activeTicks > 0, shock: this.shock, quake: this.quake };
  }

  /* The big events: quake, lava, the fire seal and the valve never start within a second of one another. */

  private bigOpen(): boolean {
    return this.tick - this.lastBigTick >= BIG_SPACING_TICKS;
  }

  private startBig(): void {
    this.lastBigTick = this.tick;
  }

  /* Timers and their starts. Each one counts only while `onFoot`, as the preview does, and a start it fires while one of
     its own events runs is refused by the rule module itself. */

  /** The countdown to the next event, hastened on a tick its rule counts. A running event keeps its own length. */
  private hasten<S extends { readonly next: number }>(timer: S, counting: boolean): S {
    return counting && this.extra > 0 ? { ...timer, next: hastenNext(timer.next, this.extra) } : timer;
  }

  /** Whole extra countdown ticks for this tick. The fraction carries on, so a pace of 1.5 adds one every other tick. */
  private extraTicks(pace: number): number {
    this.paceCarry += Math.max(0, pace - 1);
    const whole = Math.floor(this.paceCarry);
    this.paceCarry -= whole;
    return whole;
  }

  private stepAccidents(bodies: readonly HazardBody[], onFoot: boolean, sources: readonly RadSource[], out: Out): void {
    const step = stepAccidents(this.hasten(this.accidents, onFoot), {
      active: onFoot,
      bodies,
      wrecks: this.wreckLandings,
      casks: this.places.casks,
      hot: (at) => this.hot(at, sources),
      random: this.random,
    });
    this.accidents = step.state;
    for (const e of step.events) {
      out.events.push({ kind: 'accident', phase: e.kind, accident: e.accident, spot: e.spot });
    }
  }

  private stepQuake(bodies: readonly HazardBody[], onFoot: boolean, out: Out): void {
    const running = this.quake.shake !== null;
    const active = onFoot && (running || this.bigOpen());
    const step = stepQuake(this.hasten(this.quake, active), {
      active,
      sites: this.places.rubble,
      bodies,
      random: this.random,
    });
    this.quake = step.state;
    for (const e of step.events) {
      if (e.kind === 'started') {
        this.startBig();
        out.events.push({ kind: 'quake', phase: 'started' });
      } else if (e.kind === 'ended') {
        out.events.push({ kind: 'quake', phase: 'ended' });
      } else if (e.kind === 'fell') {
        out.events.push({ kind: 'rubble', phase: 'fell', site: e.site, left: 0 });
      } else if (e.kind === 'crushed') {
        const target = bodies[e.body].id;
        out.harm.push({ target, damage: CRUSH_HP, cause: 'cave-in' });
        out.orders.push({ kind: 'throw', target, x: e.x });
      }
    }
  }

  private stepLava(onFoot: boolean, out: Out): void {
    const running = this.lava.clock !== null;
    const active = onFoot && (running || this.bigOpen());
    const step = stepLava(this.hasten(this.lava, active), { active, flood: this.flood.level, random: this.random });
    this.lava = step.state;
    for (const e of step.events) {
      if (e.kind === 'erupted') this.startBig();
      out.events.push({ kind: 'lava', phase: e.kind });
    }
  }

  private stepShortCircuit(onFoot: boolean, out: Out): void {
    const running = this.short.phase !== 'idle';
    const active = onFoot && (running || this.bigOpen());
    const step = stepShort(this.hasten(this.short, active), {
      active,
      powered: this.powered,
      blocked: this.spill.phase !== 'idle',
      flooding: this.flood.filling,
      rooms: this.places.rooms,
      random: this.random,
    });
    this.short = step.state;
    if (step.events.some((e) => e.kind === 'warned')) this.startBig();
    this.sealEvents('short', step, out);
  }

  private stepSpill(onFoot: boolean, out: Out): void {
    const step = stepSpill(this.hasten(this.spill, onFoot), {
      active: onFoot,
      powered: this.powered,
      blocked: this.short.phase !== 'idle',
      flooding: this.flood.filling,
      rooms: this.places.rooms,
      random: this.random,
    });
    this.spill = step.state;
    this.sealEvents('spill', step, out);
  }

  /** Doors shut and open again: the orders go to the base, the events to the wire. */
  private sealEvents(by: 'short' | 'spill', step: RoomSealStep, out: Out): void {
    for (const e of step.events) {
      if (e.kind === 'warned' || e.kind === 'sealed' || e.kind === 'opened') {
        out.events.push({ kind: 'seal', by, room: e.room, phase: e.kind });
        if (e.kind === 'sealed') out.orders.push({ kind: 'seal-room', room: e.room });
        if (e.kind === 'opened') out.orders.push({ kind: 'open-room', room: e.room });
      }
    }
  }

  private stepShock(bodies: readonly HazardBody[], onFoot: boolean, out: Out): void {
    const before = this.shock;
    const spot = before.phase === 'idle' ? this.nearestCable(bodies) : 0;
    const step = stepShock(this.hasten(before, onFoot), { active: onFoot, powered: this.powered, spot, random: this.random });
    this.shock = step.state;
    for (const e of step.events) {
      if (e.kind === 'loosed') out.events.push({ kind: 'shock', phase: 'loose', spot: e.spot });
      if (e.kind === 'ended' && before.phase === 'loose') {
        out.events.push({ kind: 'shock', phase: 'ended', spot: before.spot });
      }
    }
  }

  private stepDuctEvents(bodies: readonly HazardBody[], active: boolean, out: Out): void {
    const crawler = active ? bodies.find((b) => !b.zombie && b.onFoot && b.crouched && this.inDuct(b)) : undefined;
    const spot = crawler ? this.ductAhead(crawler) : null;
    const before = this.duct;
    const step = stepDuct(this.duct, { active: spot !== null, spot: spot ?? 0, random: this.random });
    this.duct = step.state;
    for (const e of step.events) {
      if (e.kind === 'started') out.events.push({ kind: 'duct', phase: 'started', spot: e.spot, ductKind: e.ductKind });
      if (e.kind === 'ended' && before.phase === 'running') {
        out.events.push({ kind: 'duct', phase: 'ended', spot: before.spot, ductKind: before.kind });
      }
    }
  }

  private stepNitrogen(bodies: readonly HazardBody[], active: boolean, out: Out): void {
    const before = this.nitrogen;
    const people = bodies.filter((b) => !b.zombie);
    const step = stepNitrogen(this.hasten(before, active), { active, rooms: this.places.nitrogenRooms, bodies: people, random: this.random });
    this.nitrogen = step.state;
    for (const e of step.events) {
      if (e.kind === 'leaked') out.events.push({ kind: 'nitrogen', phase: 'leaked', room: e.room });
      if (e.kind === 'ended' && before.leak !== null) {
        out.events.push({ kind: 'nitrogen', phase: 'ended', room: before.leak.room });
      }
    }
  }

  private stepMines(input: HazardInput, out: Out): void {
    const { bodies, active } = input;
    const step = stepMinefield(this.places.mines, this.mines, { bodies: active ? bodies : [], walls: MINE_WALLS, random: this.random, clear: input.clear });
    this.mines = step.states;
    for (const e of step.events) {
      if (e.kind === 'fused' || e.kind === 'blast' || e.kind === 'rearmed') {
        out.events.push({ kind: 'mine', phase: e.kind, mine: e.mine });
      }
    }
    for (const hit of step.hits) out.harm.push({ target: bodies[hit.body].id, damage: hit.hp, cause: 'explosion' });
  }

  private stepLightning(input: HazardInput, out: Out): void {
    const step = stepLightning(this.lightning, {
      storm: input.storm && input.active,
      bodies: input.bodies,
      rods: this.places.rods,
      roofed: input.roofed,
      random: this.random,
    });
    this.lightning = step.state;
    for (const e of step.events) {
      out.events.push({ kind: 'lightning', phase: e.kind === 'glow' ? 'glow' : 'struck', x: e.target.at.x, y: e.target.at.y, z: e.target.at.z });
    }
    for (const hit of step.hits) out.harm.push({ target: input.bodies[hit.body].id, damage: hit.hp, cause: 'lightning' });
  }

  /** The base cuts its own power by itself, so the timer lives here and the order goes to the base director. */
  private stepBlackout(onFoot: boolean, out: Out): void {
    if (!this.powered) {
      this.blackoutNext = BLACKOUT_GAP_MIN_TICKS;
      return;
    }
    if (!onFoot) return;
    if (this.extra > 0) this.blackoutNext = hastenNext(this.blackoutNext, this.extra);
    if (this.blackoutNext > 1) {
      this.blackoutNext--;
      return;
    }
    out.orders.push({ kind: 'blackout' });
    this.blackoutNext = BLACKOUT_GAP_MIN_TICKS + Math.round(this.random() * BLACKOUT_GAP_SPREAD_TICKS);
  }

  /* Drips and the mine's lamps. Both are owned here for everybody; a person only sets them off by being underground. */

  /** Each person underground on foot has a timer; when it runs out a drop lands near them, if a spot and a slot are free. */
  private stepDrips(input: HazardInput, out: Out): void {
    const { bodies, active } = input;
    const falling = fallingCount(this.drips);
    const spawned: Drip[] = [];
    for (const b of bodies) {
      if (!active || b.zombie || !b.onFoot || b.y >= DRIP_DEPTH_UNITS) continue;
      const timer = this.dripTimers.get(b.id) ?? DRIP_FIRST_TICKS;
      if (timer > 1) {
        this.dripTimers.set(b.id, timer - 1);
        continue;
      }
      this.dripTimers.set(b.id, DRIP_GAP_MIN_TICKS + Math.round(this.random() * DRIP_GAP_SPREAD_TICKS));
      if (falling + spawned.length >= DRIP_FALLING_MAX) continue;
      const spot = pickDripSpot(this.random, b, this.places.drips, input.solidAbove);
      if (spot) spawned.push({ x: spot.x, z: spot.z, floor: spot.floor, fromY: spot.floor + dripCeiling(spot.floor, spot.x, spot.z), age: 0 });
    }
    const people = bodies.filter((b) => !b.zombie && b.onFoot);
    const step = stepDrips([...this.drips, ...spawned], people);
    this.drips = step.drips;
    for (const target of step.hits) {
      out.events.push({ kind: 'drip', phase: 'hit', target });
      this.dripHits.set(target, (this.dripHits.get(target) ?? 0) + 1);
    }
    for (const drop of step.landed) out.events.push({ kind: 'drip', phase: 'landed', x: drop.x, y: drop.floor, z: drop.z });
  }

  /** The mine's lamps: a person on foot in a tunnel below -800 can set off a failure, as the preview does. */
  private stepLamps(bodies: readonly HazardBody[], active: boolean, out: Out): void {
    const inMine = active
      ? bodies.find((b) => !b.zombie && b.onFoot && b.y < MINE_DEPTH_UNITS && this.places.mineTunnels.some((box) => inBox(box, b.x, b.z)))
      : undefined;
    const step = stepMineLights(this.lamps, { inMine: inMine ?? null, random: this.random });
    this.lamps = step.state;
    if (step.failed && this.lamps.failure) out.events.push({ kind: 'lamps', phase: 'failed', x: this.lamps.failure.x, z: this.lamps.failure.z });
  }

  /* The bodies: what each does to one person or zombie this tick. */

  private affect(b: HazardBody, sources: readonly RadSource[], zap: Zap | null, out: Out, input: HazardInput): void {
    const t = this.tally(b.id);
    if (!b.zombie || b.awake) {
      this.burn(b, out);
      this.lavaHarm(b, out);
    }
    if (zap) this.zapBody(b, zap, t, out);
    this.ductBody(b, t, out);
    this.nitrogenBody(b, t, out);
    if (!b.zombie) {
      const weatherRadiation = input.weatherRadiation ?? 0;
      this.dose(b, t, sources, out, weatherRadiation > 0 && !input.roofed(b) ? weatherRadiation : 0);
      this.drown(b, t, out);
    }
    const weatherHail = input.weatherHail ?? 0;
    this.hail(b, weatherHail > 0 && !input.roofed(b) ? weatherHail : 0, out);
    t.stun = Math.max(0, t.stun - 1);
    t.slow = Math.max(0, t.slow - 1);
    this.store(b.id, t);
  }

  private burn(b: HazardBody, out: Out): void {
    const fire = fireDamage(this.short, this.places.rooms, b, b.crouched && !b.zombie, b.zombie);
    if (fire) this.perTick(out, b.id, fire.hps, 'fire');
    const blaze = blazeDamage(this.accidents, this.wreckLandings, b, { zombie: b.zombie, awake: b.awake });
    if (blaze) this.perTick(out, b.id, blaze.hps, 'burn');
  }

  private lavaHarm(b: HazardBody, out: Out): void {
    const bed = { floorY: this.places.lava.floorY, drains: this.places.lava.drains };
    const sheltered = b.sheltered || this.places.lava.platforms.some((box) => insideBox(box, b));
    const lava = lavaDamage(this.lava, bed, b, { zombie: b.zombie, onFoot: b.onFoot, sheltered });
    if (lava) this.perTick(out, b.id, lava.hps, 'lava');
  }

  private zapBody(b: HazardBody, zap: Zap, t: BodyTally, out: Out): void {
    if (!b.zombie) {
      const ready = this.shockReady.get(b.id) ?? 0;
      const person = shockPerson({ ready }, reachesPerson(zap.spot, zap.radius, b), zap.pulsing, this.tick);
      this.shockReady.set(b.id, person.victim.ready);
      if (person.hit?.kind === 'hit') {
        out.harm.push({ target: b.id, damage: SHOCK_HIT_HP, cause: 'shock' });
        t.slow = Math.max(t.slow, person.hit.slowTicks);
      }
      return;
    }
    if (!b.awake) return;
    const zombie = shockZombie(reachesZombie(zap.spot, zap.radius, b), zap.pulsing);
    if (zombie?.kind !== 'zap') return;
    this.perTick(out, b.id, zombie.hps, 'shock');
    t.stun = Math.max(t.stun, zombie.stunTicks);
    out.orders.push({ kind: 'stun', target: b.id, ticks: zombie.stunTicks });
  }

  private ductBody(b: HazardBody, t: BodyTally, out: Out): void {
    const effect = ductEffect(this.duct, this.places.ducts, b, { zombie: b.zombie, powered: this.powered });
    if (!effect) return;
    this.perTick(out, b.id, effect.hps, DUCT_CAUSE[effect.kind]);
    if (effect.coldPerSecond > 0) t.cold = Math.min(FULL_PERCENT, t.cold + effect.coldPerSecond / TICK_RATE);
    if (effect.dosePerSecond > 0) t.dose = Math.min(FULL_PERCENT, t.dose + effect.dosePerSecond / TICK_RATE);
    if (effect.stun) {
      t.stun = Math.max(t.stun, SHOCK_ZOMBIE_STUN_TICKS);
      out.orders.push({ kind: 'stun', target: b.id, ticks: SHOCK_ZOMBIE_STUN_TICKS });
    }
  }

  private nitrogenBody(b: HazardBody, t: BodyTally, out: Out): void {
    const cloud = inCloud(this.nitrogen, this.places.nitrogenRooms, b);
    if (b.zombie) {
      t.ice = stepFreeze({ ice: t.ice }, cloud).ice;
      if (t.ice > 0) out.orders.push({ kind: 'freeze', target: b.id, ticks: t.ice });
      return;
    }
    const cold = stepCold({ cold: t.cold }, cloud && b.onFoot);
    t.cold = cold.state.cold;
    this.perTick(out, b.id, cold.hps, 'cold');
  }

  private dose(b: HazardBody, t: BodyTally, sources: readonly RadSource[], out: Out, weatherRadiation: number): void {
    const rad = Math.max(weatherRadiation, radiationAt(sources, b), spillLevel(this.spill, this.places.rooms, b));
    for (let hit = this.dripHits.get(b.id) ?? 0; hit > 0; hit--) t.dose = Math.min(DRIP_DOSE_CAP, t.dose + DRIP_DOSE);
    const step = stepDose({ dose: t.dose }, rad, b.onFoot);
    t.dose = step.state.dose;
    if (step.harm) this.perTick(out, b.id, step.harm.hps, 'radiation');
    if (contaminated(t.dose, b.healthy && b.onFoot, this.random)) out.orders.push({ kind: 'contaminate', target: b.id });
  }

  /** The next hit has a deadline so stepping in and out of cover cannot bunch up hits. */
  private hail(b: HazardBody, level: number, out: Out): void {
    if (level <= 0 || !b.onFoot || (b.zombie && !b.awake) || this.tick < (this.hailReady.get(b.id) ?? 0)) return;
    if (b.zombie) {
      this.hailReady.set(b.id, this.tick + Math.round(HAIL_ZOMBIE_INTERVAL_SECONDS * TICK_RATE));
      out.harm.push({ target: b.id, damage: HAIL_ZOMBIE_DAMAGE_HP * level, cause: 'hail' });
      return;
    }
    const interval = HAIL_SURVIVOR_MIN_INTERVAL_SECONDS + this.random() * HAIL_SURVIVOR_INTERVAL_SPREAD_SECONDS;
    this.hailReady.set(b.id, this.tick + Math.round(interval * TICK_RATE));
    out.harm.push({ target: b.id, damage: hailDamagePerHit(b.crouched, level), cause: 'hail' });
  }

  private drown(b: HazardBody, t: BodyTally, out: Out): void {
    const surface = surfaceAt(this.places.water, this.flood, b);
    const air = stepAir(t.air, isSubmerged(surface, b, b.crouched));
    t.air = air.air;
    if (air.events.length === 0) return;
    out.harm.push({ target: b.id, damage: DROWN_DAMAGE, cause: 'air' });
    out.events.push({ kind: 'drown', target: b.id });
  }

  /* Helpers. */

  private perTick(out: Out, target: number, hps: number, cause: HazardCause): void {
    if (hps > 0) out.harm.push({ target, damage: hps / TICK_RATE, cause });
  }

  private tally(id: number): BodyTally {
    const t = this.bodies.get(id);
    return t ? { dose: t.dose, cold: t.cold, air: t.air, ice: t.ice, stun: t.stun, slow: t.slow } : restingTally();
  }

  private store(id: number, t: BodyTally): void {
    if (isRest(t)) {
      this.bodies.delete(id);
      return;
    }
    this.bodies.set(id, { id, ...t });
  }

  /** The loose cable's reach this tick, or null when nothing is loose. */
  private zap(): Zap | null {
    if (this.shock.phase !== 'loose') return null;
    const cable = this.places.cables[this.shock.spot];
    const surface = surfaceAt(this.places.water, this.flood, { x: cable.at.x, y: cable.at.y + 1, z: cable.at.z });
    const wet = surface !== null && surface > cable.at.y + 3;
    const spot: ShockSpot = { x: cable.at.x, y: cable.at.y, z: cable.at.z, wetSurface: wet ? surface : null };
    return { spot, radius: shockRadius(this.shock, wet), pulsing: shockPulsing(this.shock, this.powered) };
  }

  /** The radiation sources of this tick: the hotspots, the seeps and the tipped casks. */
  private radiationSources(): RadSource[] {
    const out: RadSource[] = [];
    const spillRoom = this.spill.phase === 'idle' ? null : this.places.rooms[this.spill.room];
    for (const r of this.places.radiation) {
      const leaking = spillRoom !== null && insideBox(spillRoom, r.at);
      out.push({ x: r.at.x, y: r.at.y, z: r.at.z, radius: r.radius, level: leaking ? r.leaking : r.rest });
    }
    if (this.activeTicks > 0) {
      this.places.seeps.forEach((seep, i) => {
        const level = SEEP_PEAK * seepLevel(i, this.activeTicks);
        if (level > 0) out.push({ x: seep.at.x, y: seep.at.y, z: seep.at.z, radius: seep.radius, level });
      });
    }
    out.push(...dripSources(this.drips));
    for (const a of this.accidents.running) {
      if (a.kind !== 'tip') continue;
      const at = this.places.casks[a.spot];
      const level = CASK_PEAK * caskLevel(a.age);
      if (level > 0) out.push({ x: at.x, y: at.y, z: at.z, radius: CASK_RADIUS_UNITS, level });
    }
    return out;
  }

  /** Whether a point is too hot for a fire or a drum to tip: near a source, or in a room that leaks. */
  private hot(at: Vec3, sources: readonly RadSource[]): boolean {
    if (this.spill.phase !== 'idle' && insideBox(this.places.rooms[this.spill.room], at)) return true;
    if (this.nitrogen.leak !== null && insideBox(this.places.nitrogenRooms[this.nitrogen.leak.room], at)) return true;
    return sources.some((s) => s.level > HOT_LEVEL
      && Math.abs(at.y - s.y) < HOT_HEIGHT_UNITS
      && horizontal(at, s) < s.radius + HOT_MARGIN_UNITS);
  }

  private nearestCable(bodies: readonly HazardBody[]): number {
    const anchor = bodies.find((b) => !b.zombie && b.onFoot) ?? bodies[0];
    if (!anchor) return 0;
    let best = 0;
    this.places.cables.forEach((cable, i) => {
      if (distance3(cable.at, anchor) < distance3(this.places.cables[best].at, anchor)) best = i;
    });
    return best;
  }

  private inDuct(b: HazardBody): boolean {
    return this.places.ducts.some((d) => ventIn(d, b));
  }

  /** The nearest duct spot ahead of a crouched person, or null when none is in reach. */
  private ductAhead(b: HazardBody): number | null {
    let best: number | null = null;
    this.places.ducts.forEach((d, i) => {
      const reach = horizontal(b, d);
      if (reach < DUCT_AHEAD_MIN_UNITS || reach > DUCT_AHEAD_MAX_UNITS || Math.abs(b.y - d.y) >= DUCT_AHEAD_HEIGHT_UNITS) return;
      if (best === null || reach < horizontal(b, this.places.ducts[best])) best = i;
    });
    return best;
  }

  /* Player actions. */

  private cutLoose(): HazardEvent[] {
    const spot = this.shock.phase === 'loose' ? this.shock.spot : 0;
    const step = cutShock(this.shock);
    this.shock = step.state;
    return step.events.map((e): HazardEvent => (e.kind === 'cut'
      ? { kind: 'shock', phase: 'cut', spot }
      : { kind: 'refused', why: 'idle' }));
  }

  private turnValve(): HazardEvent[] {
    if (!this.flood.filling && !this.bigOpen()) return [{ kind: 'refused', why: 'busy' }];
    const toggled = toggleValve(this.flood);
    this.flood = toggled.state;
    if (toggled.state.filling) this.startBig();
    return [{ kind: 'flood', filling: toggled.state.filling }];
  }

  private dig(site: number): HazardEvent[] {
    const step = digRubble(this.quake);
    this.quake = step.state;
    return step.events.map((e): HazardEvent => (e.kind === 'dug'
      ? { kind: 'rubble', phase: 'dug', site, left: e.left }
      : { kind: 'rubble', phase: 'cleared', site, left: 0 }));
  }
}
