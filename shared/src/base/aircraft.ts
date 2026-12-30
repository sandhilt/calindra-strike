import { TICK_RATE } from '../constants.ts';
import type { Vec3 } from '../math.ts';

/**
 * Scheduled fly-overs and falling aircraft (jet pair and helicopter). A crash travels from the passing aircraft (or
 * an approach offset), warns 3 s before impact, deals blast and fire damage to actors nearby, and leaves a solid
 * wreck box that burns, smokes, sinks and disappears.
 */
export type AircraftKind = 'jet' | 'heli';
export type CrashZone = 'base' | 'desert';
export type CrashPhase = 'falling' | 'burning' | 'smoking' | 'sinking';

export interface CrashBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface AircraftActor extends Vec3 {
  readonly id: string;
  readonly isZombie: boolean;
  readonly alive: boolean;
}

export interface FlyoverState {
  readonly kind: AircraftKind;
  readonly active: boolean;
  /** Countdown to the next pass while `!active`. */
  readonly nextTicks: number;
  /** Progress along the flight path from `-halfPath` to `+halfPath`. */
  readonly u: number;
  readonly yaw: number;
  readonly height: number;
  readonly crashRolled: boolean;
}

export interface CrashState {
  readonly kind: AircraftKind;
  readonly zone: CrashZone;
  readonly phase: CrashPhase;
  /** Impact position on the ground (y = 0). */
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly startX: number;
  readonly startY: number;
  readonly startZ: number;
  /** Ticks elapsed in the current fall or since impact. */
  readonly elapsedTicks: number;
  readonly fallDurationTicks: number;
  readonly warned: boolean;
  /** True while the wreck leaves a solid box on the ground (impact until removal). */
  readonly solid: boolean;
}

export interface AircraftState {
  readonly flyovers: Readonly<Record<AircraftKind, FlyoverState>>;
  readonly crashes: Readonly<Record<AircraftKind, CrashState | null>>;
  /** The first rescue helicopter landing of a round never crashes. */
  readonly firstRescueSafe: boolean;
}

export interface AircraftStepInput {
  readonly tick: number;
  /** False during the calm before the first zombie rises: timers, passes and crashes pause. */
  readonly active: boolean;
  readonly bounds: CrashBounds;
  readonly actors: readonly AircraftActor[];
  readonly random: () => number;
  /** Optional world-clearance predicate used when choosing a crash site. */
  readonly isSpotClear?: (x: number, z: number) => boolean;
}

export type AircraftEvent =
  | { readonly type: 'flyoverStarted'; readonly kind: AircraftKind; readonly yaw: number }
  | { readonly type: 'flyoverEnded'; readonly kind: AircraftKind }
  | { readonly type: 'crashStarted'; readonly kind: AircraftKind; readonly zone: CrashZone; readonly x: number; readonly z: number; readonly fallDurationTicks: number }
  | { readonly type: 'crashWarning'; readonly kind: AircraftKind; readonly zone: CrashZone; readonly x: number; readonly z: number; readonly remainingTicks: number }
  | { readonly type: 'crashImpacted'; readonly kind: AircraftKind; readonly zone: CrashZone; readonly x: number; readonly z: number }
  | { readonly type: 'crashImpactDamage'; readonly kind: AircraftKind; readonly actorId: string; readonly isZombie: boolean; readonly damage: number }
  | { readonly type: 'wreckFireDamage'; readonly kind: AircraftKind; readonly actorId: string; readonly isZombie: boolean; readonly damage: number }
  | { readonly type: 'crashPhaseChanged'; readonly kind: AircraftKind; readonly phase: CrashPhase }
  | { readonly type: 'wreckRemoved'; readonly kind: AircraftKind };

export interface AircraftStep {
  readonly state: AircraftState;
  readonly events: readonly AircraftEvent[];
}

export interface RescueCrashResult {
  readonly state: AircraftState;
  readonly crashed: boolean;
  readonly events: readonly AircraftEvent[];
}

export interface WreckBox {
  readonly minX: number;
  readonly minY: number;
  readonly minZ: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly maxZ: number;
}

interface AircraftSpec {
  readonly speedUnitsPerSec: number;
  readonly halfPathUnits: number;
  readonly firstTicks: number;
  readonly minGapTicks: number;
  readonly gapSpanTicks: number;
  readonly crashChance: number;
  readonly startDistUnits: number;
  readonly startHeightUnits: number;
  readonly wreckHalfUnits: number;
}

