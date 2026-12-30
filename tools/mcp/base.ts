import {
  CARD_IDS, CARD_REACH_UNITS, TICK_MS, USE_HEIGHT_UNITS, barriersFromRows, carriedBy, inFootprint, liftCab, parkedTrip, roomsOf,
  useChoice, type BaseSnapshot, type BaseTable, type CardId, type CardItem, type LiftTrip, type MapDef, type PlayerState, type UseChoice,
} from '../../shared/src/index.ts';

/**
 * What an agent reads about the base (get_state `base`): the blackout, the cards in hand and on the floor, what USE would
 * do now, and the called lift. Built from the snapshot's `ba` and `bc` with the same shared rules the client and the
 * server use, so an agent reads what a player would see. Null on a map without base systems.
 */

type Relative = (p: { x: number; z: number }) => { distance: number | null; bearingDeg: number | null };

/** The card kinds in the words an agent reads: their Portuguese names, as the game's texts say them. */
const CARD_NAME: Readonly<Record<CardId, string>> = { blue: 'azul', red: 'vermelho', yellow: 'amarelo', master: 'de comando' };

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

export function describeBaseState(
  map: MapDef,
  base: BaseSnapshot | undefined,
  held: readonly number[],
  self: PlayerState | null,
  time: number,
  describeRelative: Relative,
): object | null {
  if (!base || !map.barriers || !map.access) return null;
  const tick = Math.round(time / TICK_MS);
  const barriers = barriersFromRows(map.barriers, base.b);
  const lying: CardItem[] = base.c.map(([index, x, y, z, seen]) => ({ card: CARD_IDS[index], seen, at: { x, y, z }, holder: null }));
  const powered = base.p === 0;
  const table: BaseTable = { barriers: map.barriers, access: map.access, rooms: roomsOf(map.barriers, map.interiors) };
  const heldCards = held.map((index) => CARD_IDS[index]);
  const user = self ? { x: self.x, y: self.y, z: self.z, zombie: false, held: new Set<CardId>(heldCards) } : null;
  const choice = user ? useChoice(table, { barriers, cards: lying, powered, tick }, user) : null;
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
    use: choice ? { place: placeOf(map, choice), answer: choice.answer.kind, refused: choice.answer.kind === 'latch' && choice.answer.use.kind === 'refused' ? choice.answer.use.why : null } : null,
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
