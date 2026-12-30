import {
  SATELLITE_CRASH_DOWN_CHANCE, activateCodeRed, armAllTurrets, beginFill, beginPour, callCivilian, carriedPart, civiliansOutside,
  codeRedActorOf, codeRedContext, dropSatellite, escapeChoice, escapePlaces, escapeRows, fuelReady, gameId,
  initialAircraftState, initialCodeRedState, initialHelicopterState, initialSatelliteState, initialTurretsState,
  presentPerson, queueSatelliteCall, readEscape, releaseSupplies, restartTurret, rollRescueCrash, ruleId, spendPart, startCivilians,
  startSupplies, stepAircraft, stepCivilians, stepCodeRed, stepHelicopter, stepSatellite, stepSupplies, stepTurrets, radarZombies, inTurretConsoleReach,
  radioCallAllowed, radioWantsHelicopter, takeCan, takePart, toggleTurretConsole, turretSideCode, useSatellite,
  type AircraftActor, type AircraftEvent, type BarrierBox, type BaseEscape, type CivilianEvent, type EscapeChoice, type EscapeEvent,
  type EscapeHarm, type EscapeOrder, type EscapePlace, type EscapeRows, type EscapeState, type EscapeStep, type EscapeUser,
  type HelicopterActor, type HelicopterEvent, type Holder, type PartKind, type SatelliteActor, type SatelliteEvent,
  type SupplyEvent, type TurretActor, type TurretEvent, type TurretTarget, type Vec3,
} from '@calindra-strike/shared';

/**
 * The escape of the Base Militar for one round: turrets, Code Red, the satellite, spare parts and fuel, the civilians, the
 * helicopter and the falling aircraft. The server calls `step` once a tick, `use` when a player presses USE and `leave`
 * when a player dies or quits. The rules hold no clock and no random source: `reset` takes the random source, `step` the
 * tick. Player ids are numbers here; the rules' string ids convert only through `ruleId` and `gameId`.
 */

/** A standing person or zombie, as the escape sees them this tick. Dead players are passed to `leave`, not here. */
export interface EscapePlayer extends Vec3 {
  readonly id: number;
  readonly zombie: boolean;
  readonly alive: boolean;
  /** On foot and able to use things. Coughing survivors are able. */
  readonly able: boolean;
  /** Frozen zombies take multiplied turret damage and do not bite. */
  readonly frozen?: boolean;
  /** Infected and falling before rising as a zombie: not awake and not able to act. */
  readonly falling?: boolean;
}

/** A lift cab and its shaft: a civilian who follows somebody through it rides the cab. */
export interface EscapeCab {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly y: number;
  readonly moving: boolean;
}

export interface EscapeInput {
  readonly tick: number;
  /** True from the first zombie rise until the round resets. Nothing breaks, falls or fails before it. */
  readonly active: boolean;
  /** The base's power, for the turret consoles. */
  readonly powered: boolean;
  /** The system has been rebooted for the round (the caller's power panel state). Boarding needs it. */
  readonly rebooted: boolean;
  readonly storm: boolean;
  /** The reactor was just calmed: turrets fire without heating. */
  readonly turretsCool?: boolean;
  /** Visibility multiplier for open-air turrets (weather). */
  readonly rangeMult?: number;
  /** Everybody alive: survivors and zombies, bots and players alike. */
  readonly people: readonly EscapePlayer[];
  /** Line of sight from a turret head to an aim point, from the collision world. */
  readonly hasLineOfSight: (from: Vec3, to: Vec3) => boolean;
  /** Whether a floor point is clear for a crash site, from the collision world. */
  readonly isSpotClear?: (x: number, z: number) => boolean;
  readonly cabs?: readonly EscapeCab[];
}

const NOTHING: EscapeStep = { events: [], harm: [], orders: [] };
const stepOf = (events: readonly EscapeEvent[], orders: readonly EscapeOrder[] = []): EscapeStep => ({ events, harm: [], orders });

const userOf = (player: EscapePlayer): EscapeUser => ({
  id: ruleId(player.id), x: player.x, y: player.y, z: player.z, zombie: player.zombie, alive: player.alive, able: player.able,
});

const holds = (holder: Holder, id: string): boolean => holder.kind === 'carried' && holder.by === id;

