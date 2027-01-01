import {
  CARD_IDS, TICK_MS, barrierRows, blackoutTicksLeft, cardShownFor, carriedBy, dealCards,
  dropCards, GRILLE_PRY_HEALTH, heldBy, inDoorway, inFootprint, isPowered, liftCardFor, liftCab, opensInto, parkedTrip, POWER_ON, pryBarrier, restingBarrier,
  restorePower, roomsOf, sealBarrier, sendLift, shutBarrier, startBlackout, stepBarrier, stepPower, takeCard, useChoice,
  type BarrierUse, type BaseAccess, type BaseEvent, type BaseRefusal, type BaseSnapshot, type LiftOrder, type BaseTable, type BaseUser, type BaseWorld, type BarrierBox, type BarrierDef,
  type BarrierState, type CardId, type CardItem, type FreeFloor, type Lift, type LiftTrip, type MapDef, type PowerState, type UseChoice, type Vec3,
} from '@calindra-strike/shared';

/**
 * The base's systems for one round: barriers, card holdings and the cards on the floor, the power, and the lift trips
 * of called lifts. The server asks it three things: `step` once a tick, `use` and `order` when a player asks, and
 * `snapshot` for the wire. It reads no clock and no random source; the caller passes both in.
 */

/** A standing person or zombie: where they are and whether they are a zombie. Their cards are the director's to know. */
export interface BasePlayer extends Vec3 {
  readonly id: number;
  readonly zombie: boolean;
}

export interface BaseInput {
  readonly tick: number;
  /** Every standing player and zombie, for the sensors of automatic doors and the holding of card doors. */
  readonly bodies: readonly Vec3[];
  /** The people among them: a vehicle gate never shuts on one. */
  readonly people: readonly Vec3[];
  /** The zombies that clawed this tick: a shut door or grille in reach of one of them gives way over time. */
  readonly clawing: readonly Vec3[];
}

/** A called lift waits this far horizontally from the shaft's centre for a call (the preview's prompt radius, units). */
export const LIFT_CALL_REACH_UNITS = 175;

export interface BaseDirectorOptions {
  readonly map: MapDef;
  /** Whether a floor point is clear for a card that is moved off its spot. The server answers from the collision world. */
  readonly free: FreeFloor;
}

export class BaseDirector {
  private readonly map: MapDef;
  private readonly defs: readonly BarrierDef[];
  private readonly table: BaseTable;
  private readonly free: FreeFloor;
  private barriers: readonly BarrierState[];
  private cards: readonly CardItem[] = [];
  private power: PowerState = POWER_ON;
  private trips: readonly LiftTrip[];
  /** Barriers of a contained room: each is sealed as soon as nobody stands in its doorway, and held until the room is released. */
  private contained: ReadonlySet<number> = new Set();
  private tick = 0;

  constructor({ map, free }: BaseDirectorOptions) {
    if (!map.barriers || !map.access) throw new Error(`${map.id} has no base barriers`);
    this.map = map;
    this.defs = map.barriers;
    this.table = { barriers: map.barriers, access: map.access, rooms: roomsOf(map.barriers, map.interiors) };
    this.free = free;
    this.barriers = map.barriers.map(restingBarrier);
    this.trips = map.lifts.map(parkedTrip);
  }

  /** The access places of the map, which the card rules read. */
  get access(): BaseAccess {
    return this.table.access;
  }

  /** The stops a cab asks a card for when it goes down into them: the walker needs it in hand to be carried there. */
  get liftCards(): readonly { readonly floor: number; readonly card: CardId }[] {
    return this.table.access.liftCards;
  }

  /** States of the barriers, in the order of `MapDef.barriers`. */
  get barrierStates(): readonly BarrierState[] {
    return this.barriers;
  }

  /** The last trip of each lift, in the order of `MapDef.lifts`. */
  get liftTrips(): readonly LiftTrip[] {
    return this.trips;
  }

  get powered(): boolean {
    return isPowered(this.power);
  }

  /** The cards lying on the floor now, and where: what a bot may walk to. */
  cardsOnFloor(): { readonly card: CardId; readonly at: Vec3 }[] {
    return this.cards.flatMap((item) => (item.at ? [{ card: item.card, at: item.at }] : []));
  }

  /** The cards a player holds now. */
  held(id: number): readonly CardId[] {
    return heldBy(this.cards, id);
  }

