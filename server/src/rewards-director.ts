import {
  CACHE_RESTOCK_TICKS, LOCKER_RESTOCK_TICKS, NO_BUFFS, RESTING_SANDBOX, SANDBOX_IDLE, SANDBOX_LEAVE_UNITS, SANDBOX_LOSS_HEAT,
  agitateReactor, calmReactor, drawSpecimen, pressSandbox, sandboxView, startSandbox, stepSandbox, specimenIndex, RESTING_BOONS, RESTING_REACTOR, WEAPON,
  REACTOR_BLACKOUT_TICKS, REACTOR_IMMUNE_TICKS, REACTOR_LEAVE_UNITS, REACTOR_REACH_UNITS,
  atReactorPlace, callDog, canUseRewards, dealPatients, disasterPace, dropReactorItems, grantBuff, hasBuffs, pressReactor, rewardChoice,
  rewardDamageShare, rewardPaceShare, rewardRows, rewardTakenShare, startReactorGame, stepBoons, stepBuffs, stepDog,
  stepGear, stepReactor, takeBoon, takeGear, takeReactorItem,
  type BaseRewards, type BoonKind, type Boons, type BuffKind, type Buffs, type CacheKind, type Dog, type DogBite,
  type DogSight, type ItemHolding, type ReactorState, type RewardChoice, type RewardEvent, type RewardRows,
  type RewardUser, type RewardWorld, type SandboxClock, type SandboxResult, type Vec3, type WeaponId,
} from '@calindra-strike/shared';

export interface RewardBody extends RewardUser {
  /** Coughing or falling from infection. The transition removes existing buffs. */
  readonly ill: boolean;
  /** A zombie can act and be targeted by the dog. */
  readonly awake: boolean;
}

export interface RewardPlayer extends RewardBody {
  /** The starting sidearm is their only gun. */
  readonly pistolOnly: boolean;
}

export interface RewardInput {
  /** True from the first zombie until the live round ends. Call step once per server tick during the round. */
  readonly active: boolean;
  /** Fresh feet positions, including a fallen carrier on the tick they fall, when available. */
  readonly bodies: readonly RewardBody[];
  /** Clear segment at dog height. Use the current collision world, including closed doors. */
  readonly clear: DogSight;
}

export type RewardOrder =
  | { readonly kind: 'arm'; readonly target: number; readonly weapon: WeaponId }
  | { readonly kind: 'cure'; readonly target: number }
  /** Restore full health and clear accumulated radiation and cold. */
  | { readonly kind: 'heal'; readonly target: number }
  /** Announce/equip the timed vest. takenShare is the source of its damage multiplier. */
  | { readonly kind: 'vest'; readonly target: number }
  | { readonly kind: 'blackout'; readonly ticks: number }
  | { readonly kind: 'leak-room'; readonly room: number };

export interface RewardStep {
  readonly events: readonly RewardEvent[];
  readonly harm: readonly DogBite[];
  readonly orders: readonly RewardOrder[];
}

interface RewardOutput {
  readonly events: RewardEvent[];
  readonly harm: DogBite[];
  readonly orders: RewardOrder[];
}

const output = (): RewardOutput => ({ events: [], harm: [], orders: [] });
const cooldowns = (places: readonly unknown[]): readonly number[] => places.map(() => 0);

function unseeded(): number {
  throw new Error('RewardsDirector: call reset(random) before the first step');
}

/** Owns a round's rewards with the clock advanced by step and the randomness supplied by reset. */
export class RewardsDirector {
  private readonly places: BaseRewards;
  private random: () => number = unseeded;
  private active = false;
  private clear: DogSight = () => false;
  private lockers: readonly number[];
  private caches: readonly number[];
  private boons: Boons = RESTING_BOONS;
  private reactor: ReactorState = RESTING_REACTOR;
  private sandbox: SandboxClock = SANDBOX_IDLE;
  private patients = 0;
  /** The creature of this round; -1 before the first round. */
  private specimen = -1;
  private readonly buffs = new Map<number, Buffs>();
  private readonly dogs = new Map<number, Dog>();
  private bodies = new Map<number, RewardBody>();