function supplyEvent(event: SupplyEvent): EscapeEvent {
  switch (event.kind) {
    case 'part-dropped':
      return { k: 'part-dropped', part: event.part, by: gameId(event.by) };
    case 'can-dropped':
      return { k: 'can-dropped', by: gameId(event.by) };
    case 'filled':
      return { k: 'fuel-filled', by: gameId(event.by) };
    case 'poured':
      return { k: 'fuel-poured', by: gameId(event.by), percent: event.percent };
    case 'cancelled':
      return { k: 'fuel-stopped', by: gameId(event.by), job: event.job, why: event.why };
  }
}

function civilianEvent(event: CivilianEvent): EscapeEvent {
  switch (event.kind) {
    case 'waiting':
      return { k: 'civilian-waiting', id: event.id, why: event.why };
    case 'boarded':
      return { k: 'civilian-boarded', id: event.id };
    case 'bitten':
      return { k: 'civilian-bitten', id: event.id };
    case 'lost':
      return { k: 'civilian-lost', id: event.id };
  }
}

function satelliteEvent(event: SatelliteEvent): EscapeEvent | null {
  switch (event.type) {
    case 'satelliteDown':
      return { k: 'satellite-down', reason: event.reason };
    case 'callQueued':
      return { k: 'call-queued' };
    case 'releasePendingCall':
      return { k: 'call-released' };
    case 'alignmentStarted':
      return { k: 'satellite-align', by: gameId(event.actorId) };
    case 'alignmentCancelled':
      return { k: 'satellite-cancel', by: gameId(event.actorId), why: event.reason };
    case 'axisLocked':
      return { k: 'satellite-axis', by: gameId(event.actorId), axis: event.axis, locked: true };
    case 'lockFailed':
      return { k: 'satellite-axis', by: gameId(event.actorId), axis: 1, locked: false };
    case 'satelliteRestored':
      return { k: 'satellite-restored', by: gameId(event.actorId) };
  }
}

function aircraftEvent(event: AircraftEvent): EscapeEvent | null {
  switch (event.type) {
    case 'flyoverStarted':
      return { k: 'flyover', kind: event.kind, started: true };
    case 'flyoverEnded':
      return { k: 'flyover', kind: event.kind, started: false };
    case 'crashStarted':
      return { k: 'crash-started', kind: event.kind, zone: event.zone, x: event.x, z: event.z };
    case 'crashWarning':
      return { k: 'crash-warning', kind: event.kind, remainingTicks: event.remainingTicks };
    case 'crashImpacted':
      return { k: 'crash-impact', kind: event.kind, zone: event.zone, x: event.x, z: event.z };
    case 'crashPhaseChanged':
      return { k: 'crash-phase', kind: event.kind, phase: event.phase };
    case 'wreckRemoved':
      return { k: 'wreck-gone', kind: event.kind };
    case 'crashImpactDamage':
    case 'wreckFireDamage':
      return null;
  }
}

function helicopterEvent(event: HelicopterEvent): EscapeEvent | null {
  switch (event.type) {
    case 'helicopterCalled':
      return { k: 'heli-called', firstCall: event.firstCall };
    case 'landingStarted':
      return { k: 'heli-landing' };
    case 'landingCrashed':
      return { k: 'heli-landing-crashed' };
    case 'helicopterLanded':
      return { k: 'heli-landed' };
    case 'helicopterBroke':
      return { k: 'heli-broke', part: event.part };
    case 'repairStarted':
      return { k: 'repair-started', by: gameId(event.actorId) };
    case 'repairCancelled':
      return { k: 'repair-cancelled', by: gameId(event.actorId), why: event.why };
    case 'helicopterRepaired':
      return { k: 'heli-repaired', by: gameId(event.actorId), part: event.part };
    case 'helicopterCritical':
      return { k: 'heli-critical' };
    case 'helicopterExploded':
      return { k: 'heli-exploded' };
    case 'wreckGone':
      return { k: 'heli-wreck-gone' };
    case 'padUseRefused':
      return { k: 'pad-refused', by: gameId(event.actorId), why: event.why };
    case 'lastCallStarted':
      return { k: 'last-call', by: gameId(event.actorId), takeOffTick: event.takeOffAtTick };
    case 'lastCallCancelled':
      return { k: 'last-call-cancelled', why: event.why };
    case 'helicopterTookOff':
      return { k: 'escape', ids: event.survivorIds.map(gameId) };
    case 'helicopterDamage':
      return null;
  }
}