/** Flight and crash specs per aircraft kind (tuning values matching the approved preview). */
export const AIRCRAFT_SPECS: Readonly<Record<AircraftKind, AircraftSpec>> = {
  jet: {
    speedUnitsPerSec: 2300,
    halfPathUnits: 6500,
    firstTicks: 28 * TICK_RATE,
    minGapTicks: 50 * TICK_RATE,
    gapSpanTicks: 50 * TICK_RATE,
    crashChance: 0.15,
    startDistUnits: 1350,
    startHeightUnits: 960,
    wreckHalfUnits: 72,
  },
  heli: {
    speedUnitsPerSec: 430,
    halfPathUnits: 4300,
    firstTicks: 55 * TICK_RATE,
    minGapTicks: 70 * TICK_RATE,
    gapSpanTicks: 60 * TICK_RATE,
    crashChance: 0.12,
    startDistUnits: 950,
    startHeightUnits: 660,
    wreckHalfUnits: 64,
  },
};

export const AIRCRAFT_KINDS: readonly AircraftKind[] = ['jet', 'heli'];
/** Path coordinate where a passing aircraft rolls once for a crash (units, tuning). */
export const AIRCRAFT_CRASH_TRIGGER_U = -1400;
/** Chance a rolled crash lands inside the base instead of the desert (tuning). */
export const AIRCRAFT_CRASH_INSIDE_CHANCE = 0.5;
/** Outer band around the base bounds where desert crashes land (units, tuning). */
export const AIRCRAFT_DESERT_MARGIN_UNITS = 900;
/** Site spacing rules (units, tuning). */
export const AIRCRAFT_MIN_PLAYER_DIST_UNITS = 420;
export const AIRCRAFT_MIN_ORIGIN_DIST_UNITS = 350;
export const AIRCRAFT_MIN_WRECK_DIST_UNITS = 300;
export const AIRCRAFT_SITE_RANDOM_TRIES = 256;
/** Fallback grid spacing when random probes miss (units, tuning). */
export const AIRCRAFT_SITE_GRID_STEP_UNITS = 160;
/** Fall duration bounds (4–6 s, tuning) and impact warning lead time (3 s, tuning). */
export const AIRCRAFT_FALL_MIN_TICKS = 4 * TICK_RATE;
export const AIRCRAFT_FALL_SPAN_TICKS = 2 * TICK_RATE;
export const AIRCRAFT_WARNING_TICKS = 3 * TICK_RATE;
/** Impact blast parameters (tuning). */
export const AIRCRAFT_IMPACT_PLAYER_RADIUS_UNITS = 330;
export const AIRCRAFT_IMPACT_PLAYER_DAMAGE = 140;
export const AIRCRAFT_IMPACT_ZOMBIE_RADIUS_UNITS = 300;
export const AIRCRAFT_IMPACT_ZOMBIE_HEIGHT_UNITS = 35;
export const AIRCRAFT_IMPACT_ZOMBIE_DAMAGE = 2000;
/** Solid wreck height and post-impact timeline (tuning). */
export const AIRCRAFT_WRECK_HEIGHT_UNITS = 48;
export const AIRCRAFT_FIRE_TICKS = 45 * TICK_RATE;
export const AIRCRAFT_FIRE_RADIUS_UNITS = 110;
export const AIRCRAFT_FIRE_DAMAGE_PER_TICK = 24 / TICK_RATE;
export const AIRCRAFT_SMOKE_END_TICKS = 57 * TICK_RATE;
export const AIRCRAFT_SINK_END_TICKS = 59 * TICK_RATE;

const TAU = Math.PI * 2;
const otherKind = (kind: AircraftKind): AircraftKind => (kind === 'jet' ? 'heli' : 'jet');
const rollGapTicks = (spec: AircraftSpec, random: () => number): number =>
  Math.round(spec.minGapTicks + random() * spec.gapSpanTicks);

export function initialAircraftState(): AircraftState {
  return {
    flyovers: {
      jet: { kind: 'jet', active: false, nextTicks: AIRCRAFT_SPECS.jet.firstTicks, u: 0, yaw: 0, height: AIRCRAFT_SPECS.jet.startHeightUnits, crashRolled: false },
      heli: { kind: 'heli', active: false, nextTicks: AIRCRAFT_SPECS.heli.firstTicks, u: 0, yaw: 0, height: AIRCRAFT_SPECS.heli.startHeightUnits, crashRolled: false },
    },
    crashes: { jet: null, heli: null },
    firstRescueSafe: true,
  };
}

