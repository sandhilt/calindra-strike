import {
  CARD_IDS, CARD_REACH_UNITS, PART_KINDS, TICK_MS, USE_HEIGHT_UNITS, barriersFromRows, carriedBy, civiliansLeft, escapeChoice, escapeNeed,
  escapeStateOf, inFootprint, liftCab, parkedTrip, readEscape, roomsOf, ruleId, ticksToSeconds, useChoice,
  type BaseEscape, type BaseSnapshot, type BaseTable, type CardId, type CardItem, type EscapeChoice, type EscapeRef, type EscapeRows,
  type LiftTrip, type MapDef, type PartKind, type PlayerState, type RewardRows, type UseChoice,
} from '../../shared/src/index.ts';
import { describeRewards } from './rewards.ts';

/**
 * What an agent reads about the base (get_state `base`): the blackout, the cards in hand and on the floor, what USE would
 * do now, the called lift, and the escape by helicopter. Built from the snapshot's `ba`, `bc` and `es` with the same shared
 * rules the client and the server use, so an agent reads what a player would see. Null on a map without base systems.
 */

type Relative = (p: { x: number; z: number }) => { distance: number | null; bearingDeg: number | null };

/** The card kinds in the words an agent reads: their Portuguese names, as the game's texts say them. */
const CARD_NAME: Readonly<Record<CardId, string>> = { blue: 'azul', red: 'vermelho', yellow: 'amarelo', master: 'de comando' };

/** The escape's part and side names, in the same words as the game's texts. */
const PART_NAME: Readonly<Record<PartKind, string>> = { pa: 'pá do rotor', bateria: 'bateria', mangueira: 'mangueira hidráulica', vela: 'vela de ignição' };
const SIDE_NAME = { east: 'leste', west: 'oeste' } as const;

/** The trips of the called lifts as the snapshot names them; every other lift is parked at its top stop. */
function tripsOf(map: MapDef, base: BaseSnapshot): LiftTrip[] {
  const trips = map.lifts.map(parkedTrip);
  for (const [index, from, to, departsMs] of base.l) {
    if (index < trips.length) trips[index] = { from, to, departs: Math.round(departsMs / TICK_MS) };
  }
  return trips;
}

function placeOf(map: MapDef, choice: UseChoice): string {
  if (choice.ref.kind === 'barrier') return map.barriers?.[choice.ref.index]?.name ?? 'porta';
  if (choice.ref.kind === 'panel') return 'painel de energia';
  return `cartão ${CARD_NAME[choice.ref.card]}`;
}

function escapePlaceOf(table: BaseEscape, ref: EscapeRef): string {
  switch (ref.kind) {
    case 'console': return `console ${SIDE_NAME[table.consoles[ref.index].side]}`;
    case 'turret': return `torreta ${SIDE_NAME[table.turrets[ref.index].side]}`;
    case 'code-red': return 'poste do código vermelho';
    case 'satellite': return 'antena do satélite';
    case 'part': return `peça ${PART_NAME[ref.part]}`;
    case 'tank': return 'tanque de combustível';
    case 'can': return 'galão';
    case 'pad': return 'heliporto';
    case 'civilian': return `civil ${ref.id + 1}`;
  }
}

/** The escape as the viewer reads it: what is missing, the helicopter, what the viewer carries, and the escape's USE place. */
function describeEscape(table: BaseEscape, rows: EscapeRows, selfId: number, self: PlayerState | null, tick: number, powered: boolean) {
  const view = readEscape(rows, table);
  const state = escapeStateOf(view, table, { powered, tick });
  const user = self ? { id: ruleId(selfId), x: self.x, y: self.y, z: self.z, zombie: false, alive: true, able: !self.fallen && !self.dropping } : null;
  const choice: EscapeChoice | null = user ? escapeChoice(table, state, user) : null;
  const { helicopter, satellite } = view;
  return {
    escape: {
      rebooted: view.rebooted,
      active: view.active,
      missing: escapeNeed(view, tick),
      helicopter: { phase: helicopter.phase, takeOffInSeconds: helicopter.phase === 'ok' && helicopter.untilTick > 0 ? ticksToSeconds(helicopter.untilTick - tick) : null },
      satellite: { down: satellite.down, reason: satellite.reason },
      fuelPercent: Math.floor(view.fuel),
      civiliansLeft: civiliansLeft(view),
      carried: {
        parts: PART_KINDS.filter((kind) => view.parts[kind].by === selfId).map((kind) => PART_NAME[kind]),
        can: view.cans.some((can) => can.by === selfId),
      },
    },
    use: choice ? { system: 'escape', place: escapePlaceOf(table, choice.ref), answer: choice.answer, distance: Math.round(choice.distance) } : null,
  };
}