export class EscapeDirector {
  private readonly escape: BaseEscape;
  private random: () => number = () => 0;
  private st: EscapeState;
  /** A call that Code Red or a released satellite queues for the helicopter's next step. */
  private callPending = false;
  /** This tick's pad presses, in the order USE pressed them. */
  private padPresses: string[] = [];
  /** Players who died or quit since the last step. */
  private departures: { readonly id: string; readonly at: Vec3 }[] = [];
  /** Reads the zombies the console radar may show this tick: null while every turret is off, so the field is absent. */
  private readRadar: (() => readonly Vec3[]) | null = null;
  /** The landing's rescue crash answer, given to the helicopter on the tick after the landing starts. */
  private rescueCrashed = false;

  constructor(escape: BaseEscape) {
    this.escape = escape;
    this.st = this.freshState(this.random);
  }

  /** The rule state as the rules read it. Read it; change it only through `step`, `use` and `leave`. */
  get state(): EscapeState {
    return this.st;
  }

  /** A new round: everything starts whole and the satellite and the supplies are dealt again from the random source. */
  reset(random: () => number): void {
    this.random = random;
    this.st = this.freshState(random);
    this.callPending = false;
    this.padPresses = [];
    this.departures = [];
    this.rescueCrashed = false;
  }

  /** One tick of everything that runs on its own. Answers the events for the wire, the harm to apply and the orders. */
  step(input: EscapeInput): EscapeStep {
    const { escape, random } = this;
    const { tick } = input;
    this.readRadar = null;
    const events: EscapeEvent[] = [];
    const harm: EscapeHarm[] = [];
    const orders: EscapeOrder[] = [];
    const pad = escape.helicopterPad;
    const users = input.people.map(userOf);
    const people = users.map(presentPerson);

    // Departures first: what the leaver carried falls where they stood.
    const departed = this.departures;
    this.departures = [];
    const supplyStep = stepSupplies(this.st.supplies, { people, departed, padReady: this.st.helicopter.phase === 'ok' });
    let supplies = supplyStep.state;
    supplyStep.events.forEach((e) => events.push(supplyEvent(e)));

    const civilianStep = stepCivilians(this.st.civilians, {
      tick,
      people,
      heli: { ready: this.st.helicopter.phase === 'ok', flying: this.st.helicopter.phase === 'departed', at: pad },
      zombies: input.people.filter((p) => p.zombie).map((p) => ({ at: p, biting: p.alive && !p.frozen })),
      cabs: input.cabs,
    });
    civilianStep.events.forEach((e) => events.push(civilianEvent(e)));
    const civilians = civilianStep.state;

    // The helicopter: this tick's pad presses, the call and the rescue-crash answer from the landing before.
    const helicopterActors: HelicopterActor[] = users.map((u, i) => ({
      id: u.id,
      at: input.people[i],
      alive: u.alive,
      survivor: u.alive && !u.zombie,
      able: u.able,
      hasNeededPart: this.st.helicopter.phase === 'broken' && holds(supplies.parts[this.st.helicopter.part], u.id),
    }));
    const heliStep = stepHelicopter(pad, this.st.helicopter, {
      tick,
      active: input.active,
      actors: helicopterActors,
      useBy: this.padPresses,
      callRequested: this.callPending,
      rescueCrashed: this.rescueCrashed,
      rebooted: input.rebooted,
      fuelReady: fuelReady(supplies),
      civiliansOutside: civiliansOutside(civilians),
      random,
    });
    this.callPending = false;
    this.padPresses = [];

    const aircraftActors: AircraftActor[] = users.map((u) => ({ id: u.id, x: u.x, y: u.y, z: u.z, isZombie: u.zombie, alive: u.alive }));
    let aircraft = this.st.aircraft;
    for (const event of heliStep.events) {
      const mapped = helicopterEvent(event);
      if (mapped) events.push(mapped);
      if (event.type === 'landingStarted') {
        // A landing may end in a rescue crash; the helicopter learns it on the next tick.
        const roll = rollRescueCrash(aircraft, { bounds: escape.crashBounds, actors: aircraftActors, random, isSpotClear: input.isSpotClear });
        aircraft = roll.state;
        this.rescueCrashed = roll.crashed;
        roll.events.forEach((e) => {
          const m = aircraftEvent(e);
          if (m) events.push(m);
        });
      } else if (event.type === 'helicopterRepaired') {
        const spent = spendPart(supplies, event.part, event.actorId, escape.partSpots, random);
        if (spent.kind === 'done') supplies = spent.state;
      } else if (event.type === 'helicopterDamage') {
        harm.push({ target: gameId(event.actorId), damage: event.damage, cause: event.cause });
      }
    }

    // The satellite: its outage timer, and the alignment of whoever stands at the dish.
    const satelliteActors: SatelliteActor[] = users.map((u, i) => ({
      id: u.id, x: u.x, y: u.y, z: u.z, isZombie: u.zombie, alive: u.alive, falling: input.people[i].falling ?? false,
    }));
    const satelliteStep = stepSatellite(escape.satellite, this.st.satellite, {
      tick, active: input.active, storm: input.storm, actors: satelliteActors, random,
    });
    let satellite = satelliteStep.state;
    satelliteStep.events.forEach((e) => {
      const m = satelliteEvent(e);
      if (m) events.push(m);
    });

    // The falling aircraft. A crash inside the base may knock the satellite out.
    const aircraftStep = stepAircraft(aircraft, {
      tick, active: input.active, bounds: escape.crashBounds, actors: aircraftActors, random, isSpotClear: input.isSpotClear,
    });
    aircraft = aircraftStep.state;
    for (const event of aircraftStep.events) {
      const mapped = aircraftEvent(event);
      if (mapped) events.push(mapped);
      if (event.type === 'crashImpactDamage') {
        harm.push({ target: gameId(event.actorId), damage: event.damage, cause: 'crash' });
      } else if (event.type === 'wreckFireDamage') {
        harm.push({ target: gameId(event.actorId), damage: event.damage, cause: 'fire' });
      } else if (event.type === 'crashImpacted' && event.zone === 'base' && satellite.status === 'ok' && random() < SATELLITE_CRASH_DOWN_CHANCE) {
        const down = dropSatellite(satellite, 'crash');
        satellite = down.state;
        down.events.forEach((e) => {
          const m = satelliteEvent(e);
          if (m) events.push(m);
        });
      }
    }

    // Turrets: zombies only, and only the awake ones. Their damage comes out as harm, credited to nobody.
    const targets: TurretTarget[] = users.map((u, i) => ({
      id: u.id,
      x: u.x,
      y: u.y,
      z: u.z,
      isZombie: u.zombie,
      alive: u.alive,
      active: !(input.people[i].falling ?? false),
      frozen: input.people[i].frozen ?? false,
    }));
    const turretStep = stepTurrets(escape.turrets, this.st.turrets, {
      tick, powered: input.powered, rangeMult: input.rangeMult, noOverheat: input.turretsCool, targets, hasLineOfSight: input.hasLineOfSight,
    });
    if (turretStep.state.turrets.some((t) => t.live)) {
      // Only read when somebody stands at a console, and once a tick: it traces a line from every live turret to every zombie.
      let seen: readonly Vec3[] | undefined;
      this.readRadar = () => (seen ??= radarZombies(escape.turrets, turretStep.state, { targets, rangeMult: input.rangeMult, hasLineOfSight: input.hasLineOfSight }));
    }
    turretStep.events.forEach((e) => {
      const m = turretEvent(e);
      if (m) events.push(m);
      if (e.type === 'turretFired') harm.push({ target: gameId(e.targetId), damage: e.damage, cause: 'turret' });
    });

    const codeRedStep = stepCodeRed(this.st.codeRed);
    if (codeRedStep.events.length > 0) events.push({ k: 'code-red-ended' });

    this.st = {
      tick,
      active: input.active,
      powered: input.powered,
      rebooted: input.rebooted,
      turrets: turretStep.state,
      codeRed: codeRedStep.state,
      satellite,
      supplies,
      helicopter: heliStep.state,
      civilians,
      aircraft,
    };
    return { events, harm, orders };
  }