export function flyoverPosition(flyover: FlyoverState): Vec3 {
  return { x: Math.cos(flyover.yaw) * flyover.u, y: flyover.height, z: Math.sin(flyover.yaw) * flyover.u };
}

export function crashPosition(crash: CrashState): Vec3 {
  if (crash.phase !== 'falling') return { x: crash.x, y: 0, z: crash.z };
  const t = Math.min(1, crash.elapsedTicks / crash.fallDurationTicks);
  return {
    x: crash.startX + (crash.x - crash.startX) * t,
    y: crash.startY * (1 - t),
    z: crash.startZ + (crash.z - crash.startZ) * t,
  };
}

/** 0 at start of sinking, 1 when the wreck is fully underground. */
export function wreckSinkProgress(crash: CrashState): number {
  if (crash.phase !== 'sinking') return 0;
  return Math.min(1, Math.max(0, (crash.elapsedTicks - AIRCRAFT_SMOKE_END_TICKS) / (AIRCRAFT_SINK_END_TICKS - AIRCRAFT_SMOKE_END_TICKS)));
}

/** World-space solid box for a grounded wreck, or null while falling. */
export function wreckBox(crash: CrashState): WreckBox | null {
  if (!crash.solid) return null;
  const half = AIRCRAFT_SPECS[crash.kind].wreckHalfUnits;
  const sink = wreckSinkProgress(crash) * AIRCRAFT_WRECK_HEIGHT_UNITS;
  return {
    minX: crash.x - half,
    minY: -sink,
    minZ: crash.z - half,
    maxX: crash.x + half,
    maxY: AIRCRAFT_WRECK_HEIGHT_UNITS - sink,
    maxZ: crash.z + half,
  };
}

const insideBounds = (bounds: CrashBounds, x: number, z: number): boolean =>
  x > bounds.minX && x < bounds.maxX && z > bounds.minZ && z < bounds.maxZ;

function validSite(
  x: number,
  z: number,
  zone: CrashZone,
  bounds: CrashBounds,
  actors: readonly AircraftActor[],
  otherWreck: CrashState | null,
  isSpotClear?: (x: number, z: number) => boolean,
): boolean {
  if (zone === 'base' && !insideBounds(bounds, x, z)) return false;
  if (zone === 'desert') {
    const dx = Math.max(0, bounds.minX - x, x - bounds.maxX);
    const dz = Math.max(0, bounds.minZ - z, z - bounds.maxZ);
    const wallDistance = Math.hypot(dx, dz);
    if (wallDistance === 0 || wallDistance > AIRCRAFT_DESERT_MARGIN_UNITS) return false;
  }
  if (otherWreck && Math.hypot(x - otherWreck.x, z - otherWreck.z) < AIRCRAFT_MIN_WRECK_DIST_UNITS) return false;
  if (zone === 'base' && Math.hypot(x, z) < AIRCRAFT_MIN_ORIGIN_DIST_UNITS) return false;
  for (const actor of actors) {
    if (!actor.alive || actor.isZombie) continue;
    if (Math.hypot(x - actor.x, z - actor.z) < AIRCRAFT_MIN_PLAYER_DIST_UNITS) return false;
  }
  return isSpotClear ? isSpotClear(x, z) : true;
}

export function findCrashSite(
  zone: CrashZone,
  bounds: CrashBounds,
  actors: readonly AircraftActor[],
  otherWreck: CrashState | null,
  random: () => number,
  isSpotClear?: (x: number, z: number) => boolean,
): { x: number; z: number } | null {
  const pad = zone === 'desert' ? AIRCRAFT_DESERT_MARGIN_UNITS : 0;
  const loX = bounds.minX - pad;
  const hiX = bounds.maxX + pad;
  const loZ = bounds.minZ - pad;
  const hiZ = bounds.maxZ + pad;

  for (let i = 0; i < AIRCRAFT_SITE_RANDOM_TRIES; i++) {
    const x = loX + random() * (hiX - loX);
    const z = loZ + random() * (hiZ - loZ);
    if (validSite(x, z, zone, bounds, actors, otherWreck, isSpotClear)) return { x, z };
  }
  for (let x = loX + AIRCRAFT_SITE_GRID_STEP_UNITS / 2; x < hiX; x += AIRCRAFT_SITE_GRID_STEP_UNITS) {
    for (let z = loZ + AIRCRAFT_SITE_GRID_STEP_UNITS / 2; z < hiZ; z += AIRCRAFT_SITE_GRID_STEP_UNITS) {
      if (validSite(x, z, zone, bounds, actors, otherWreck, isSpotClear)) return { x, z };
    }
  }
  return null;
}

