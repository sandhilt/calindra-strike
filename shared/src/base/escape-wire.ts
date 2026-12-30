import type { BaseEscape } from '../maps/base/escape.ts';
import type { Vec3 } from '../math.ts';
import { AIRCRAFT_KINDS, crashPosition, wreckBox, type AircraftKind, type CrashPhase, type CrashState, type CrashZone } from './aircraft.ts';
import type { BarrierBox } from './barriers.ts';
import type { CivilianStatus } from './civilians.ts';
import { FUEL_START, PART_KINDS, type FuelJobKind, type PartKind } from './helicopter-supplies.ts';
import { helicopterBox, type HelicopterState } from './helicopter.ts';
import type { SatelliteDownReason } from './satellite.ts';
import { TURRET_IDLE_PITCH_RAD, type TurretJamState, type TurretSide } from './turrets.ts';
import { gameId, type EscapeState } from './escape-interactions.ts';

/**
 * The escape on the wire. `escapeRows` writes only what is not at rest, as short tuples; `readEscape` reads them back into a
 * view the client draws. Positions are rounded to integers, angles to two decimals, ids are numbers (the game's ids).
 * Parts are always sent: the client cannot tell where a part was dealt, so a round at rest still carries four part rows.
 */

/** Codes for the enumerated fields. Each list is read by its index. */
const SIDES: readonly TurretSide[] = ['east', 'west'];
const JAMS: readonly TurretJamState[] = ['ok', 'cooling', 'ready'];
const SAT_REASONS: readonly SatelliteDownReason[] = ['storm', 'signal', 'crash', 'manual'];
const CIVILIAN_STATUS: readonly CivilianStatus[] = ['wait', 'follow', 'aboard', 'lost'];
const HELI_PHASES = ['gone', 'called', 'landing', 'ok', 'broken', 'critical', 'burning', 'departed'] as const;
const ZONES: readonly CrashZone[] = ['base', 'desert'];
const CRASH_PHASES: readonly CrashPhase[] = ['falling', 'burning', 'smoking', 'sinking'];
const JOB_KINDS: readonly FuelJobKind[] = ['fill', 'pour'];

type HeliPhase = (typeof HELI_PHASES)[number];

/** One row of the escape on the wire. The first element names the row. */
export type EscapeRow =
  | readonly ['t', number, number, number, number, number, number]
  | readonly ['c', number, number, number]
  | readonly ['r', number, number]
  | readonly ['s', number, number, number, number, number, number]
  | readonly ['p', number, number, number, number]
  | readonly ['P', number, number]
  | readonly ['k', number, number, number, number]
  | readonly ['K', number, number]
  | readonly ['f', number]
  | readonly ['j', number, number, number]
  | readonly ['v', number, number, number, number, number, number]
  | readonly ['h', number, number, number, number, number, number]
  | readonly ['a', number, number, number, number, number, number, number, number, number, number, number, number, number]
  | readonly ['y', number, number, number, number]
  | readonly ['g', number, number];

export type EscapeRows = readonly EscapeRow[];

/** What the client needs of a turret. Omitted turrets are at rest at their home yaw. */
export interface TurretView {
  readonly yaw: number;
  readonly pitch: number;
  readonly heat: number;
  readonly jam: TurretJamState;
  readonly live: boolean;
}

/** A part or a can: on the floor at a point, or carried by a player (`by`). */
export interface HoldingView {
  readonly at: Vec3 | null;
  readonly by: number | null;
}

export interface CrashView {
  readonly kind: AircraftKind;
  readonly zone: CrashZone;
  readonly phase: CrashPhase;
  readonly site: { readonly x: number; readonly z: number };
  readonly at: Vec3;
  readonly elapsedTicks: number;
  /** Where the fall began and how many ticks it lasts: the falling wreck is drawn along that line. */
  readonly start: Vec3;
  readonly fallTicks: number;
}