  /** A new round: everything that breaks starts whole, the power is on, the cards are dealt again and the cabs wait at the top. */
  reset(random: () => number): void {
    this.barriers = this.defs.map(restingBarrier);
    this.cards = dealCards(this.table.access, random, this.free);
    this.contained = new Set();
    this.power = POWER_ON;
    this.trips = this.map.lifts.map(parkedTrip);
  }

  /** One tick of the systems that run on their own: barriers that sense or get clawed, and the end of a blackout. */
  step({ tick, bodies, people, clawing }: BaseInput): BaseEvent[] {
    this.tick = tick;
    const events: BaseEvent[] = [];
    const powered = isPowered(this.power);
    this.barriers = this.barriers.map((state, index) => {
      const step = stepBarrier(this.defs[index], state, { bodies, people, clawing, powered, tick });
      if (step.broken) events.push({ k: 'door', index });
      const seals = this.contained.has(index) && !step.state.sealed && !bodies.some((at) => inDoorway(this.defs[index], at));
      return seals ? sealBarrier(this.defs[index], step.state, true, tick) : step.state;
    });
    const timer = stepPower(this.power, tick);
    this.power = timer.state;
    if (timer.restored) events.push({ k: 'power', on: 1 });
    return events;
  }

  /** Code Red: every open grille shuts, but for one with somebody in its mouth. */
  shutGrilles(bodies: readonly Vec3[], clearanceUnits: number, heightUnits: number): void {
    this.barriers = this.barriers.map((state, index) => {
      const def = this.defs[index];
      if (def.kind !== 'grille') return state;
      const blocked = bodies.some((at) => Math.abs(at.y - def.y) < heightUnits && Math.hypot(at.x - def.x, at.z - def.z) < clearanceUnits);
      return blocked ? state : shutBarrier(def, state, this.tick);
    });
  }

  /** Holds the doors and shutters of a room shut, so a fire or a leak stays inside. Its duct grilles still open: they are the way out. */
  containRoom(room: BarrierBox): void {
    this.contained = new Set(this.defs.flatMap((def, index) => (def.kind !== 'grille' && opensInto(def, room) ? [index] : [])));
  }

  /** Lets go of the contained room: its shutters go up, and its doors work again. */
  releaseRoom(): void {
    this.barriers = this.barriers.map((state, index) => (this.contained.has(index) ? sealBarrier(this.defs[index], state, false, this.tick) : state));
    this.contained = new Set();
  }

  /** Cuts the power for a blackout from the current tick. */
  startBlackout(): BaseEvent[] {
    this.power = startBlackout(this.tick);
    return [{ k: 'power', on: 0 }];
  }

  /** What USE would do for this player now, or null. The bots ask the same table. `rival` is a nearer USE action's distance. */
  interactionFor(player: BasePlayer, rival?: number): UseChoice | null {
    return useChoice(this.table, this.world(), this.user(player), rival);
  }

  /** Resolves a fresh USE press with `interactionFor` and applies it. */
  use(player: BasePlayer, rival?: number): BaseEvent[] {
    const choice = this.interactionFor(player, rival);
    if (!choice) return [];
    const { answer } = choice;
    switch (answer.kind) {
      case 'latch':
        return this.latch(player.id, answer.index, answer.use);
      case 'pry':
        return this.pry(answer.index);
      case 'restore':
        this.power = restorePower(this.power);
        return [{ k: 'power', on: 1 }];
      case 'take':
        this.cards = takeCard(this.cards, answer.card, player.id);
        return [];
    }
  }

  /**
   * A cab order: up or down one stop from inside, or a call to the stop nearest the caller from anywhere near the shaft.
   * Riding down into a stop that asks for a card needs that card, from inside the cab only.
   */
  order(player: BasePlayer, order: LiftOrder): BaseEvent[] {
    const refuse = (why: BaseRefusal): BaseEvent[] => [{ k: 'refused', id: player.id, why }];
    if (player.zombie) return refuse('zombie');
    if (!isPowered(this.power)) return refuse('power');
    const shaft = this.shaftFor(player, order);
    if (!shaft) return refuse('range');
    const { index, inside } = shaft;
    const lift = this.map.lifts[index];
    const trip = this.trips[index];
    const target = this.targetStop(lift, trip, player, order);
    if (target === null || target === trip.to) return refuse('nowhere');
    const card = inside ? liftCardFor(this.table.access.liftCards, trip.to, target) : null;
    if (card && cardShownFor(new Set(heldBy(this.cards, player.id)), card) === null) {
      return [{ k: 'denied', id: player.id, card, seen: this.seenOf(card), lift: index }];
    }
    const next = sendLift(lift, trip, target, this.tick);
    if (!next) return refuse('busy');
    this.trips = this.trips.map((t, i) => (i === index ? next : t));
    return [];
  }