function startCrash(
  kind: AircraftKind,
  zone: CrashZone,
  site: { x: number; z: number },
  random: () => number,
  from?: Vec3,
): { crash: CrashState; event: AircraftEvent } {
  const spec = AIRCRAFT_SPECS[kind];
  const yaw = random() * TAU;
  const start = from ?? {
    x: site.x + Math.cos(yaw) * spec.startDistUnits,
    y: spec.startHeightUnits,
    z: site.z + Math.sin(yaw) * spec.startDistUnits,
  };
  const fallDurationTicks = Math.round(AIRCRAFT_FALL_MIN_TICKS + random() * AIRCRAFT_FALL_SPAN_TICKS);
  const crash: CrashState = {
    kind,
    zone,
    phase: 'falling',
    x: site.x,
    z: site.z,
    yaw,
    startX: start.x,
    startY: start.y,
    startZ: start.z,
    elapsedTicks: 0,
    fallDurationTicks,
    warned: false,
    solid: false,
  };
  return {
    crash,
    event: { type: 'crashStarted', kind, zone, x: site.x, z: site.z, fallDurationTicks },
  };
}

/**
 * Rolls whether a landing rescue helicopter crashes in the desert instead of touching down.
 * The first landing of every round is always safe.
 */
export function rollRescueCrash(
  state: AircraftState,
  options: {
    readonly bounds: CrashBounds;
    readonly actors: readonly AircraftActor[];
    readonly random: () => number;
    readonly from?: Vec3;
    readonly isSpotClear?: (x: number, z: number) => boolean;
  },
): RescueCrashResult {
  if (state.firstRescueSafe) {
    return { state: { ...state, firstRescueSafe: false }, crashed: false, events: [] };
  }
  if (state.crashes.heli !== null) return { state, crashed: false, events: [] };
  if (options.random() >= AIRCRAFT_SPECS.heli.crashChance) return { state, crashed: false, events: [] };
  const site = findCrashSite('desert', options.bounds, options.actors, state.crashes.jet, options.random, options.isSpotClear);
  if (!site) return { state, crashed: false, events: [] };
  const { crash, event } = startCrash('heli', 'desert', site, options.random, options.from);
  return {
    state: { ...state, crashes: { ...state.crashes, heli: crash } },
    crashed: true,
    events: [event],
  };
}

