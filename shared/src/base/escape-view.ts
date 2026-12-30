import type { BaseEscape } from '../maps/base/escape.ts';
import { TICK_RATE } from '../constants.ts';
import { FUEL_FULL, type Holder, type PartKind, type SupplyState } from './helicopter-supplies.ts';
import { initialAircraftState } from './aircraft.ts';
import { initialCodeRedState } from './code-red.ts';
import { type CiviliansState } from './civilians.ts';
import { type HelicopterState } from './helicopter.ts';
import { type SatelliteState } from './satellite.ts';
import { type TurretsState } from './turrets.ts';
import { ruleId, type EscapeState } from './escape-interactions.ts';
import { type EscapeView, type HoldingView } from './escape-wire.ts';
import type { Vec3 } from '../math.ts';

/**
 * The escape as the rules read it, rebuilt from one snapshot's view. The client draws and prompts with it, and the MCP
 * pilot reads the same answers, so both agree with the server. The wire carries what the rules read; the rest is at rest.
 */

export const ticksToSeconds = (ticks: number): number => ticks / TICK_RATE;

const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };

/** Where a holder is: on the floor at its point, or carried by a player (`by`, the rule id). */
function holderOf(holding: HoldingView): Holder {
  return holding.by === null ? { kind: 'floor', at: holding.at ?? ORIGIN } : { kind: 'carried', by: ruleId(holding.by) };
}

function suppliesOf(view: EscapeView): SupplyState {
  const cans = view.cans.map((can) => ({ id: can.id, holder: holderOf(can) }));
  return {
    parts: {
      pa: holderOf(view.parts.pa), bateria: holderOf(view.parts.bateria), mangueira: holderOf(view.parts.mangueira), vela: holderOf(view.parts.vela),
    },
    percent: view.fuel,
    cans,
    // The wire does not carry a fuel job's site: the rules read who is busy, never where.
    jobs: view.jobs.map((job) => ({ by: ruleId(job.by), kind: job.kind, site: ORIGIN, ticksLeft: job.ticksLeft })),
    nextCanId: cans.reduce((next, can) => Math.max(next, can.id + 1), 0),
  };
}

function satelliteOf(view: EscapeView['satellite']): SatelliteState {
  return {
    status: view.down ? 'down' : 'ok',
    reason: view.reason,
    nextDownTicks: 0,
    pendingCall: view.pendingCall,
    aligningBy: view.aligningBy === null ? null : ruleId(view.aligningBy),
    axis: view.axis,
    phaseTicks: view.phaseTicks,
  };
}

function helicopterOf(view: EscapeView['helicopter']): HelicopterState {
  switch (view.phase) {
    case 'gone':
      return { phase: 'gone', firstCall: view.firstCall };
    case 'called':
    case 'landing':
    case 'critical':
    case 'burning':
    case 'departed':
      return { phase: view.phase, sinceTick: view.sinceTick };
    case 'ok':
      return { phase: 'ok', sinceTick: view.sinceTick, breakAtTick: 0, takeOffAtTick: view.untilTick === 0 ? null : view.untilTick };
    case 'broken':
      return {
        phase: 'broken', sinceTick: view.sinceTick, part: view.part ?? 'pa',
        repair: view.actor === null ? null : { actorId: ruleId(view.actor), doneAtTick: view.untilTick },
      };
  }
}

function turretsOf(view: EscapeView, table: BaseEscape): TurretsState {
  return {
    consoles: {
      east: { ...view.consoles.east, armTicks: 0 },
      west: { ...view.consoles.west, armTicks: 0 },
    },
    turrets: table.turrets.map((_def, index) => {
      const shown = view.turrets[index];
      return { yaw: shown.yaw, pitch: shown.pitch, heat: shown.heat, jam: shown.jam, jamTicks: 0, cooldownTicks: 0, kills: 0, targetId: null, live: shown.live };
    }),
  };
}