  /** A player's cards fall where they stood: on death, and when they leave the game. */
  dropCards(id: number, at: Vec3): void {
    this.cards = dropCards(this.cards, id, at);
  }

  snapshot(msAt: (tick: number) => number): BaseSnapshot {
    const lifts = this.trips.flatMap((trip, i): [number, number, number, number][] => {
      const top = this.map.lifts[i].stops[this.map.lifts[i].stops.length - 1];
      const parked = trip.from === top && trip.to === top && trip.departs === 0;
      return parked ? [] : [[i, trip.from, trip.to, msAt(trip.departs)]];
    });
    const lying = this.cards.flatMap((item): [number, number, number, number, number][] =>
      item.at ? [[CARD_IDS.indexOf(item.card), item.at.x, item.at.y, item.at.z, item.seen]] : []);
    return {
      b: barrierRows(this.defs, this.barriers, this.tick),
      l: lifts,
      c: lying,
      p: Math.round(blackoutTicksLeft(this.power, this.tick) * TICK_MS),
    };
  }

  /** The card kinds a player holds, as indices in `CARD_IDS`: their own part of the snapshot. */
  heldIndices(id: number): number[] {
    return heldBy(this.cards, id).map((card) => CARD_IDS.indexOf(card));
  }

  private world(): BaseWorld {
    return { barriers: this.barriers, cards: this.cards, powered: isPowered(this.power), tick: this.tick };
  }

  private user(player: BasePlayer): BaseUser {
    return { x: player.x, y: player.y, z: player.z, zombie: player.zombie, held: new Set<CardId>(heldBy(this.cards, player.id)) };
  }

  private seenOf(card: CardId): number {
    return this.cards.find((item) => item.card === card)?.seen ?? -1;
  }

  private latch(id: number, index: number, use: BarrierUse): BaseEvent[] {
    if (use.kind === 'moved') {
      this.barriers = this.barriers.map((state, i) => (i === index ? use.state : state));
      return [];
    }
    if (use.why === 'card') {
      const card = this.defs[index].card;
      return card ? [{ k: 'denied', id, card, seen: this.seenOf(card), door: index }] : [];
    }
    return [{ k: 'refused', id, why: use.why }];
  }

  private pry(index: number): BaseEvent[] {
    const step = pryBarrier(this.defs[index], this.barriers[index], GRILLE_PRY_HEALTH, this.tick);
    this.barriers = this.barriers.map((state, i) => (i === index ? step.state : state));
    return step.broken ? [{ k: 'door', index }] : [];
  }

  private shaftFor(player: BasePlayer, order: LiftOrder): { index: number; inside: boolean } | null {
    const { lifts } = this.map;
    if (order === 'call') {
      const near = lifts
        .map((lift, index) => ({ index, distance: Math.hypot(player.x - (lift.minX + lift.maxX) / 2, player.z - (lift.minZ + lift.maxZ) / 2) }))
        .filter(({ distance }) => distance < LIFT_CALL_REACH_UNITS)
        .sort((a, b) => a.distance - b.distance)[0];
      return near ? { index: near.index, inside: this.inCab(near.index, player) } : null;
    }
    const index = lifts.findIndex((_, i) => this.inCab(i, player));
    return index < 0 ? null : { index, inside: true };
  }

  private inCab(index: number, player: BasePlayer): boolean {
    const lift = this.map.lifts[index];
    return inFootprint(lift, player.x, player.z) && carriedBy(liftCab(lift, this.tick, this.trips[index]), player.y);
  }

  private targetStop(lift: Lift, trip: LiftTrip, player: BasePlayer, order: LiftOrder): number | null {
    if (order === 'call') {
      return lift.stops.reduce((best, stop) => (Math.abs(stop - player.y) < Math.abs(best - player.y) ? stop : best));
    }
    const step = order === 'up' ? 1 : -1;
    return lift.stops[lift.stops.indexOf(trip.to) + step] ?? null;
  }
}