  /** What USE would do for this person now, or null. The bots ask the same table. `rival` is a nearer USE action's distance. */
  interactionFor(player: EscapePlayer, rival?: number): EscapeChoice | null {
    return escapeChoice(this.escape, this.st, userOf(player), rival);
  }

  /** The places of the escape in play now, with where each stands. The bots read what to walk to from here. */
  places(): EscapePlace[] {
    return escapePlaces(this.escape, this.st);
  }

  /** Resolves a fresh USE press with `interactionFor` and applies it. */
  use(player: EscapePlayer, rival?: number): EscapeStep {
    const choice = this.interactionFor(player, rival);
    if (!choice) return NOTHING;
    const { ref, answer } = choice;
    switch (ref.kind) {
      case 'console':
        return this.toggleConsole(player, ref.index);
      case 'turret':
        return this.restartOne(player, ref.index);
      case 'code-red':
        return this.raiseCodeRed(player, ref.index);
      case 'satellite':
        return this.alignSatellite(player);
      case 'part':
        return this.takeOnePart(player, ref.part);
      case 'tank':
        return this.fillOneCan(player, ref.index);
      case 'can':
        return this.takeOneCan(player);
      case 'pad':
        return this.padPress(player, answer);
      case 'civilian':
        return this.callOneCivilian(player, ref.id);
    }
  }