function civiliansOf(civilians: EscapeView['civilians']): CiviliansState {
  return {
    civilians: civilians.map((c) => ({ id: c.id, at: c.at, status: c.status, guide: c.guide === null ? null : ruleId(c.guide), next: 0, bite: 0, since: 0 })),
    trails: {},
  };
}

export interface EscapeStateInput {
  /** Whether the lamps and power run here (no blackout). */
  readonly powered: boolean;
  /** The server tick the rules read the clock from. */
  readonly tick: number;
}

/** The rule state USE reads, rebuilt from one view. Nothing the prompts read is at rest by guess: see `suppliesOf`. */
export function escapeStateOf(view: EscapeView, table: BaseEscape, input: EscapeStateInput): EscapeState {
  return {
    tick: input.tick,
    active: view.active,
    powered: input.powered,
    rebooted: view.rebooted,
    turrets: turretsOf(view, table),
    codeRed: { ...initialCodeRedState(), cooldownTicks: view.codeRed.cooldownTicks, alarmTicks: view.codeRed.alarmTicks },
    satellite: satelliteOf(view.satellite),
    supplies: suppliesOf(view),
    helicopter: helicopterOf(view.helicopter),
    civilians: civiliansOf(view.civilians),
    aircraft: initialAircraftState(),
  };
}

/** The next thing a survivor must do for the round to be flown, in the order the round needs them. */
export type EscapeNeed =
  | { readonly kind: 'reboot' }
  /** No helicopter yet: a Code Red call is needed. `satelliteDown` says the call would wait for the dish. */
  | { readonly kind: 'call'; readonly satelliteDown: boolean }
  | { readonly kind: 'en-route' }
  | { readonly kind: 'satellite' }
  | { readonly kind: 'repairing'; readonly secondsLeft: number }
  | { readonly kind: 'part'; readonly part: PartKind }
  | { readonly kind: 'explode' }
  | { readonly kind: 'burning' }
  | { readonly kind: 'fuel'; readonly percent: number }
  | { readonly kind: 'civilians'; readonly left: number }
  | { readonly kind: 'last-call'; readonly secondsLeft: number }
  | { readonly kind: 'board' };

/** The civilians still on the base: waiting for a survivor to call them, or following one. */
export function civiliansLeft(view: EscapeView): number {
  return view.civilians.filter((c) => c.status === 'wait' || c.status === 'follow').length;
}

/** What is missing now, or null when the helicopter has left. `tick` is the server's clock, for the countdowns. */
export function escapeNeed(view: EscapeView, tick: number): EscapeNeed | null {
  const { helicopter, satellite, fuel } = view;
  const secondsTo = (until: number): number => Math.max(0, Math.ceil(ticksToSeconds(until - tick)));
  if (!view.rebooted) return { kind: 'reboot' };
  if (helicopter.phase === 'departed') return null;
  if (helicopter.phase === 'gone') return { kind: 'call', satelliteDown: satellite.down };
  if (helicopter.phase === 'called' || helicopter.phase === 'landing') return { kind: 'en-route' };
  if (satellite.down) return { kind: 'satellite' };
  if (helicopter.phase === 'broken') {
    return helicopter.actor !== null
      ? { kind: 'repairing', secondsLeft: secondsTo(helicopter.untilTick) }
      : { kind: 'part', part: helicopter.part ?? 'pa' };
  }
  if (helicopter.phase === 'critical') return { kind: 'explode' };
  if (helicopter.phase === 'burning') return { kind: 'burning' };
  if (fuel < FUEL_FULL) return { kind: 'fuel', percent: Math.floor(fuel) };
  const left = civiliansLeft(view);
  if (left > 0) return { kind: 'civilians', left };
  if (helicopter.untilTick > 0) return { kind: 'last-call', secondsLeft: secondsTo(helicopter.untilTick) };
  return { kind: 'board' };
}