export function describeBaseState(
  map: MapDef,
  base: BaseSnapshot | undefined,
  held: readonly number[],
  self: PlayerState | null,
  time: number,
  describeRelative: Relative,
  escapeRows: EscapeRows | undefined,
  selfId: number,
  rewardRows?: RewardRows,
  zombie = false,
): object | null {
  if (!base || !map.barriers || !map.access) return null;
  const tick = Math.round(time / TICK_MS);
  const barriers = barriersFromRows(map.barriers, base.b);
  const lying: CardItem[] = base.c.map(([index, x, y, z, seen]) => ({ card: CARD_IDS[index], seen, at: { x, y, z }, holder: null }));
  const powered = base.p === 0;
  const table: BaseTable = { barriers: map.barriers, access: map.access, rooms: roomsOf(map.barriers, map.interiors) };
  const heldCards = held.map((index) => CARD_IDS[index]);
  const user = self ? { x: self.x, y: self.y, z: self.z, zombie, held: new Set<CardId>(heldCards) } : null;
  const choice = user ? useChoice(table, { barriers, cards: lying, powered, tick }, user) : null;
  const escape = map.rescue && escapeRows ? describeEscape(map.rescue, escapeRows, selfId, self, tick, powered) : null;
  const rewards = describeRewards(map, rewardRows, self, selfId, zombie);
  // USE answers with the nearest place of either system; the base's place wins a tie, as the server reads it.
  const baseUse = choice
    ? { system: 'base', place: placeOf(map, choice), answer: choice.answer.kind, distance: Math.round(choice.distance), refused: choice.answer.kind === 'latch' && choice.answer.use.kind === 'refused' ? choice.answer.use.why : null }
    : null;
  const nearest = escape?.use && (!baseUse || escape.use.distance < baseUse.distance) ? escape.use : baseUse;
  const trips = tripsOf(map, base);
  const shaft = self ? map.lifts.findIndex((lift, i) => lift.called && inFootprint(lift, self.x, self.z) && carriedBy(liftCab(lift, tick, trips[i]), self.y)) : -1;
  return {
    power: powered ? 'on' : 'out',
    blackoutSecondsLeft: Math.round(base.p / 100) / 10,
    cardsHeld: heldCards.map((card) => ({ card, name: CARD_NAME[card] })),
    cardsLying: lying.map((item) => ({
      card: item.card,
      name: CARD_NAME[item.card],
      spot: map.access?.cardSpots[item.seen]?.name ?? null,
      reachable: item.at !== null && self !== null && Math.hypot(self.x - item.at.x, self.z - item.at.z) < CARD_REACH_UNITS && Math.abs(self.y - item.at.y) < USE_HEIGHT_UNITS,
      ...describeRelative({ x: item.at?.x ?? 0, z: item.at?.z ?? 0 }),
    })),
    use: nearest,
    escape: escape?.escape ?? null,
    ...(rewards ? { rewards } : {}),
    lift: map.lifts.flatMap((lift, index) => lift.called ? [{
      index,
      floors: lift.stops.map((y) => ({ y, name: map.floors.find((floor) => floor.y === y)?.name ?? null })),
      atFloor: trips[index].to,
      moving: liftCab(lift, tick, trips[index]).moving !== 0,
      riding: shaft === index,
      ...describeRelative({ x: (lift.minX + lift.maxX) / 2, z: (lift.minZ + lift.maxZ) / 2 }),
    }] : []),
  };
}