export interface EscapeView {
  /** The system has been rebooted this round: boarding needs it. */
  readonly rebooted: boolean;
  /** The first zombie has risen: Code Red and the satellite's outage run from here. */
  readonly active: boolean;
  readonly turrets: readonly TurretView[];
  readonly consoles: Readonly<Record<TurretSide, { readonly wanted: boolean; readonly armed: boolean }>>;
  readonly codeRed: { readonly cooldownTicks: number; readonly alarmTicks: number };
  readonly satellite: {
    readonly down: boolean;
    readonly reason: SatelliteDownReason | null;
    readonly aligningBy: number | null;
    readonly axis: 1 | 2;
    readonly pendingCall: boolean;
    readonly phaseTicks: number;
  };
  readonly parts: Readonly<Record<PartKind, HoldingView>>;
  readonly cans: readonly ({ readonly id: number } & HoldingView)[];
  readonly fuel: number;
  readonly jobs: readonly { readonly by: number; readonly kind: FuelJobKind; readonly ticksLeft: number }[];
  readonly civilians: readonly { readonly id: number; readonly at: Vec3; readonly status: CivilianStatus; readonly guide: number | null }[];
  readonly helicopter: {
    readonly phase: HeliPhase;
    readonly sinceTick: number;
    /** Take-off tick while `ok` with a last call, the repair's finish tick while `broken`, else 0. */
    readonly untilTick: number;
    readonly part: PartKind | null;
    readonly actor: number | null;
    readonly firstCall: boolean;
  };
  readonly crashes: Readonly<Record<AircraftKind, CrashView | null>>;
  readonly flyovers: Readonly<Record<AircraftKind, { readonly u: number; readonly height: number; readonly yaw: number } | null>>;
  /** Solids both sides know: the parked helicopter and the wrecks on the ground. */
  readonly solids: readonly BarrierBox[];
}

/** Codes and numbers only: the client writes the words. `by`, `index` and `id` are game numbers. */
export type EscapeEvent =
  | { readonly k: 'turret-fired'; readonly index: number; readonly target: number }
  | { readonly k: 'turret-overheated'; readonly index: number }
  | { readonly k: 'turret-jam-ready'; readonly index: number }
  | { readonly k: 'turret-restarted'; readonly index: number; readonly by: number }
  | { readonly k: 'console'; readonly side: number; readonly wanted: boolean; readonly by: number }
  | { readonly k: 'side-armed'; readonly side: number }
  | { readonly k: 'turrets-armed' }
  | { readonly k: 'code-red'; readonly by: number; readonly post: number; readonly helicopter: 'calling' | 'waitingForSatellite' | 'alreadyPresent' }
  | { readonly k: 'code-red-ended' }
  | { readonly k: 'satellite-down'; readonly reason: SatelliteDownReason }
  | { readonly k: 'call-queued' }
  | { readonly k: 'call-released' }
  | { readonly k: 'satellite-align'; readonly by: number }
  | { readonly k: 'satellite-cancel'; readonly by: number; readonly why: string }
  | { readonly k: 'satellite-axis'; readonly by: number; readonly axis: 1 | 2; readonly locked: boolean }
  | { readonly k: 'satellite-restored'; readonly by: number }
  | { readonly k: 'part-taken'; readonly part: PartKind; readonly by: number }
  | { readonly k: 'part-dropped'; readonly part: PartKind; readonly by: number }
  | { readonly k: 'part-fitted'; readonly part: PartKind; readonly by: number }
  | { readonly k: 'can-taken'; readonly by: number }
  | { readonly k: 'can-dropped'; readonly by: number }
  | { readonly k: 'fuel-filled'; readonly by: number }
  | { readonly k: 'fuel-poured'; readonly by: number; readonly percent: number }
  | { readonly k: 'fuel-stopped'; readonly by: number; readonly job: FuelJobKind; readonly why: string }
  | { readonly k: 'civilian-called'; readonly id: number; readonly by: number }
  | { readonly k: 'civilian-waiting'; readonly id: number; readonly why: string }
  | { readonly k: 'civilian-boarded'; readonly id: number }
  | { readonly k: 'civilian-bitten'; readonly id: number }
  | { readonly k: 'civilian-lost'; readonly id: number }
  | { readonly k: 'heli-called'; readonly firstCall: boolean }
  | { readonly k: 'heli-landing' }
  | { readonly k: 'heli-landed' }
  | { readonly k: 'heli-landing-crashed' }
  | { readonly k: 'heli-broke'; readonly part: PartKind }
  | { readonly k: 'repair-started'; readonly by: number }
  | { readonly k: 'repair-cancelled'; readonly by: number; readonly why: string }
  | { readonly k: 'heli-repaired'; readonly by: number; readonly part: PartKind }
  | { readonly k: 'heli-critical' }
  | { readonly k: 'heli-exploded' }
  | { readonly k: 'heli-wreck-gone' }
  | { readonly k: 'pad-refused'; readonly by: number; readonly why: string }
  | { readonly k: 'last-call'; readonly by: number; readonly takeOffTick: number }
  | { readonly k: 'last-call-cancelled'; readonly why: string }
  | { readonly k: 'escape'; readonly ids: readonly number[] }
  | { readonly k: 'flyover'; readonly kind: AircraftKind; readonly started: boolean }
  | { readonly k: 'crash-started'; readonly kind: AircraftKind; readonly zone: CrashZone; readonly x: number; readonly z: number }
  | { readonly k: 'crash-warning'; readonly kind: AircraftKind; readonly remainingTicks: number }
  | { readonly k: 'crash-impact'; readonly kind: AircraftKind; readonly zone: CrashZone; readonly x: number; readonly z: number }
  | { readonly k: 'crash-phase'; readonly kind: AircraftKind; readonly phase: CrashPhase }
  | { readonly k: 'wreck-gone'; readonly kind: AircraftKind };