  /** Whether a press on a field radio asks for the helicopter now: the pad is empty and it is not the round's first. */
  radioAsks(): boolean {
    return radioWantsHelicopter(this.st);
  }

  /** A field radio's helicopter request, through the satellite rule. Refused while the dish is down; true when queued. */
  radioCall(): boolean {
    if (!radioCallAllowed(this.st)) return false;
    this.callPending = true;
    return true;
  }

  /** A player dies or quits: their part and can drop where they stood, and their followers wait. In the calm their supplies fall immediately. */
  leave(id: number, { x, y, z }: Vec3): EscapeStep {
    const who = ruleId(id);
    const departed = { id: who, at: { x, y, z } };
    this.padPresses = this.padPresses.filter((pressed) => pressed !== who);
    if (this.st.active) {
      this.departures.push(departed);
      return NOTHING;
    }
    const released = releaseSupplies(this.st.supplies, departed);
    this.st = { ...this.st, supplies: released.state };
    return stepOf(released.events.map(supplyEvent));
  }

  /** The radar blips for a living human at `at`: the zombies the turrets could engage, when one is on and a console is in reach. */
  radarFor(at: Vec3): readonly (readonly [x: number, z: number])[] | null {
    if (!this.readRadar || !this.escape.consoles.some((console) => inTurretConsoleReach(console, at))) return null;
    return this.readRadar().map((zombie): [number, number] => [Math.round(zombie.x), Math.round(zombie.z)]);
  }

  /** The escape's rows for the wire: only what is not at rest. */
  snapshot(): EscapeRows {
    return escapeRows(this.st, this.escape);
  }

  /** The solid boxes of the escape now: the parked helicopter and each wreck. The same boxes both sides see on the wire. */
  solids(): readonly BarrierBox[] {
    return readEscape(this.snapshot(), this.escape).solids;
  }

  private freshState(random: () => number): EscapeState {
    return {
      tick: 0,
      active: false,
      powered: true,
      rebooted: false,
      turrets: initialTurretsState(this.escape.turrets),
      codeRed: initialCodeRedState(),
      satellite: initialSatelliteState(random),
      supplies: startSupplies(this.escape.partSpots, random),
      helicopter: initialHelicopterState(),
      civilians: startCivilians(this.escape.civilians),
      aircraft: initialAircraftState(),
    };
  }

  private toggleConsole(player: EscapePlayer, index: number): EscapeStep {
    const result = toggleTurretConsole(this.escape.turrets, this.escape.consoles[index], this.st.turrets, turretActorOf(player), this.st.powered);
    if (result.kind !== 'ok') return NOTHING;
    this.st = { ...this.st, turrets: result.state };
    const side = this.escape.consoles[index].side;
    return stepOf([{ k: 'console', side: turretSideCode(side), wanted: result.state.consoles[side].wanted, by: player.id }]);
  }

  private restartOne(player: EscapePlayer, index: number): EscapeStep {
    const result = restartTurret(this.escape.turrets, this.st.turrets, index, turretActorOf(player));
    if (result.kind !== 'ok') return NOTHING;
    this.st = { ...this.st, turrets: result.state };
    return stepOf([{ k: 'turret-restarted', index, by: player.id }]);
  }

  private raiseCodeRed(player: EscapePlayer, index: number): EscapeStep {
    const actor = codeRedActorOf(userOf(player));
    const result = activateCodeRed([this.escape.codeRedPosts[index]], this.st.codeRed, actor, codeRedContext(this.st), this.st.tick);
    if (result.kind !== 'ok') return NOTHING;
    this.st = { ...this.st, codeRed: result.state };
    const events: EscapeEvent[] = [];
    const orders: EscapeOrder[] = [];
    for (const event of result.events) {
      switch (event.type) {
        case 'codeRedActivated':
          events.push({ k: 'code-red', by: player.id, post: index, helicopter: event.helicopter });
          break;
        case 'shutGrilles':
          orders.push({ kind: 'shut-grilles', clearanceUnits: event.clearanceUnits, heightUnits: event.heightUnits });
          break;
        case 'armTurrets':
          this.st = { ...this.st, turrets: armAllTurrets(this.st.turrets).state };
          events.push({ k: 'turrets-armed' });
          break;
        case 'callHelicopter':
          this.callPending = true;
          break;
        case 'queueHelicopterCall': {
          const queued = queueSatelliteCall(this.st.satellite);
          this.st = { ...this.st, satellite: queued.state };
          queued.events.forEach((e) => {
            const m = satelliteEvent(e);
            if (m) events.push(m);
          });
          break;
        }
        case 'codeRedAlarmEnded':
          break;
      }
    }
    return stepOf(events, orders);
  }