  constructor({ places }: { readonly places: BaseRewards }) {
    this.places = places;
    this.lockers = cooldowns(places.lockers);
    this.caches = cooldowns(places.caches);
  }

  reset(random: () => number): void {
    this.random = random;
    this.active = false;
    this.clear = () => false;
    this.lockers = cooldowns(this.places.lockers);
    this.caches = cooldowns(this.places.caches);
    this.boons = RESTING_BOONS;
    this.reactor = RESTING_REACTOR;
    this.sandbox = SANDBOX_IDLE;
    this.patients = dealPatients(this.places.beds, random);
    this.specimen = drawSpecimen(random, this.specimen);
    this.buffs.clear();
    this.dogs.clear();
    this.bodies.clear();
  }

  step(input: RewardInput): RewardStep {
    this.active = input.active;
    this.clear = input.clear;
    const out = output();
    this.lockers = stepGear(this.lockers);
    this.caches = stepGear(this.caches);
    this.updateBodies(input.bodies, out);
    if (!this.active) return out;

    const living = input.bodies.filter((body) => body.alive);
    const survivors = living.filter((body) => !body.zombie);
    this.stepFinds(survivors, living, out);
    if (this.dogs.size) this.stepDogs(living.filter((body) => body.zombie && body.awake), out);
    this.stepCore(out);
    this.stepScheduler(out);
    return out;
  }

  interactionFor(player: RewardUser, rival?: number): RewardChoice | null {
    return rewardChoice(this.places, this.world(player), player, rival);
  }

  /** Applies a press to current state and returns orders and events for immediate application by the caller. */
  use(player: RewardPlayer, rival?: number): RewardStep {
    const out = output();
    const choice = this.interactionFor(player, rival);
    if (!choice) return out;
    const previous = this.bodies.get(player.id);
    if (previous) this.releaseBody(previous, player, out);
    this.bodies.set(player.id, player);
    const { answer } = choice;
    switch (answer.kind) {
      case 'arm':
        this.lockers = takeGear(this.lockers, answer.index, LOCKER_RESTOCK_TICKS);
        out.orders.push({ kind: 'arm', target: player.id, weapon: answer.weapon });
        out.events.push({ kind: 'armed', target: player.id, locker: answer.index, weapon: answer.weapon });
        break;
      case 'cache':
        this.caches = takeGear(this.caches, answer.index, CACHE_RESTOCK_TICKS[answer.reward]);
        this.give(answer.reward, player, out);
        out.events.push({ kind: 'cache', target: player.id, cache: answer.index, reward: answer.reward });
        break;
      case 'boon':
        this.boons = takeBoon(this.boons, this.random);
        this.give(answer.reward, player, out);
        out.events.push({ kind: 'boon', phase: 'found', target: player.id, reward: answer.reward });
        break;
      case 'take':
        this.reactor = takeReactorItem(this.reactor, answer.item, player.id);
        out.events.push({ kind: 'reactor-item', target: player.id, item: answer.item });
        break;
      case 'start':
        this.reactor = startReactorGame(this.reactor, answer.station, player.id, this.random);
        out.events.push({ kind: 'reactor-game', target: player.id, station: answer.station, phase: 'started' });
        break;
      case 'press': {
        if (!this.coreGameValid(player)) break;
        const press = pressReactor(this.reactor, player.id, this.random);
        this.reactor = press.state;
        if (press.result) out.events.push({ kind: 'reactor-game', target: player.id, station: answer.station, phase: press.result });
        if (press.result === 'stable') this.grant(player.id, 'immune', REACTOR_IMMUNE_TICKS);
        break;
      }
      case 'sandbox-start':
        this.sandbox = startSandbox(this.sandbox, player.id, this.random);
        out.events.push({ kind: 'sandbox', target: player.id, phase: 'started' });
        break;
      case 'sandbox-press': {
        const press = pressSandbox(this.sandbox, player.id, this.random);
        this.sandbox = press.state;
        if (press.result) this.settleScheduler(player.id, press.result, out);
        break;
      }
    }
    return out;
  }