/** Damage the game applies to the player `target`. Turret, crash, fire and blast all come out here. */
export interface EscapeHarm {
  readonly target: number;
  readonly damage: number;
  readonly cause: 'turret' | 'crash' | 'fire' | 'blast';
}

/** What another system must do: the base director closes the grilles for Code Red. */
export type EscapeOrder = { readonly kind: 'shut-grilles'; readonly clearanceUnits: number; readonly heightUnits: number };

export interface EscapeStep {
  readonly events: readonly EscapeEvent[];
  readonly harm: readonly EscapeHarm[];
  readonly orders: readonly EscapeOrder[];
}

const round = Math.round;
const round2 = (value: number): number => Math.round(value * 100) / 100;
const bit = (value: boolean): number => (value ? 1 : 0);

/** The helicopter's phase with its since and until ticks, its part and its carrier; `-1` when there is none. */
function heliRow(state: HelicopterState): EscapeRow | null {
  switch (state.phase) {
    case 'gone':
      return state.firstCall ? null : ['h', HELI_PHASES.indexOf('gone'), 0, 0, -1, -1, 0];
    case 'called':
    case 'landing':
    case 'critical':
    case 'burning':
    case 'departed':
      return ['h', HELI_PHASES.indexOf(state.phase), state.sinceTick, 0, -1, -1, 0];
    case 'ok':
      return ['h', HELI_PHASES.indexOf('ok'), state.sinceTick, state.takeOffAtTick ?? 0, -1, -1, 0];
    case 'broken':
      return ['h', HELI_PHASES.indexOf('broken'), state.sinceTick, state.repair?.doneAtTick ?? 0,
        PART_KINDS.indexOf(state.part), state.repair ? gameId(state.repair.actorId) : -1, 0];
  }
}

function crashRow(kind: AircraftKind, crash: CrashState): EscapeRow {
  const at = crashPosition(crash);
  return ['a', AIRCRAFT_KINDS.indexOf(kind), ZONES.indexOf(crash.zone), CRASH_PHASES.indexOf(crash.phase),
    round(crash.x), round(crash.z), round(at.x), round(at.y), round(at.z), crash.elapsedTicks,
    round(crash.startX), round(crash.startY), round(crash.startZ), crash.fallDurationTicks];
}

/** Whether a turret sits at rest, so its row can be left out: home yaw, idle pitch, cold and not live. */
const turretAtRest = (state: EscapeState['turrets']['turrets'][number], homeYaw: number): boolean =>
  round2(state.yaw) === round2(homeYaw) && round2(state.pitch) === round2(TURRET_IDLE_PITCH_RAD)
  && round(state.heat) === 0 && state.jam === 'ok' && !state.live;

