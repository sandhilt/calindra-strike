import {
  AIR_MAX_TICKS, CARD_IDS, CARD_REACH_UNITS, PART_KINDS, TICK_MS, USE_HEIGHT_UNITS, barriersFromRows, carriedBy, civiliansLeft, escapeChoice,
  escapeNeed, escapeStateOf, hazardChoice, inFootprint, insideBox, liftCab, parkedTrip, readEscape, readHazards, roomsOf, ruleId,
  SHORT_TIMING, SPILL_TIMING, ticksToSeconds, useChoice,
  type BaseEscape, type BaseHazards, type BaseSnapshot, type BaseTable, type CardId, type CardItem, type EscapeChoice, type EscapeRef,
  type EscapeRows, type HazardChoice, type HazardRows, type HazardState, type LiftTrip, type MapDef, type PartKind, type PlayerState, type RoomSeal,
  type SealTiming, type UseChoice, type Vec3,
} from '../../shared/src/index.ts';

/**
 * What an agent reads about the base (get_state `base`): the blackout, the cards in hand and on the floor, what USE would
 * do now, the called lift, the escape by helicopter and the hazards that run. Built from the snapshot's `ba`, `bc`, `es` and
 * `hz` with the same shared rules the client and the server use, so an agent reads what a player would see. Null on a map
 * without base systems.
 */

type Relative = (p: { x: number; z: number }) => { distance: number | null; bearingDeg: number | null };

/** The card kinds in the words an agent reads: their Portuguese names, as the game's texts say them. */
const CARD_NAME: Readonly<Record<CardId, string>> = { blue: 'azul', red: 'vermelho', yellow: 'amarelo', master: 'de comando' };

/** The room names in the words the game writes them (the map holds them without accents). */
const ROOM_NAME: Readonly<Record<string, string>> = { armazem: 'armazém', laboratorio: 'laboratório', necroterio: 'necrotério' };
const roomName = (places: BaseHazards, room: number): string => {
  const key = places.rooms[room]?.name ?? '';
  return ROOM_NAME[key] ?? key;
};

/** A hazard place's name for the USE line an agent reads. */
const HAZARD_PLACE: Readonly<Record<HazardChoice['answer']['kind'], string>> = { cut: 'disjuntor', valve: 'válvula', dig: 'escombros' };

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

/** The centre of a box's floor: where a hazard sits for the distance an agent reads. */
const centreOf = (box: { minX: number; maxX: number; minY: number; minZ: number; maxZ: number }): Vec3 =>
  ({ x: (box.minX + box.maxX) / 2, y: box.minY, z: (box.minZ + box.maxZ) / 2 });

/** Seconds left in a sealed room (to its doors locking, or to their opening), or null while it is idle. */
function sealSeconds(seal: RoomSeal, timing: SealTiming): number | null {
  if (seal.phase === 'idle') return null;
  return ticksToSeconds(seal.phase === 'warning' ? timing.warnTicks - seal.age : timing.endTicks - seal.age);
}

/** One hazard that runs now: where it is, the seconds it has left when it counts, and the place it sits at. */
interface RunningHazard {
  readonly hazard: string;
  readonly where: string | null;
  readonly secondsLeft: number | null;
  readonly at: Vec3 | null;
}

/** Every hazard that runs now, in the order the rule state lists them. */
function runningHazards(places: BaseHazards, state: HazardState): RunningHazard[] {
  const out: RunningHazard[] = [];
  const seals = [{ hazard: 'fire', seal: state.short, timing: SHORT_TIMING }, { hazard: 'spill', seal: state.spill, timing: SPILL_TIMING }] as const;
  for (const { hazard, seal, timing } of seals) {
    if (seal.phase === 'idle') continue;
    const room = places.rooms[seal.room];
    out.push({ hazard, where: roomName(places, seal.room), secondsLeft: sealSeconds(seal, timing), at: room ? centreOf(room) : null });
  }
  if (state.flood.level > 0 || state.flood.filling) out.push({ hazard: 'flood', where: null, secondsLeft: null, at: places.valve.at });
  if (state.lava.clock !== null) out.push({ hazard: 'lava', where: null, secondsLeft: null, at: null });
  if (state.quake.shake !== null) out.push({ hazard: 'quake', where: null, secondsLeft: null, at: null });
  if (state.quake.rubble?.solid) out.push({ hazard: 'rubble', where: null, secondsLeft: null, at: centreOf(places.rubble[state.quake.rubble.site]) });
  if (state.shock.phase === 'loose') out.push({ hazard: 'shock', where: null, secondsLeft: null, at: places.cables[state.shock.spot]?.at ?? null });
  if (state.duct.phase === 'running') out.push({ hazard: 'duct', where: null, secondsLeft: null, at: places.ducts[state.duct.spot] ?? null });
  if (state.nitrogen.leak) {
    const room = places.nitrogenRooms[state.nitrogen.leak.room];
    out.push({ hazard: 'nitrogen', where: room?.name ?? null, secondsLeft: null, at: room ? centreOf(room) : null });
  }
  for (const accident of state.accidents.running) {
    const at = accident.kind === 'wreck' ? places.wrecks[accident.spot] : places.casks[accident.spot];
    out.push({ hazard: accident.kind, where: null, secondsLeft: null, at: at ?? null });
  }
  state.mines.forEach((mine, index) => {
    if (mine.phase === 'fuse') out.push({ hazard: 'mine', where: null, secondsLeft: ticksToSeconds(mine.left), at: places.mines[index] ?? null });
  });
  if (state.lightning.phase === 'glow') out.push({ hazard: 'lightning', where: null, secondsLeft: null, at: state.lightning.target.at });
  return out;
}