  /** Lay down what the departing player carried: at `at` when given, else where they were last seen. */
  forget(id: number, at?: Vec3): RewardStep {
    const out = output();
    const body = this.bodies.get(id);
    if (body) this.reactor = dropReactorItems(this.reactor, id, at ?? body);
    if (this.sandbox.kind === 'game' && this.sandbox.player === id) {
      const step = stepSandbox(this.sandbox, false);
      this.sandbox = step.state;
      if (step.result) this.settleScheduler(id, step.result, out);
    }
    this.bodies.delete(id);
    this.buffs.delete(id);
    this.dogs.delete(id);
    return out;
  }

  snapshot(): RewardRows {
    return rewardRows({
      ...this.world(),
      specimen: specimenIndex(this.specimen),
      patients: this.active ? this.patients : 0,
      buffs: [...this.buffs].map(([id, time]) => ({ id, time })),
      dogs: this.active ? [...this.dogs.values()] : [],
    });
  }

  damageShare(id: number): number { return rewardDamageShare(this.buffs.get(id) ?? NO_BUFFS); }
  takenShare(id: number): number { return rewardTakenShare(this.buffs.get(id) ?? NO_BUFFS); }
  immune(id: number): boolean { return (this.buffs.get(id)?.immune ?? 0) > 0; }
  paceShare(id: number): number { return rewardPaceShare(this.buffs.get(id) ?? NO_BUFFS); }
  turretsCool(): boolean { return this.active && this.reactor.kind === 'calm' && this.reactor.cool > 0; }
  /** How much faster the base's disasters run now: the being's heat, 1 while it sleeps. */
  reactorPace(): number { return this.active ? disasterPace(this.reactor) : 1; }

  private world(user?: RewardUser): RewardWorld {
    return {
      active: this.active, lockers: this.lockers, caches: this.caches,
      boon: this.active ? this.boons.find : null,
      reactor: this.active ? this.reactor : RESTING_REACTOR,
      sandbox: this.active ? sandboxView(this.sandbox) : RESTING_SANDBOX,
      coreReady: this.active && this.coreSupplied(REACTOR_REACH_UNITS, user),
    };
  }

  /** Whether the body still stands at the console, fit to play the Escalonador. */
  private atConsole(body: RewardBody): boolean {
    return canUseRewards(body) && !body.ill && atReactorPlace(body, this.places.sandbox.console, SANDBOX_LEAVE_UNITS);
  }

  private stepScheduler(out: RewardOutput): void {
    const player = this.sandbox.kind === 'game' ? this.sandbox.player : null;
    const operator = player === null ? undefined : this.bodies.get(player);
    const step = stepSandbox(this.sandbox, operator !== undefined && this.atConsole(operator));
    this.sandbox = step.state;
    if (player !== null && step.result) this.settleScheduler(player, step.result, out);
  }

  /** What a press or a lap did: a win calms the reactor's creature and rewards the player, a loss shakes it. */
  private settleScheduler(player: number, result: SandboxResult, out: RewardOutput): void {
    out.events.push({ kind: 'sandbox', target: player, phase: result });
    if (result === 'won') {
      this.grant(player, 'immune', REACTOR_IMMUNE_TICKS);
      this.grant(player, 'ammo');
      this.reactor = calmReactor(this.random);
    }
    if (result !== 'lost') return;
    const shaken = agitateReactor(this.reactor, this.places, SANDBOX_LOSS_HEAT);
    this.reactor = shaken.state;
    if (shaken.event) out.events.push({ kind: 'reactor', phase: shaken.event });
  }

  private grant(id: number, kind: BuffKind, ticks?: number): void {
    this.buffs.set(id, grantBuff(this.buffs.get(id) ?? NO_BUFFS, kind, ticks));
  }

