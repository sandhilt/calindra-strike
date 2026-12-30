import {
  AIR_MAX_TICKS, CARD_IDS, CARD_REACH_UNITS, PART_KINDS, SHORT_TIMING, SPILL_TIMING, TICK_MS, USE_HEIGHT_UNITS, barriersFromRows, carriedBy,
  civiliansLeft, escapeChoice, escapeNeed, escapeStateOf, hazardChoice, inFootprint, inTerminalReach, insideBox, isGamePress, liftCab, nearestFieldRadio, parkedTrip, readEscape,
  minesNear, readHazards, roomsOf, ruleId, ticksToSeconds, useChoice,
  type BaseEscape, type BaseHazards, type BaseSnapshot, type BaseTable, type CardId, type CardItem, type EscapeRef, type EscapeRows,
  type HazardChoice, type HazardRows, type HazardState, type LiftTrip, type MapDef, type PartKind, type PlayerState, type RewardRows,
  type RoomSeal, type SealTiming, type UseChoice, type Vec3,
  type BarrierBox,
} from '../../shared/src/index.ts';
import { describeRewards, rewardChoiceFor, rewardUseOf, type RewardUse } from './rewards.ts';

/**
 * What an agent reads about the base (get_state `base`): the blackout, the cards in hand and on the floor, what USE would
 * do now, the called lift, the escape by helicopter, the hazards that run and the rewards. Built from the snapshot's `ba`,
 * `bc`, `es`, `hz` and `rw` with the same shared rules the client and the server use, so an agent reads what a player
 * would see. Null on a map without base systems.
 */

type Relative = (p: { x: number; z: number }) => { distance: number | null; bearingDeg: number | null };

/** The card kinds in the words an agent reads: their Portuguese names, as the game's texts say them. */
const CARD_NAME: Readonly<Record<CardId, string>> = { blue: 'azul', red: 'vermelho', yellow: 'amarelo', master: 'root', sandbox: 'Sandbox' };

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

/** The reboot terminal's name for the USE line: a survivor holds USE there for the reboot. */
const TERMINAL_PLACE = 'terminal de reinício';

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
    case 'turret': return `torreta do OOM Killer ${SIDE_NAME[table.turrets[ref.index].side]}`;
    case 'code-red': return 'poste do KERNEL PANIC';
    case 'satellite': return 'antena do satélite';
    case 'part': return `peça ${PART_NAME[ref.part]}`;
    case 'tank': return 'tanque de combustível';
    case 'can': return 'galão';
    case 'pad': return 'heliporto';
    case 'civilian': return `processo órfão ${ref.id + 1}`;
  }
}

/** The escape's rule state as the table reads it, from the snapshot rows. */
function escapeStateFor(table: BaseEscape, rows: EscapeRows, tick: number, powered: boolean) {
  return escapeStateOf(readEscape(rows, table), table, { powered, tick });
}

/** The escape as the viewer reads it: what is missing, the helicopter and what the viewer carries. */
function describeEscape(table: BaseEscape, rows: EscapeRows, selfId: number, tick: number) {
  const view = readEscape(rows, table);
  const { helicopter, satellite } = view;
  return {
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
  };
}

/** The centre of a box's floor: where a hazard sits for the distance an agent reads. */
const centreOf = (box: BarrierBox & { readonly minY: number }): Vec3 =>
  ({ x: (box.minX + box.maxX) / 2, y: box.minY, z: (box.minZ + box.maxZ) / 2 });

/** Seconds left in a sealed room (to its doors locking, or to their opening), or null while it is idle. */
function sealSeconds(seal: RoomSeal, timing: SealTiming): number | null {
  if (seal.phase === 'idle') return null;
  return ticksToSeconds(seal.phase === 'warning' ? timing.warnTicks - seal.age : timing.endTicks - seal.age);
}

/** An agent reads the armed mines this near, as a player who looks at the ground sees them (units, tuning value). */
const MINE_SIGHT_UNITS = 400;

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
    const at = accident.kind === 'wreck' ? places.wrecks[accident.spot]?.at : places.casks[accident.spot];
    out.push({ hazard: accident.kind, where: null, secondsLeft: null, at: at ?? null });
  }
  state.mines.forEach((mine, index) => {
    if (mine.phase === 'fuse') out.push({ hazard: 'mine', where: null, secondsLeft: ticksToSeconds(mine.left), at: places.mines[index] ?? null });
  });
  if (state.lightning.phase === 'glow') out.push({ hazard: 'lightning', where: null, secondsLeft: null, at: state.lightning.target.at });
  return out;
}

