import {
  USE_HEIGHT_UNITS, cardShownFor, carriedBy, inFootprint, interactionsOf, liftCardFor, liftCab, type BarrierDef, type BarrierUse,
  type BaseTable, type BaseWorld, type BaseUser, type CardId, type Lift, type LiftCardRule, type LiftTrip, type UseChoice,
} from '@calindra-strike/shared';
import { missingCardText, CARD_META } from './texts.ts';

/**
 * The lines the base shows: what a press would do (the same `useChoice` the server resolves USE with), the cab's buttons
 * and the call. Words come from `texts.ts`; a key is the player's own binding, which replaces the "E" of the rules.
 */

export interface PromptInput {
  /** The player's own USE key, as the label shows it. */
  readonly key: string;
  /** Where the card was last seen, or null when no one has seen it yet. */
  readonly spot: (card: CardId) => string | null;
}

/** The line for the nearest place that answers a press, or null when none does. */
export function usePrompt(choice: UseChoice, table: BaseTable, input: PromptInput): string | null {
  const { answer } = choice;
  switch (answer.kind) {
    case 'restore':
      return `${input.key} religa a energia`;
    case 'take':
      return `${input.key} pega o cartão ${CARD_META[answer.card].name}`;
    case 'pry':
      return `${input.key} força a grade`;
    case 'latch':
      return latchLine(table.barriers[answer.index], answer.use, input);
  }
}

function latchLine(def: BarrierDef, use: BarrierUse, input: PromptInput): string | null {
  if (use.kind === 'refused') return refusedLine(def, use.why, input);
  const opening = use.state.open;
  const verb = opening ? 'abre' : 'fecha';
  switch (def.kind) {
    case 'panel':
      return `${input.key} ${verb} a porta ${def.name}`;
    case 'card':
      if (!opening) return `${input.key} fecha a porta ${def.name}`;
      return use.paid ? `${input.key} passa o cartão na porta ${def.name}` : `${input.key} abre a porta ${def.name} por dentro`;
    case 'gate':
      return `${input.key} ${verb} o portão ${def.name}`;
    case 'grille':
      return `${input.key} ${verb} a grade ${def.name}`;
    case 'auto':
    case 'fire':
      return null;
  }
}

function refusedLine(def: BarrierDef, why: Extract<BarrierUse, { kind: 'refused' }>['why'], input: PromptInput): string | null {
  switch (why) {
    case 'sealed':
      return 'Porta lacrada: sala em contenção';
    case 'power':
      return def.kind === 'gate' ? `Portão ${def.name} sem energia` : `Porta ${def.name} sem energia`;
    case 'doorway':
      if (def.kind === 'gate') return 'Saia do vão do portão para fechar';
      return def.kind === 'grille' ? 'Saia da frente da grade para fechar' : 'Saia da frente da porta para fechar';
    case 'card':
      return def.card ? missingCardText(def.name, def.card, input.spot(def.card)) : null;
  }
}

/**
 * A zombie cannot work the panels. It says so when it stands at one, since its USE answers nothing there and a silent
 * press reads as a broken key.
 */
export function zombiePanelLine(table: BaseTable, world: BaseWorld, user: BaseUser): string | null {
  if (!user.zombie) return null;
  const near = interactionsOf(table, world).some((i) => i.ref.kind === 'panel'
    && i.who === 'people'
    && Math.abs(user.y - i.at.y) < USE_HEIGHT_UNITS
    && Math.hypot(user.x - i.at.x, user.z - i.at.z) < i.reach);
  return near ? 'Zumbis não sabem usar painéis' : null;
}

export interface CabKeys {
  readonly up: string;
  readonly down: string;
  readonly call: string;
}

export interface CabInput {
  readonly lifts: readonly Lift[];
  readonly floors: (y: number) => string;
  readonly lift: number;
  readonly trip: LiftTrip;
  readonly tick: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly held: ReadonlySet<CardId>;
  readonly cardRules: readonly LiftCardRule[];
  readonly keys: CabKeys;
  readonly powered: boolean;
  /** The last refusal the player got at this cab, while it still shows. */
  readonly refusal: string | null;
}

/**
 * What the cab's HUD line says while the player stands in it: the floor it is at, the two buttons with the floor each one
 * goes to (the card still missing for a stop is named), and the refusal that came last. A button with no floor to go to is
 * left out: a line that reads "I · Já é o térreo" looks like the key works.
 */
export function cabLine(input: CabInput): string {
  const lift = input.lifts[input.lift];
  const stops = lift.stops;
  const at = stops.indexOf(input.trip.to);
  const upStop = stops[at + 1];
  const downStop = stops[at - 1];
  const downCard = downStop === undefined ? null : liftCardFor(input.cardRules, input.trip.to, downStop);
  const missing = downCard !== null && cardShownFor(input.held, downCard) === null ? CARD_META[downCard].name : null;
  const up = upStop === undefined ? null : `${input.keys.up} sobe ao ${input.floors(upStop)}`;
  const down = downStop === undefined ? null
    : `${input.keys.down} desce ao ${input.floors(downStop)}${missing === null ? '' : ` (cartão ${missing})`}`;
  return [input.floors(input.trip.to), up, down, input.refusal].filter((part): part is string => part !== null).join(' · ');
}

/** Whether the player stands in this cab: inside its shaft, with feet on the floor the cab carries them on. */
export function inCabOf(lift: Lift, trip: LiftTrip, tick: number, x: number, y: number, z: number): boolean {
  return inFootprint(lift, x, z) && carriedBy(liftCab(lift, tick, trip), y);
}

/** A called cab as somebody at its shaft finds it. */
export interface CallState { readonly powered: boolean; readonly cabBusy: boolean; readonly atFloor: boolean }

/** Whether the call key does anything here now. */
export const canCallCab = (s: CallState): boolean => s.powered && !s.atFloor && !s.cabBusy;

/** A cab in reach from outside: what the call button says, or why it would not come now. */
export function callLine(input: CallState & { readonly keys: CabKeys }): string {
  if (!input.powered) return 'Elevador sem energia';
  if (input.atFloor) return 'Entre no elevador';
  if (input.cabBusy) return 'O elevador está vindo';
  return `${input.keys.call} chama o elevador`;
}


/** How long a cab's last refusal stays on its HUD line, in ms (tuning value). */
export const CAB_NOTICE_MS = 2500;
/** A refusal that comes this long after a lift order is the cab's answer to it, in ms (tuning value). */
export const LIFT_ANSWER_WINDOW_MS = 1500;
/** How near a called shaft's centre a player may call its cab, in units: the server's call reach (`base-director`). */
export const LIFT_CALL_REACH_UNITS = 175;