  private give(kind: CacheKind | BoonKind, player: RewardPlayer, out: RewardOutput): void {
    const target = player.id;
    switch (kind) {
      case 'ammo':
        this.grant(target, 'ammo');
        break;
      case 'serum':
        this.grant(target, 'immune');
        out.orders.push({ kind: 'cure', target });
        break;
      case 'kit':
        this.grant(target, 'vest');
        out.orders.push({ kind: 'vest', target });
        if (player.pistolOnly) out.orders.push({ kind: 'arm', target, weapon: WEAPON.RIFLE });
        break;
      case 'crystal':
        this.grant(target, 'pace');
        break;
      case 'spring':
        out.orders.push({ kind: 'heal', target });
        break;
      case 'dog':
        this.dogs.set(target, callDog(player, this.clear));
        break;
    }
  }

  private updateBodies(bodies: readonly RewardBody[], out: RewardOutput): void {
    const next = new Map(bodies.map((body) => [body.id, body]));
    for (const previous of this.bodies.values()) this.releaseBody(previous, next.get(previous.id), out);
    this.bodies = next;
    for (const [id, buffs] of this.buffs) {
      const time = stepBuffs(buffs);
      if (hasBuffs(time)) this.buffs.set(id, time);
      else this.buffs.delete(id);
    }
  }

  private releaseBody(previous: RewardBody, now: RewardBody | undefined, out: RewardOutput): void {
    const available = now && canUseRewards(now);
    if (!available && canUseRewards(previous)) this.reactor = dropReactorItems(this.reactor, previous.id, now ?? previous);
    if (available && (previous.ill || !now.ill)) return;
    this.buffs.delete(previous.id);
    if (this.dogs.delete(previous.id) && this.active) out.events.push({ kind: 'dog-left', target: previous.id });
  }

  private stepFinds(survivors: readonly RewardBody[], living: readonly RewardBody[], out: RewardOutput): void {
    const previous = this.boons.find;
    this.boons = stepBoons(this.boons, this.places.nooks, survivors, living, this.random);
    const current = this.boons.find;
    if (!previous && current) out.events.push({ kind: 'boon', phase: 'appeared', nook: current.nook });
    if (previous && !current) out.events.push({ kind: 'boon', phase: 'expired', nook: previous.nook });
  }

  private stepDogs(zombies: readonly RewardBody[], out: RewardOutput): void {
    for (const [id, dog] of this.dogs) {
      const owner = this.bodies.get(id);
      if (!owner) continue;
      const step = stepDog(dog, owner, zombies, this.clear);
      if (step.dog) this.dogs.set(id, step.dog);
      else {
        this.dogs.delete(id);
        out.events.push({ kind: 'dog-left', target: id });
      }
      if (step.bite) out.harm.push(step.bite);
    }
  }

  private coreSupplied(reach: number, user?: RewardUser): boolean {
    if (this.reactor.kind !== 'hot') return false;
    const atCore = (item: ItemHolding | null): boolean => {
      if (item?.kind !== 'carried') return false;
      const carrier = user?.id === item.by ? user : this.bodies.get(item.by);
      return carrier !== undefined && canUseRewards(carrier) && atReactorPlace(carrier, this.places.core, reach);
    };
    return atCore(this.reactor.items.sample) && atCore(this.reactor.items.boron);
  }

  private coreGameValid(player?: RewardUser): boolean {
    if (this.reactor.kind !== 'hot' || !this.reactor.game) return false;
    const game = this.reactor.game;
    const operator = player ?? this.bodies.get(game.player);
    return operator !== undefined && canUseRewards(operator)
      && atReactorPlace(operator, this.places[game.station], REACTOR_LEAVE_UNITS)
      && (game.station === 'tank' || this.coreSupplied(REACTOR_LEAVE_UNITS, player));
  }

  private stepCore(out: RewardOutput): void {
    const step = stepReactor(this.reactor, this.places, this.coreGameValid(), this.random);
    this.reactor = step.state;
    if (step.event) out.events.push({ kind: 'reactor', phase: step.event });
    if (step.event === 'overheated') {
      out.orders.push({ kind: 'blackout', ticks: REACTOR_BLACKOUT_TICKS }, { kind: 'leak-room', room: this.places.reactorRoom });
    }
  }
}