/** The point of a list nearest to a place, measured across the floor. */
function nearestOf(points: readonly { readonly x: number; readonly z: number }[], at: { readonly x: number; readonly z: number }) {
  const sorted = points.toSorted((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z));
  return sorted[0] ?? at;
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
 * and bearing), the room the viewer is sealed in with the way out, and the viewer's own air, dose and cold.
 */
function describeHazards(places: BaseHazards, rows: HazardRows | undefined, self: PlayerState | null, selfId: number, describeRelative: Relative) {
  const state = readHazards(rows ?? {}, places);
  const relativeTo = (at: Vec3 | null) => (at ? describeRelative({ x: at.x, z: at.z }) : { distance: null, bearingDeg: null });
  const running = runningHazards(places, state)
    .map((h) => ({ hazard: h.hazard, where: h.where, secondsLeft: h.secondsLeft === null ? null : Math.round(h.secondsLeft * 10) / 10, ...relativeTo(h.at) }))
    .sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
  const sealedRoom = self ? sealedRoomOf(places, state, self, describeRelative) : null;
  const body = self ? state.bodies.find((b) => b.id === selfId) : undefined;
  return {
    running,
    minesNear: self ? minesNear(places.mines, state.mines, self, MINE_SIGHT_UNITS).map(({ at }) => describeRelative(at)) : [],
    sealedRoom,
    meters: {
      airSeconds: body && body.air < AIR_MAX_TICKS ? ticksToSeconds(body.air) : null,
      dose: body && body.dose > 0 ? Math.round(body.dose) : null,
      cold: body && body.cold > 0 ? Math.round(body.cold) : null,
    },
  };
}

/**
 * The place a USE press would answer for this viewer now, across the systems of the base. A tie keeps the system read
 * first, as the server does (`Game.useBase`): base, escape, hazard, radio, reward. The reactor needle a player is working is
 * answered before anything else.
 */
export interface BaseUse {
  readonly system: 'base' | 'escape' | 'hazard' | 'radio' | 'reward';
  readonly place: string;
  readonly answer: string;
  /** Horizontal distance from the viewer to the place; rounded when an agent reads it. */
  readonly distance: number;
  /** The reboot terminal: a survivor holds USE there for the reboot, a single press does nothing. */
  readonly hold: boolean;
  /** The barrier a door answer works on, so a door event for it answers the press. */
  readonly door: number | null;
  /** Why a card door or a latch refuses, when it does. */
  readonly refused: string | null;
}

export interface BaseUseInput {
  readonly map: MapDef;
  /** The base snapshot `ba`; absent while no zombie round has one, and then the doors and the reboot do not answer. */
  readonly base: BaseSnapshot | undefined;
  readonly held: readonly number[];
  readonly self: PlayerState | null;
  readonly selfId: number;
  readonly time: number;
  readonly escape: EscapeRows | undefined;
  readonly hazards: HazardRows | undefined;
  readonly rewards: RewardRows | undefined;
  readonly zombie: boolean;
  /** The zombie round is in its reboot phase: the reboot terminal takes a USE hold while a survivor stands at it. */
  readonly rebooting: boolean;
}

const NO_REFUSAL = { hold: false, door: null, refused: null } as const;

/** The doors, cards and panels, or the reboot terminal when it is nearer than every door (the server's rival). */
function doorUse(map: MapDef, base: BaseSnapshot, barriers: NonNullable<MapDef['barriers']>, access: NonNullable<MapDef['access']>, input: BaseUseInput, self: PlayerState, tick: number): Omit<BaseUse, 'system'> | null {
  const { held, zombie, rebooting } = input;
  const table: BaseTable = { barriers, access, rooms: roomsOf(barriers, map.interiors) };
  const world = { barriers: barriersFromRows(barriers, base.b), cards: base.c.map(([index, x, y, z, seen]): CardItem => ({ card: CARD_IDS[index], seen, at: { x, y, z }, holder: null })), powered: base.p === 0, tick };
  const user = { x: self.x, y: self.y, z: self.z, zombie, held: new Set<CardId>(held.map((index) => CARD_IDS[index])) };
  const terminal = map.terminal;
  const terminalDistance = rebooting && !zombie && terminal && inTerminalReach(terminal, self)
    ? Math.hypot(self.x - terminal.x, self.z - terminal.z)
    : Infinity;
  const door = useChoice(table, world, user, terminalDistance);
  if (door) {
    return {
      place: placeOf(map, door),
      answer: door.answer.kind,
      distance: door.distance,
      hold: false,
      door: door.ref.kind === 'barrier' ? door.ref.index : null,
      refused: door.answer.kind === 'latch' && door.answer.use.kind === 'refused' ? door.answer.use.why : null,
    };
  }
  if (terminalDistance === Infinity) return null;
  return { place: TERMINAL_PLACE, answer: 'reboot', distance: terminalDistance, hold: true, door: null, refused: null };
}