/** The room the viewer stands sealed in, with the seconds it has left and the nearest duct, the way out. */
function sealedRoomOf(places: BaseHazards, state: HazardState, self: PlayerState, describeRelative: Relative) {
  for (const [seal, timing] of [[state.short, SHORT_TIMING], [state.spill, SPILL_TIMING]] as const) {
    if (seal.phase === 'sealed' && insideBox(places.rooms[seal.room], self)) {
      return { room: roomName(places, seal.room), secondsLeft: sealSeconds(seal, timing), way: 'ducts', nearestDuct: describeRelative(nearestOf(places.ducts, self)) };
    }
  }
  return null;
}

/**
 * The hazards of the base as the viewer reads them: what runs (nearest first, with the seconds it counts and the distance
 * and bearing), the room the viewer is sealed in with the way out, the viewer's own air, dose and cold, and the hazard
 * place USE would act on. A hazard place is one of the breakers, the valve or the rubble to dig.
 */
function describeHazards(places: BaseHazards, rows: HazardRows | undefined, self: PlayerState | null, selfId: number, describeRelative: Relative) {
  const state = readHazards(rows ?? {}, places);
  const relativeTo = (at: Vec3 | null) => (at ? describeRelative({ x: at.x, z: at.z }) : { distance: null, bearingDeg: null });
  const running = runningHazards(places, state)
    .map((h) => ({ hazard: h.hazard, where: h.where, secondsLeft: h.secondsLeft === null ? null : Math.round(h.secondsLeft * 10) / 10, ...relativeTo(h.at) }))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  const sealedRoom = self ? sealedRoomOf(places, state, self, describeRelative) : null;
  const body = self ? state.bodies.find((b) => b.id === selfId) : undefined;
  const press = self ? hazardChoice(places, { shock: state.shock, quake: state.quake }, { x: self.x, y: self.y, z: self.z, zombie: false }) : null;
  return {
    running,
    sealedRoom,
    meters: {
      airSeconds: body && body.air < AIR_MAX_TICKS ? ticksToSeconds(body.air) : null,
      dose: body && body.dose > 0 ? Math.round(body.dose) : null,
      cold: body && body.cold > 0 ? Math.round(body.cold) : null,
    },
    use: press ? { system: 'hazard', place: HAZARD_PLACE[press.answer.kind], answer: press.answer.kind, distance: Math.round(press.distance) } : null,
  };
}

/** The point of a list nearest to a place, measured across the floor. */
function nearestOf(points: readonly { readonly x: number; readonly z: number }[], at: { readonly x: number; readonly z: number }) {
  const sorted = points.toSorted((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
  return sorted[0] ?? at;
}

/**
 * The system USE answers with, in the server's order (`Game.useBase`): the base's place is the bar, the escape's place must
 * be nearer than it, and a hazard's place nearer than both. Null when none applies. Distances are null for no place.
 */
function useSystem(base: number | null, escape: number | null, hazard: number | null): 'base' | 'escape' | 'hazard' | null {
  const byBase = base ?? Infinity;
  const byEscape = escape !== null && escape < byBase ? escape : byBase;
  if (hazard !== null && hazard < byEscape) return 'hazard';
  if (escape !== null && escape < byBase) return 'escape';
  return base === null ? null : 'base';
}

export function describeBaseState(
  map: MapDef,
  base: BaseSnapshot | undefined,
  held: readonly number[],
  self: PlayerState | null,
  time: number,
  describeRelative: Relative,
  escapeRows: EscapeRows | undefined,
  hazardRows: HazardRows | undefined,
  selfId: number,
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
  const escape = map.rescue && escapeRows ? describeEscape(map.rescue, escapeRows, selfId, self, tick, powered) : null;
  const hazards = map.hazards ? describeHazards(map.hazards, hazardRows, self, selfId, describeRelative) : null;
  // USE answers with the nearest place of either system; the base's place wins a tie, as the server reads it.
  const baseUse = choice
    ? { system: 'base', place: placeOf(map, choice), answer: choice.answer.kind, distance: Math.round(choice.distance), refused: choice.answer.kind === 'latch' && choice.answer.use.kind === 'refused' ? choice.answer.use.why : null }
    : null;
  const system = useSystem(baseUse?.distance ?? null, escape?.use?.distance ?? null, hazards?.use?.distance ?? null);
  const nearest = system === 'hazard' ? hazards?.use ?? null : system === 'escape' ? escape?.use ?? null : system === 'base' ? baseUse : null;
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
    hazards,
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