/** The escape's rows for one tick: only what is not at rest. */
export function escapeRows(state: EscapeState, table: BaseEscape): EscapeRows {
  const rows: EscapeRow[] = [];

  if (state.rebooted || state.active) rows.push(['g', bit(state.rebooted), bit(state.active)]);
  table.turrets.forEach((def, index) => {
    const turret = state.turrets.turrets[index];
    if (!turretAtRest(turret, def.homeYaw)) {
      rows.push(['t', index, round2(turret.yaw), round2(turret.pitch), round(turret.heat), JAMS.indexOf(turret.jam), bit(turret.live)]);
    }
  });
  for (const side of SIDES) {
    const desk = state.turrets.consoles[side];
    if (desk.wanted || desk.armed) rows.push(['c', SIDES.indexOf(side), bit(desk.wanted), bit(desk.armed)]);
  }
  const { codeRed } = state;
  if (codeRed.cooldownTicks > 0 || codeRed.alarmTicks > 0) rows.push(['r', codeRed.cooldownTicks, codeRed.alarmTicks]);

  const { satellite } = state;
  if (satellite.status === 'down' || satellite.aligningBy !== null || satellite.pendingCall) {
    rows.push(['s', bit(satellite.status === 'down'),
      satellite.reason === null ? -1 : SAT_REASONS.indexOf(satellite.reason),
      satellite.aligningBy === null ? -1 : gameId(satellite.aligningBy),
      satellite.axis, bit(satellite.pendingCall), satellite.phaseTicks]);
  }

  for (const kind of PART_KINDS) {
    const holder = state.supplies.parts[kind];
    const index = PART_KINDS.indexOf(kind);
    rows.push(holder.kind === 'floor'
      ? ['p', index, round(holder.at.x), round(holder.at.y), round(holder.at.z)]
      : ['P', index, gameId(holder.by)]);
  }
  for (const can of state.supplies.cans) {
    const { holder } = can;
    rows.push(holder.kind === 'floor'
      ? ['k', can.id, round(holder.at.x), round(holder.at.y), round(holder.at.z)]
      : ['K', can.id, gameId(holder.by)]);
  }
  if (state.supplies.percent !== FUEL_START) rows.push(['f', round(state.supplies.percent)]);
  for (const job of state.supplies.jobs) rows.push(['j', gameId(job.by), JOB_KINDS.indexOf(job.kind), job.ticksLeft]);

  state.civilians.civilians.forEach((c) => {
    const spot = table.civilians[c.id];
    const atRest = c.status === 'wait' && c.guide === null && c.at.x === spot.x && c.at.y === spot.y && c.at.z === spot.z;
    if (!atRest) {
      rows.push(['v', c.id, CIVILIAN_STATUS.indexOf(c.status), c.guide === null ? -1 : gameId(c.guide), round(c.at.x), round(c.at.y), round(c.at.z)]);
    }
  });

  const heli = heliRow(state.helicopter);
  if (heli) rows.push(heli);

  for (const kind of AIRCRAFT_KINDS) {
    const crash = state.aircraft.crashes[kind];
    if (crash) rows.push(crashRow(kind, crash));
    const flyover = state.aircraft.flyovers[kind];
    if (flyover.active) rows.push(['y', AIRCRAFT_KINDS.indexOf(kind), round(flyover.u), round(flyover.height), round2(flyover.yaw)]);
  }
  return rows;
}