function rewardCandidate(choice: RewardUse & { readonly distance: number }): BaseUse {
  return { system: 'reward', place: choice.place, answer: choice.answer, distance: choice.distance, ...NO_REFUSAL };
}

export function nearestBaseUse(input: BaseUseInput): BaseUse | null {
  const { map, self, zombie, base } = input;
  if (!self) return null;
  const tick = Math.round(input.time / TICK_MS);
  const powered = base !== undefined && base.p === 0;
  // The snapshot sends the rule rows only in a live zombie round; the server answers at rest too, and at rest they read empty.
  const reward = rewardChoiceFor(map, input.rewards ?? {}, self, input.selfId, zombie);
  // A game the player is in, the reactor's needle or the Escalonador, takes the press over anything nearer.
  if (reward && isGamePress(reward.answer)) return rewardCandidate(rewardUseOf(reward));
  const candidates: BaseUse[] = [];
  if (base && map.barriers && map.access) {
    const door = doorUse(map, base, map.barriers, map.access, input, self, tick);
    if (door) candidates.push({ system: 'base', ...door });
  }
  if (map.rescue) {
    const user = { id: ruleId(input.selfId), x: self.x, y: self.y, z: self.z, zombie, alive: true, able: !self.fallen && !self.dropping };
    const escape = escapeChoice(map.rescue, escapeStateFor(map.rescue, input.escape ?? [], tick, powered), user);
    if (escape) candidates.push({ system: 'escape', place: escapePlaceOf(map.rescue, escape.ref), answer: escape.answer, distance: escape.distance, ...NO_REFUSAL });
  }
  if (map.hazards) {
    const state = readHazards(input.hazards ?? {}, map.hazards);
    const hazard = hazardChoice(map.hazards, { active: state.active, shock: state.shock, quake: state.quake }, { x: self.x, y: self.y, z: self.z, zombie });
    if (hazard) candidates.push({ system: 'hazard', place: HAZARD_PLACE[hazard.answer.kind], answer: hazard.answer.kind, distance: hazard.distance, ...NO_REFUSAL });
  }
  if (!zombie && map.rescue) {
    const distance = nearestFieldRadio(map.rescue.radios, self);
    if (distance < Infinity) candidates.push({ system: 'radio', place: 'rádio de campo', answer: 'call', distance, ...NO_REFUSAL });
  }
  if (reward) candidates.push(rewardCandidate(rewardUseOf(reward)));
  return candidates.reduce<BaseUse | null>((best, c) => (!best || c.distance < best.distance ? c : best), null);
}

/** A USE place as an agent reads it: where, what the press does, how far, and the refusal when there is one. */
function readableUse(use: BaseUse) {
  return {
    system: use.system,
    place: use.place,
    answer: use.answer,
    distance: Math.round(use.distance),
    ...(use.hold ? { hold: true } : {}),
    refused: use.refused,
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
  hazardRows: HazardRows | undefined,
  selfId: number,
  rewardRows?: RewardRows,
  zombie = false,
  rebooting = false,
): object | null {
  if (!base || !map.barriers || !map.access) return null;
  const tick = Math.round(time / TICK_MS);
  const powered = base.p === 0;
  const heldCards = held.map((index) => CARD_IDS[index]);
  const use = nearestBaseUse({ map, base, held, self, selfId, time, escape: escapeRows, hazards: hazardRows, rewards: rewardRows, zombie, rebooting });
  const lying: CardItem[] = base.c.map(([index, x, y, z, seen]) => ({ card: CARD_IDS[index], seen, at: { x, y, z }, holder: null }));
  const trips = tripsOf(map, base);
  const shaft = self ? map.lifts.findIndex((lift, i) => lift.called && inFootprint(lift, self.x, self.z) && carriedBy(liftCab(lift, tick, trips[i]), self.y)) : -1;
  const rewards = describeRewards(map, rewardRows, self, selfId, zombie);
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
    use: use ? readableUse(use) : null,
    escape: map.rescue && escapeRows ? describeEscape(map.rescue, escapeRows, selfId, tick) : null,
    ...(rewards ? { rewards } : {}),
    hazards: map.hazards ? describeHazards(map.hazards, hazardRows, self, selfId, describeRelative) : null,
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
