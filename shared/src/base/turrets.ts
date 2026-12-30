import { TICK_RATE } from '../constants.ts';
import { wrapAngle, type Vec3 } from '../math.ts';

/**
 * Automated defence turrets and their east/west consoles. Turrets fire only at active zombies (bots or infected
 * players), never at survivors. Line of sight is supplied by the caller so this module stays independent of the
 * collision world.
 */
export type TurretSide = 'east' | 'west';
export type TurretJamState = 'ok' | 'cooling' | 'ready';

export interface TurretDef {
  readonly id: string;
  readonly side: TurretSide;
  /** Head pivot position in world units (base y + 42). */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly homeYaw: number;
  readonly range: number;
  /** Half of the horizontal firing arc, in radians. */
  readonly halfArc: number;
  /** Under a roof, weather visibility does not shorten range. */
  readonly underRoof?: boolean;
}

export interface TurretConsoleDef {
  readonly side: TurretSide;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface TurretConsoleState {
  /** Switch wanted on by the team or Code Red. */
  readonly wanted: boolean;
  /** Whether the arming sequence has finished. */
  readonly armed: boolean;
  /** Remaining arming countdown while `wanted && !armed`. */
  readonly armTicks: number;
}

export interface TurretState {
  readonly yaw: number;
  readonly pitch: number;
  readonly heat: number;
  readonly jam: TurretJamState;
  readonly jamTicks: number;
  readonly cooldownTicks: number;
  readonly kills: number;
  readonly targetId: string | null;
  readonly live: boolean;
}

export interface TurretsState {
  readonly consoles: Readonly<Record<TurretSide, TurretConsoleState>>;
  readonly turrets: readonly TurretState[];
}

export interface TurretTarget extends Vec3 {
  readonly id: string;
  readonly isZombie: boolean;
  readonly alive: boolean;
  readonly active: boolean;
  /** Frozen zombies take multiplied damage. */
  readonly frozen?: boolean;
}

export interface TurretActor extends Vec3 {
  readonly id: string;
  readonly isZombie: boolean;
  readonly alive: boolean;
}

export interface TurretsInput {
  readonly tick: number;
  readonly powered: boolean;
  /** Reactor stabilisation buff pauses heat buildup. */
  readonly noOverheat?: boolean;
  /** Visibility multiplier for open-air turrets (e.g. fog 0.5, sand 0.55). Defaults to 1. */
  readonly rangeMult?: number;
  readonly targets: readonly TurretTarget[];
  /** Line-of-sight check from the turret head to the target aim point. */
  readonly hasLineOfSight: (from: Vec3, to: Vec3) => boolean;
}

export type TurretEvent =
  | { readonly type: 'consoleToggled'; readonly side: TurretSide; readonly wanted: boolean; readonly actorId?: string }
  | { readonly type: 'sideArmed'; readonly side: TurretSide }
  | { readonly type: 'turretFired'; readonly index: number; readonly id: string; readonly targetId: string; readonly damage: number }
  | { readonly type: 'turretOverheated'; readonly index: number; readonly id: string; readonly side: TurretSide }
  | { readonly type: 'turretJamReady'; readonly index: number; readonly id: string; readonly side: TurretSide }
  | { readonly type: 'turretRestarted'; readonly index: number; readonly id: string; readonly actorId?: string }
  | { readonly type: 'turretsArmedByCodeRed' };

export interface TurretsStep {
  readonly state: TurretsState;
  readonly events: readonly TurretEvent[];
}

export type TurretConsoleResult =
  | { readonly kind: 'ok'; readonly state: TurretsState; readonly events: readonly TurretEvent[] }
  | { readonly kind: 'refused'; readonly why: 'power' | 'range' | 'zombie' | 'dead' };

export type TurretRestartResult =
  | { readonly kind: 'ok'; readonly state: TurretsState; readonly events: readonly TurretEvent[] }
  | { readonly kind: 'refused'; readonly why: 'missing' | 'zombie' | 'dead' | 'range' | 'notJammed' | 'cooling' };

export const TURRET_SIDES: readonly TurretSide[] = ['east', 'west'];

/** Console panel reach and floor tolerance (units, tuning). */
export const TURRET_CONSOLE_REACH_UNITS = 90;
export const TURRET_CONSOLE_FLOOR_UNITS = 60;
/** Time for a switched-on side to arm while powered (1.8 s, tuning). */
export const TURRET_ARM_TICKS = Math.round(1.8 * TICK_RATE);
/** Turning speeds (rad/s, tuning). */
export const TURRET_TURN_RAD_PER_SEC = 2.6;
export const TURRET_PITCH_RATE_PER_SEC = 6;
/** Turrets fire only when yaw error is below this angle (rad, tuning). */
export const TURRET_FIRE_ARC_RAD = 0.06;
/** Minimum gap between shots (0.11 s rounded to whole ticks, tuning). */
export const TURRET_FIRE_COOLDOWN_TICKS = Math.round(0.11 * TICK_RATE);
/** Overheat lockout before a manual restart is allowed (8 s, tuning). */
export const TURRET_JAM_TICKS = 8 * TICK_RATE;
/** Base hit damage and frozen multiplier (tuning). */
export const TURRET_DAMAGE = 30;
export const TURRET_FROZEN_DAMAGE_MULT = 4;
/** Vertical offset of the zombie aim point above its floor position (units, tuning). */
export const TURRET_AIM_HEIGHT_UNITS = 42;
/** Idle sweep and resting pitch (tuning). */
export const TURRET_IDLE_PITCH_RAD = -0.45;
export const TURRET_IDLE_SWEEP_SHARE = 0.8;
export const TURRET_IDLE_SWEEP_RATE = 0.6;
/** Heat model (tuning). */
export const TURRET_HEAT_MAX = 100;
export const TURRET_HEAT_PER_SHOT = 2.2;
export const TURRET_COOL_PER_TICK = 5 / TICK_RATE;
export const TURRET_SMOKE_HEAT = 55;
/** Manual restart reach and minimum player elevation (units, tuning). */
export const TURRET_RESTART_REACH_UNITS = 150;
export const TURRET_RESTART_MIN_Y = -20;
/** Weather visibility range multipliers for open-air turrets (tuning). */
export const TURRET_FOG_RANGE_MULT = 0.5;
export const TURRET_SAND_RANGE_MULT = 0.55;
/** From this much fog or dust (0..1, `WeatherMix`) the turrets see less far. */
const TURRET_MURK_SHARE = 0.5;

/** What the weather leaves of the range of a turret in the open. */
export function turretSightShare(air: { readonly fog: number; readonly dust: number }): number {
  if (air.fog >= TURRET_MURK_SHARE) return TURRET_FOG_RANGE_MULT;
  return air.dust >= TURRET_MURK_SHARE ? TURRET_SAND_RANGE_MULT : 1;
}

const TURN_STEP_RAD = TURRET_TURN_RAD_PER_SEC / TICK_RATE;
const PITCH_LERP = Math.min(1, TURRET_PITCH_RATE_PER_SEC / TICK_RATE);

const offConsole = (): TurretConsoleState => ({ wanted: false, armed: false, armTicks: 0 });
const freshTurret = (def: TurretDef): TurretState => ({
  yaw: def.homeYaw,
  pitch: TURRET_IDLE_PITCH_RAD,
  heat: 0,
  jam: 'ok',
  jamTicks: 0,
  cooldownTicks: 0,
  kills: 0,
  targetId: null,
  live: false,
});
const clearedTurret = (state: TurretState): TurretState => ({ ...state, heat: 0, jam: 'ok', jamTicks: 0 });

const moveAngle = (from: number, to: number, maxStep: number): number => {
  const diff = wrapAngle(to - from);
  if (Math.abs(diff) <= maxStep) return wrapAngle(to);
  return wrapAngle(from + Math.sign(diff) * maxStep);
};

export function initialTurretsState(defs: readonly TurretDef[]): TurretsState {
  return {
    consoles: { east: offConsole(), west: offConsole() },
    turrets: defs.map(freshTurret),
  };
}

export function inTurretConsoleReach(consoleDef: TurretConsoleDef, at: Vec3): boolean {
  return Math.abs(at.y - consoleDef.y) < TURRET_CONSOLE_FLOOR_UNITS
    && Math.hypot(at.x - consoleDef.x, at.z - consoleDef.z) < TURRET_CONSOLE_REACH_UNITS;
}

export function inTurretRestartReach(def: TurretDef, at: Vec3): boolean {
  return at.y > TURRET_RESTART_MIN_Y
    && Math.hypot(at.x - def.x, at.z - def.z) < TURRET_RESTART_REACH_UNITS;
}

/** Toggles a side console. Switching off also resets turrets whose overheat countdown already finished. */
export function toggleTurretConsole(
  defs: readonly TurretDef[],
  consoleDef: TurretConsoleDef,
  state: TurretsState,
  actor: TurretActor,
  powered: boolean,
): TurretConsoleResult {
  if (!actor.alive) return { kind: 'refused', why: 'dead' };
  if (actor.isZombie) return { kind: 'refused', why: 'zombie' };
  if (!inTurretConsoleReach(consoleDef, actor)) return { kind: 'refused', why: 'range' };
  if (!powered) return { kind: 'refused', why: 'power' };

  const side = consoleDef.side;
  const current = state.consoles[side];
  if (current.wanted) {
    const turrets = state.turrets.map((t, i) =>
      defs[i]?.side === side && t.jam === 'ready' ? clearedTurret(t) : t,
    );
    return {
      kind: 'ok',
      state: { consoles: { ...state.consoles, [side]: offConsole() }, turrets },
      events: [{ type: 'consoleToggled', side, wanted: false, actorId: actor.id }],
    };
  }
  return {
    kind: 'ok',
    state: {
      consoles: { ...state.consoles, [side]: { wanted: true, armed: false, armTicks: TURRET_ARM_TICKS } },
      turrets: state.turrets,
    },
    events: [{ type: 'consoleToggled', side, wanted: true, actorId: actor.id }],
  };
}

/** Code Red cools and resets every turret (including cooling ones) and switches off sides into arming. */
export function armAllTurrets(state: TurretsState): TurretsStep {
  const consoles: Record<TurretSide, TurretConsoleState> = {
    east: state.consoles.east.wanted ? state.consoles.east : { wanted: true, armed: false, armTicks: TURRET_ARM_TICKS },
    west: state.consoles.west.wanted ? state.consoles.west : { wanted: true, armed: false, armTicks: TURRET_ARM_TICKS },
  };
  const turrets = state.turrets.map((t) =>
    t.heat === 0 && t.jam === 'ok' && t.jamTicks === 0 ? t : clearedTurret(t),
  );
  return { state: { consoles, turrets }, events: [{ type: 'turretsArmedByCodeRed' }] };
}

/** Manually restarts a turret whose overheat lockout finished. */
export function restartTurret(
  defs: readonly TurretDef[],
  state: TurretsState,
  index: number,
  actor: TurretActor,
): TurretRestartResult {
  const def = defs[index];
  const turret = state.turrets[index];
  if (!def || !turret) return { kind: 'refused', why: 'missing' };
  if (!actor.alive) return { kind: 'refused', why: 'dead' };
  if (actor.isZombie) return { kind: 'refused', why: 'zombie' };
  if (!inTurretRestartReach(def, actor)) return { kind: 'refused', why: 'range' };
  if (turret.jam === 'ok') return { kind: 'refused', why: 'notJammed' };
  if (turret.jam === 'cooling') return { kind: 'refused', why: 'cooling' };
  return {
    kind: 'ok',
    state: { ...state, turrets: state.turrets.with(index, clearedTurret(turret)) },
    events: [{ type: 'turretRestarted', index, id: def.id, actorId: actor.id }],
  };
}

export function recordTurretKill(state: TurretsState, index: number): TurretsState {
  const turret = state.turrets[index];
  if (!turret) return state;
  return { ...state, turrets: state.turrets.with(index, { ...turret, kills: turret.kills + 1 }) };
}

export const turretOverheatedCount = (state: TurretsState): number =>
  state.turrets.filter((t) => t.jam !== 'ok').length;

interface ChosenTarget {
  readonly target: TurretTarget;
  readonly aimYaw: number;
  readonly aimPitch: number;
}

/** Whether a turret's reach and arc cover a target, before any line of sight: awake zombies only. */
function inEngageReach(def: TurretDef, rangeMult: number, target: TurretTarget): boolean {
  if (!target.isZombie || !target.alive || !target.active) return false;
  const maxRange = def.underRoof ? def.range : def.range * rangeMult;
  const dx = target.x - def.x;
  const dz = target.z - def.z;
  if (dx * dx + dz * dz > maxRange * maxRange) return false;
  const aimYaw = Math.atan2(-dx, -dz);
  return Math.abs(wrapAngle(aimYaw - def.homeYaw)) <= def.halfArc;
}

function chooseTarget(
  def: TurretDef,
  rangeMult: number,
  targets: readonly TurretTarget[],
  hasLineOfSight: (from: Vec3, to: Vec3) => boolean,
): ChosenTarget | null {
  const candidates: Array<{ target: TurretTarget; distSq: number; dx: number; dy: number; dz: number; aim: Vec3 }> = [];

  for (const target of targets) {
    if (!inEngageReach(def, rangeMult, target)) continue;
    const aim = { x: target.x, y: target.y + TURRET_AIM_HEIGHT_UNITS, z: target.z };
    const dx = aim.x - def.x;
    const dy = aim.y - def.y;
    const dz = aim.z - def.z;
    const distSq = dx * dx + dz * dz;
    candidates.push({ target, distSq, dx, dy, dz, aim });
  }

  candidates.sort((a, b) => a.distSq - b.distSq);
  const pivot: Vec3 = { x: def.x, y: def.y, z: def.z };
  for (const c of candidates) {
    if (!hasLineOfSight(pivot, c.aim)) continue;
    return {
      target: c.target,
      aimYaw: Math.atan2(-c.dx, -c.dz),
      aimPitch: Math.atan2(c.dy, Math.hypot(c.dx, c.dz)),
    };
  }
  return null;
}

function stepConsole(side: TurretSide, state: TurretConsoleState, powered: boolean, events: TurretEvent[]): TurretConsoleState {
  // Without power, arming pauses without losing progress so turrets return when power is restored.
  if (!state.wanted || state.armed || !powered) return state;
  const armTicks = state.armTicks - 1;
  if (armTicks > 0) return { ...state, armTicks };
  events.push({ type: 'sideArmed', side });
  return { wanted: true, armed: true, armTicks: 0 };
}

export function stepTurrets(defs: readonly TurretDef[], state: TurretsState, input: TurretsInput): TurretsStep {
  const events: TurretEvent[] = [];
  const east = stepConsole('east', state.consoles.east, input.powered, events);
  const west = stepConsole('west', state.consoles.west, input.powered, events);
  const consolesChanged = east !== state.consoles.east || west !== state.consoles.west;
  const consoles = consolesChanged ? { east, west } : state.consoles;
  const rangeMult = input.rangeMult ?? 1;
  const seconds = input.tick / TICK_RATE;

  let turretsChanged = false;
  const turrets = defs.map((def, index): TurretState => {
    const prev = state.turrets[index];
    let { yaw, pitch, heat, jam, jamTicks, cooldownTicks } = prev;

    if (cooldownTicks > 0) cooldownTicks -= 1;

    if (jam === 'cooling') {
      jamTicks -= 1;
      if (jamTicks <= 0) {
        jam = 'ready';
        jamTicks = 0;
        events.push({ type: 'turretJamReady', index, id: def.id, side: def.side });
      }
    } else if (jam === 'ok' && heat > 0) {
      heat = Math.max(0, heat - TURRET_COOL_PER_TICK);
    }

    let live = consoles[def.side].armed && input.powered && jam === 'ok';
    const chosen = live ? chooseTarget(def, rangeMult, input.targets, input.hasLineOfSight) : null;
    const targetId = chosen ? chosen.target.id : null;

    if (chosen) {
      yaw = moveAngle(yaw, chosen.aimYaw, TURN_STEP_RAD);
      pitch += (chosen.aimPitch - pitch) * PITCH_LERP;
      const err = Math.abs(wrapAngle(chosen.aimYaw - yaw));
      if (err < TURRET_FIRE_ARC_RAD && cooldownTicks <= 0) {
        cooldownTicks = TURRET_FIRE_COOLDOWN_TICKS;
        const damage = TURRET_DAMAGE * (chosen.target.frozen ? TURRET_FROZEN_DAMAGE_MULT : 1);
        events.push({ type: 'turretFired', index, id: def.id, targetId: chosen.target.id, damage });
        if (!input.noOverheat) {
          heat = Math.min(TURRET_HEAT_MAX, heat + TURRET_HEAT_PER_SHOT);
          if (heat >= TURRET_HEAT_MAX) {
            jam = 'cooling';
            jamTicks = TURRET_JAM_TICKS;
            live = false;
            events.push({ type: 'turretOverheated', index, id: def.id, side: def.side });
          }
        }
      }
    } else if (live) {
      const sweepYaw = def.homeYaw + Math.sin(TURRET_IDLE_SWEEP_RATE * seconds + index) * def.halfArc * TURRET_IDLE_SWEEP_SHARE;
      yaw = moveAngle(yaw, sweepYaw, TURN_STEP_RAD);
      pitch += (0 - pitch) * PITCH_LERP;
    } else {
      yaw = moveAngle(yaw, def.homeYaw, TURN_STEP_RAD);
      pitch += (TURRET_IDLE_PITCH_RAD - pitch) * PITCH_LERP;
    }

    const same = yaw === prev.yaw
      && pitch === prev.pitch
      && heat === prev.heat
      && jam === prev.jam
      && jamTicks === prev.jamTicks
      && cooldownTicks === prev.cooldownTicks
      && targetId === prev.targetId
      && live === prev.live;
    if (same) return prev;
    turretsChanged = true;
    return { yaw, pitch, heat, jam, jamTicks, cooldownTicks, kills: prev.kills, targetId, live };
  });

  if (!consolesChanged && !turretsChanged && events.length === 0) return { state, events };
  return { state: { consoles, turrets: turretsChanged ? turrets : state.turrets }, events };
}

/** A zombie below this height is underground, out of the radar's sight (units, the surface is 0). */
export const TURRET_RADAR_SURFACE_MIN_Y_UNITS = -20;

/**
 * The zombies a live turret could engage now, as the console radar may show them: a turret that is on (powered, armed,
 * not jammed) can reach them, on the surface, in its range and arc, with a clear line to the aim point. Humans never
 * appear, and nothing shows while every turret is off.
 */
export function radarZombies(
  defs: readonly TurretDef[],
  state: TurretsState,
  input: { readonly targets: readonly TurretTarget[]; readonly rangeMult?: number; readonly hasLineOfSight: (from: Vec3, to: Vec3) => boolean },
): Vec3[] {
  const rangeMult = input.rangeMult ?? 1;
  const seen = new Set<string>();
  const points: Vec3[] = [];
  defs.forEach((def, index) => {
    if (!state.turrets[index]?.live) return;
    for (const target of input.targets) {
      if (seen.has(target.id) || target.y < TURRET_RADAR_SURFACE_MIN_Y_UNITS) continue;
      if (!inEngageReach(def, rangeMult, target)) continue;
      const head = { x: def.x, y: def.y, z: def.z };
      if (!input.hasLineOfSight(head, { x: target.x, y: target.y + TURRET_AIM_HEIGHT_UNITS, z: target.z })) continue;
      seen.add(target.id);
      points.push({ x: target.x, y: target.y, z: target.z });
    }
  });
  return points;
}