/** The view of a round, read back from its rows. Anything not in the rows is at rest. */
export function readEscape(rows: EscapeRows, table: BaseEscape): EscapeView {
  const turrets = table.turrets.map((def): TurretView => ({ yaw: def.homeYaw, pitch: TURRET_IDLE_PITCH_RAD, heat: 0, jam: 'ok', live: false }));
  const consoles: Record<TurretSide, { wanted: boolean; armed: boolean }> = { east: { wanted: false, armed: false }, west: { wanted: false, armed: false } };
  let codeRed = { cooldownTicks: 0, alarmTicks: 0 };
  let satellite: EscapeView['satellite'] = { down: false, reason: null, aligningBy: null, axis: 1, pendingCall: false, phaseTicks: 0 };
  const parts: Record<PartKind, HoldingView> = { pa: { at: null, by: null }, bateria: { at: null, by: null }, mangueira: { at: null, by: null }, vela: { at: null, by: null } };
  const cans: { id: number; at: Vec3 | null; by: number | null }[] = [];
  let fuel = FUEL_START;
  const jobs: { by: number; kind: FuelJobKind; ticksLeft: number }[] = [];
  const civilians = table.civilians.map((spot, id) => ({ id, at: { ...spot }, status: 'wait' as CivilianStatus, guide: null as number | null }));
  let helicopter: EscapeView['helicopter'] = { phase: 'gone', sinceTick: 0, untilTick: 0, part: null, actor: null, firstCall: true };
  const crashes: Record<AircraftKind, CrashView | null> = { jet: null, heli: null };
  const flyovers: Record<AircraftKind, { u: number; height: number; yaw: number } | null> = { jet: null, heli: null };
  let flags = { rebooted: false, active: false };

  for (const row of rows) {
    switch (row[0]) {
      case 'g':
        flags = { rebooted: row[1] === 1, active: row[2] === 1 };
        break;
      case 't': {
        const [, index, yaw, pitch, heat, jam, live] = row;
        turrets[index] = { yaw, pitch, heat, jam: JAMS[jam], live: live === 1 };
        break;
      }
      case 'c': {
        const [, side, wanted, armed] = row;
        consoles[SIDES[side]] = { wanted: wanted === 1, armed: armed === 1 };
        break;
      }
      case 'r':
        codeRed = { cooldownTicks: row[1], alarmTicks: row[2] };
        break;
      case 's': {
        const [, down, reason, aligningBy, axis, pending, phaseTicks] = row;
        satellite = {
          down: down === 1,
          reason: reason < 0 ? null : SAT_REASONS[reason],
          aligningBy: aligningBy < 0 ? null : aligningBy,
          axis: axis === 2 ? 2 : 1,
          pendingCall: pending === 1,
          phaseTicks,
        };
        break;
      }
      case 'p':
        parts[PART_KINDS[row[1]]] = { at: { x: row[2], y: row[3], z: row[4] }, by: null };
        break;
      case 'P':
        parts[PART_KINDS[row[1]]] = { at: null, by: row[2] };
        break;
      case 'k':
        cans.push({ id: row[1], at: { x: row[2], y: row[3], z: row[4] }, by: null });
        break;
      case 'K':
        cans.push({ id: row[1], at: null, by: row[2] });
        break;
      case 'f':
        fuel = row[1];
        break;
      case 'j':
        jobs.push({ by: row[1], kind: JOB_KINDS[row[2]], ticksLeft: row[3] });
        break;
      case 'v': {
        const [, id, status, guide, x, y, z] = row;
        civilians[id] = { id, at: { x, y, z }, status: CIVILIAN_STATUS[status], guide: guide < 0 ? null : guide };
        break;
      }
      case 'h': {
        const [, phase, sinceTick, untilTick, part, actor] = row;
        helicopter = {
          phase: HELI_PHASES[phase],
          sinceTick,
          untilTick,
          part: part < 0 ? null : PART_KINDS[part],
          actor: actor < 0 ? null : actor,
          firstCall: false,
        };
        break;
      }
      case 'a': {
        const [, kind, zone, phase, siteX, siteZ, x, y, z, elapsed, startX, startY, startZ, fallTicks] = row;
        crashes[AIRCRAFT_KINDS[kind]] = {
          kind: AIRCRAFT_KINDS[kind], zone: ZONES[zone], phase: CRASH_PHASES[phase],
          site: { x: siteX, z: siteZ }, at: { x, y, z }, elapsedTicks: elapsed,
          start: { x: startX, y: startY, z: startZ }, fallTicks,
        };
        break;
      }
      case 'y': {
        const [, kind, u, height, yaw] = row;
        flyovers[AIRCRAFT_KINDS[kind]] = { u, height, yaw };
        break;
      }
    }
  }

  const view = { ...flags, turrets, consoles, codeRed, satellite, parts, cans, fuel, jobs, civilians, helicopter, crashes, flyovers };
  return { ...view, solids: solidsOf(view, table) };
}

/** The solid boxes of a view: the parked helicopter and each wreck, from the same functions the server uses. */
function solidsOf(view: Omit<EscapeView, 'solids'>, table: BaseEscape): BarrierBox[] {
  const boxes: BarrierBox[] = [];
  const heli = view.helicopter;
  const pad = table.helicopterPad;
  const phase = heli.phase;
  if (phase === 'ok' || phase === 'broken' || phase === 'critical' || phase === 'burning') {
    const state: HelicopterState = phase === 'ok'
      ? { phase, sinceTick: heli.sinceTick, breakAtTick: 0, takeOffAtTick: heli.untilTick || null }
      : phase === 'broken'
        ? { phase, sinceTick: heli.sinceTick, part: heli.part ?? 'pa', repair: null }
        : { phase, sinceTick: heli.sinceTick };
    const box = helicopterBox(pad, state);
    if (box) boxes.push({ ...box });
  }
  for (const kind of AIRCRAFT_KINDS) {
    const crash = view.crashes[kind];
    if (!crash) continue;
    const box = wreckBox({
      kind, zone: crash.zone, phase: crash.phase, x: crash.site.x, z: crash.site.z, yaw: 0,
      startX: crash.start.x, startY: crash.start.y, startZ: crash.start.z, elapsedTicks: crash.elapsedTicks,
      fallDurationTicks: crash.fallTicks, warned: true, solid: crash.phase !== 'falling',
    });
    if (box) boxes.push({ ...box });
  }
  return boxes;
}

/** The side as its code on the wire, the index in `SIDES`. */
export const turretSideCode = (side: TurretSide): number => SIDES.indexOf(side);