  private alignSatellite(player: EscapePlayer): EscapeStep {
    const actor: SatelliteActor = { id: ruleId(player.id), x: player.x, y: player.y, z: player.z, isZombie: player.zombie, alive: player.alive, falling: false };
    const result = useSatellite(this.escape.satellite, this.st.satellite, actor, { random: this.random, helicopterGone: this.st.helicopter.phase === 'gone' });
    if (result.kind !== 'ok') return NOTHING;
    this.st = { ...this.st, satellite: result.state };
    const events: EscapeEvent[] = [];
    for (const event of result.events) {
      const m = satelliteEvent(event);
      if (m) events.push(m);
      if (event.type === 'releasePendingCall') this.callPending = true;
    }
    return stepOf(events);
  }

  private takeOnePart(player: EscapePlayer, part: PartKind): EscapeStep {
    const user = userOf(player);
    const previous = carriedPart(this.st.supplies, user.id);
    const result = takePart(this.st.supplies, part, presentPerson(user));
    if (result.kind !== 'done') return NOTHING;
    this.st = { ...this.st, supplies: result.state };
    const events: EscapeEvent[] = [];
    if (previous) events.push({ k: 'part-dropped', part: previous, by: player.id });
    events.push({ k: 'part-taken', part, by: player.id });
    return stepOf(events);
  }

  private fillOneCan(player: EscapePlayer, index: number): EscapeStep {
    const result = beginFill(this.st.supplies, this.escape.fuelTanks[index], presentPerson(userOf(player)));
    if (result.kind !== 'done') return NOTHING;
    this.st = { ...this.st, supplies: result.state };
    return NOTHING;
  }

  private takeOneCan(player: EscapePlayer): EscapeStep {
    const result = takeCan(this.st.supplies, presentPerson(userOf(player)));
    if (result.kind !== 'done') return NOTHING;
    this.st = { ...this.st, supplies: result.state };
    return stepOf([{ k: 'can-taken', by: player.id }]);
  }

  private padPress(player: EscapePlayer, answer: EscapeChoice['answer']): EscapeStep {
    if (answer === 'repair' || answer === 'last-call') {
      this.padPresses.push(ruleId(player.id));
      return NOTHING;
    }
    if (answer === 'pour') {
      const result = beginPour(this.st.supplies, this.escape.helicopterPad, presentPerson(userOf(player)), this.st.helicopter.phase === 'ok');
      if (result.kind === 'done') this.st = { ...this.st, supplies: result.state };
    }
    return NOTHING;
  }

  private callOneCivilian(player: EscapePlayer, id: number): EscapeStep {
    const result = callCivilian(this.st.civilians, id, presentPerson(userOf(player)), this.st.tick);
    if (result.kind !== 'done') return NOTHING;
    this.st = { ...this.st, civilians: result.state };
    return stepOf([{ k: 'civilian-called', id, by: player.id }]);
  }
}

function turretActorOf(player: EscapePlayer): TurretActor {
  return { id: ruleId(player.id), x: player.x, y: player.y, z: player.z, isZombie: player.zombie, alive: player.alive };
}

/** A turret event as the wire sees it. Console toggles and restarts are answered in their own methods, where the player is known. */
function turretEvent(event: TurretEvent): EscapeEvent | null {
  switch (event.type) {
    case 'sideArmed':
      return { k: 'side-armed', side: turretSideCode(event.side) };
    case 'turretOverheated':
      return { k: 'turret-overheated', index: event.index };
    case 'turretJamReady':
      return { k: 'turret-jam-ready', index: event.index };
    case 'turretFired':
      return { k: 'turret-fired', index: event.index, target: gameId(event.targetId) };
    case 'consoleToggled':
    case 'turretRestarted':
    case 'turretsArmedByCodeRed':
      return null;
  }
}