function stepCrash(crash: CrashState, actors: readonly AircraftActor[], events: AircraftEvent[]): CrashState | null {
  const elapsedTicks = crash.elapsedTicks + 1;

  if (crash.phase === 'falling') {
    let warned = crash.warned;
    const remainingTicks = crash.fallDurationTicks - elapsedTicks;
    if (!warned && remainingTicks > 0 && remainingTicks <= AIRCRAFT_WARNING_TICKS) {
      warned = true;
      events.push({ type: 'crashWarning', kind: crash.kind, zone: crash.zone, x: crash.x, z: crash.z, remainingTicks });
    }
    if (elapsedTicks < crash.fallDurationTicks) {
      return { ...crash, elapsedTicks, warned };
    }
    events.push({ type: 'crashImpacted', kind: crash.kind, zone: crash.zone, x: crash.x, z: crash.z });
    for (const actor of actors) {
      if (!actor.alive) continue;
      if (actor.isZombie) {
        if (Math.abs(actor.y) < AIRCRAFT_IMPACT_ZOMBIE_HEIGHT_UNITS && Math.hypot(actor.x - crash.x, actor.z - crash.z) < AIRCRAFT_IMPACT_ZOMBIE_RADIUS_UNITS) {
          events.push({ type: 'crashImpactDamage', kind: crash.kind, actorId: actor.id, isZombie: true, damage: AIRCRAFT_IMPACT_ZOMBIE_DAMAGE });
        }
        continue;
      }
      const dist = Math.hypot(actor.x - crash.x, actor.y, actor.z - crash.z);
      if (dist < AIRCRAFT_IMPACT_PLAYER_RADIUS_UNITS) {
        const damage = AIRCRAFT_IMPACT_PLAYER_DAMAGE * (1 - dist / AIRCRAFT_IMPACT_PLAYER_RADIUS_UNITS);
        events.push({ type: 'crashImpactDamage', kind: crash.kind, actorId: actor.id, isZombie: false, damage });
      }
    }
    events.push({ type: 'crashPhaseChanged', kind: crash.kind, phase: 'burning' });
    return { ...crash, phase: 'burning', elapsedTicks: 0, warned: true, solid: true };
  }

  if (elapsedTicks >= AIRCRAFT_SINK_END_TICKS) {
    events.push({ type: 'wreckRemoved', kind: crash.kind });
    return null;
  }

  let phase: CrashPhase = crash.phase;
  if (phase === 'burning' && elapsedTicks >= AIRCRAFT_FIRE_TICKS) {
    phase = 'smoking';
    events.push({ type: 'crashPhaseChanged', kind: crash.kind, phase });
  } else if (phase === 'smoking' && elapsedTicks >= AIRCRAFT_SMOKE_END_TICKS) {
    phase = 'sinking';
    events.push({ type: 'crashPhaseChanged', kind: crash.kind, phase });
  }

  if (phase === 'burning') {
    for (const actor of actors) {
      if (!actor.alive || actor.isZombie) continue;
      if (Math.hypot(actor.x - crash.x, actor.y, actor.z - crash.z) < AIRCRAFT_FIRE_RADIUS_UNITS) {
        events.push({ type: 'wreckFireDamage', kind: crash.kind, actorId: actor.id, isZombie: false, damage: AIRCRAFT_FIRE_DAMAGE_PER_TICK });
      }
    }
  }

  return { ...crash, phase, elapsedTicks };
}

export function stepAircraft(state: AircraftState, input: AircraftStepInput): AircraftStep {
  if (!input.active) return { state, events: [] };

  const events: AircraftEvent[] = [];
  const flyovers: Record<AircraftKind, FlyoverState> = { jet: state.flyovers.jet, heli: state.flyovers.heli };
  const crashes: Record<AircraftKind, CrashState | null> = { jet: state.crashes.jet, heli: state.crashes.heli };

  for (const kind of AIRCRAFT_KINDS) {
    const spec = AIRCRAFT_SPECS[kind];
    const current = flyovers[kind];
    if (!current.active) {
      const nextTicks = current.nextTicks - 1;
      if (nextTicks > 0) {
        flyovers[kind] = { ...current, nextTicks };
        continue;
      }
      const yaw = input.random() * TAU;
      flyovers[kind] = { kind, active: true, nextTicks: 0, u: -spec.halfPathUnits, yaw, height: spec.startHeightUnits, crashRolled: false };
      events.push({ type: 'flyoverStarted', kind, yaw });
      continue;
    }

    const u = current.u + spec.speedUnitsPerSec / TICK_RATE;
    let crashRolled = current.crashRolled;
    if (!crashRolled && u >= AIRCRAFT_CRASH_TRIGGER_U) {
      crashRolled = true;
      if (crashes[kind] === null && input.random() < spec.crashChance) {
        const zone: CrashZone = input.random() < AIRCRAFT_CRASH_INSIDE_CHANCE ? 'base' : 'desert';
        const site = findCrashSite(zone, input.bounds, input.actors, crashes[otherKind(kind)], input.random, input.isSpotClear);
        if (site) {
          const started = startCrash(kind, zone, site, input.random, flyoverPosition({ ...current, u }));
          crashes[kind] = started.crash;
          events.push(started.event);
        }
      }
    }

    if (u > spec.halfPathUnits) {
      flyovers[kind] = { ...current, active: false, nextTicks: rollGapTicks(spec, input.random), u: 0, crashRolled: false };
      events.push({ type: 'flyoverEnded', kind });
    } else {
      flyovers[kind] = { ...current, u, crashRolled };
    }
  }

  for (const kind of AIRCRAFT_KINDS) {
    const crash = crashes[kind];
    if (crash) crashes[kind] = stepCrash(crash, input.actors, events);
  }

  return {
    state: { flyovers, crashes, firstRescueSafe: state.firstRescueSafe },
    events,
  };
}
