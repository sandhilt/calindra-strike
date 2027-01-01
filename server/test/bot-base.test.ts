import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyCmd, takeCard, WEATHERS, CONTAMINATION_DOSE, insideBox, BARRIER_HEALTH_SECONDS, BTN, becomeZombie, CollisionWorld, createPlayerState, getMaps, liftCab, mulberry32, NO_JAMS, roomsOf, spawnState, SURVIVOR_TEAM, TICK_MS, TICK_RATE, WEAPON,
  ZOMBIE_ESCAPE_REACH_UNITS, ZOMBIE_TEAM,
  type BarrierDef, type BaseEvent, type CardId, type Cmd, type MapDef, type PlayerState, type Vec3,
} from '@calindra-strike/shared';
import { BotBrain, type BotAgent, type BotEnv, doorToll, pickProcessGoal } from '../src/bot.ts';
import { BaseDirector, type BasePlayer } from '../src/base-director.ts';
import { EscapeDirector } from '../src/escape-director.ts';
import { HazardDirector } from '../src/hazard-director.ts';
import { NavGrid, type NavNode } from '../src/nav.ts';

const map = getMaps().find((m) => m.id === 'base') as MapDef;
const barriers = map.barriers ?? [];
const world = new CollisionWorld(map);
const nav = new NavGrid(world, map);

const indexOf = (kind: BarrierDef['kind'], name: string, x: number): number => {
  const i = barriers.findIndex((b) => b.kind === kind && b.name === name && Math.abs(b.x - x) < 1);
  assert.ok(i >= 0, `${kind} ${name} at ${x}`);
  return i;
};
const near = (a: Vec3, b: Vec3, units: number): boolean => Math.hypot(a.x - b.x, a.z - b.z) < units && Math.abs(a.y - b.y) < 40;

/**
 * One bot on the base, stepped the way `Game` steps it: the systems first, then the bot thinks, its cab order goes to the
 * director, and its command is applied to the world. A press of USE counts once per press, as the server counts it.
 */
class Rig {
  readonly director = new BaseDirector({ map, free: () => true });
  readonly brain = new BotBrain(0.5);
  readonly bot: BotAgent;
  readonly events: BaseEvent[] = [];
  readonly cmds: Cmd[] = [];
  tick = 0;
  presses = 0;
  escape: Vec3 | undefined;
  overrides: Partial<BotEnv> = {};
  private held = false;
  private claws: Vec3[] = [];

  /** The dealt round puts every card on its first spot (the random source returns 0). */
  constructor(team: number, at: Vec3) {
    const state: PlayerState = createPlayerState();
    spawnState(state, at.x, at.y, at.z, 0, WEAPON.RIFLE);
    if (team === ZOMBIE_TEAM) becomeZombie(state);
    state.onGround = true;
    state.dropping = false;
    this.bot = { id: 1, team, alive: true, state };
    this.director.reset(() => 0);
  }

  get state(): PlayerState {
    return this.bot.state;
  }

  get player(): BasePlayer {
    const s = this.bot.state;
    return { id: this.bot.id, x: s.x, y: s.y, z: s.z, zombie: this.bot.team === ZOMBIE_TEAM };
  }

  /** One tick: the systems, the bot's thought, its cab order, its command. */
  step(): Cmd {
    this.tick++;
    const s = this.state;
    this.events.push(...this.director.step({ tick: this.tick, bodies: [s], people: this.bot.team === ZOMBIE_TEAM ? [] : [s], clawing: this.claws }));
    this.claws = [];
    this.sync();
    const env: BotEnv = {
      world, nav, tick: this.tick, now: this.tick * TICK_MS, mode: 'zumbi', random: mulberry32(this.tick), players: [this.bot], airdrops: [], base: this.director,
      process: { terminal: map.terminal ?? { x: 0, y: 0, z: 0 }, operator: null, doses: [], infected: new Map(), escape: this.escape },
      ...this.overrides,
    };
    const cmd = this.brain.think(this.bot, env);
    this.cmds.push(cmd);
    const order = this.brain.takeLiftOrder();
    if (order) this.events.push(...this.director.order(this.player, order));
    applyCmd(world, s, cmd, this.bot.id, NO_JAMS);
    const press = (cmd.buttons & BTN.USE) !== 0;
    if (press && !this.held) {
      this.presses++;
      this.events.push(...this.director.use(this.player));
    }
    this.held = press;
    if (this.bot.team === ZOMBIE_TEAM && (cmd.buttons & BTN.ATTACK) !== 0) this.claws.push({ x: s.x, y: s.y, z: s.z });
    this.sync();
    return cmd;
  }

  /** Steps until the predicate holds, at most `ticks` ticks. Returns whether it held. */
  until(predicate: () => boolean, ticks: number): boolean {
    for (let i = 0; i < ticks; i++) {
      if (predicate()) return true;
      this.step();
    }
    return predicate();
  }

  /** The world reads doors and cabs on the tick clock, so it is set to the rig's tick before the states go in. */
  private sync(): void {
    world.liftTick = this.tick;
    world.barriers = this.director.barrierStates;
    world.liftTrips = this.director.liftTrips;
  }
}

const seconds = (s: number): number => Math.round(s * TICK_RATE);

describe('the door toll a route pays', () => {
  const panel = barriers[indexOf('panel', 'do bunker', -168)];
  const card = barriers[indexOf('card', 'da enfermaria', 408.8)];
  const grille = barriers[indexOf('grille', 'do Ring 2', 121)];
  const auto = barriers[indexOf('auto', 'do alojamento', -1153.6)];
  const closed = { open: false, since: 0, from: 0, health: BARRIER_HEALTH_SECONDS, sealed: false, sensed: 0 };
  const person = { zombie: false, held: [] as readonly CardId[], powered: true };
  const zombie = { ...person, zombie: true };

  it('is free through an open door', () => {
    assert.equal(doorToll(panel, { ...closed, open: true, from: 1 }, person), 0);
  });

  it('prices a door a person opens, and a door with no power or sealed shut as impassable', () => {
    const opens = doorToll(panel, closed, person);
    assert.ok(opens > 0 && Number.isFinite(opens), 'a panel a person can open costs a toll');
    const gate = barriers.find((def) => def.kind === 'gate')!;
    assert.equal(doorToll(gate, { ...closed, open: true, from: 1 }, { ...person, indoors: true }), Infinity, 'a survivor bot stays out of the minefield');
    assert.ok(Number.isFinite(doorToll(gate, closed, person)), 'one caught outside can come back in');
    assert.ok(Number.isFinite(doorToll(gate, closed, { ...person, zombie: true })), 'a zombie follows its prey out');
    assert.equal(doorToll(panel, closed, { ...person, powered: false }), Infinity, 'a panel has no power to open it');
    assert.equal(doorToll(panel, { ...closed, sealed: true }, person), Infinity, 'a sealed door stays shut for everyone');
    assert.equal(doorToll(grille, closed, person), opens, 'a grille a person opens by USE costs the same toll');
  });

  it('charges a card door without its card a detour, and the card in hand the toll of an opening', () => {
    const fetch = doorToll(card, closed, person);
    assert.equal(doorToll(card, closed, { ...person, held: ['red'] }), doorToll(panel, closed, person), 'the red card opens it');
    assert.equal(doorToll(card, closed, { ...person, held: ['master'] }), doorToll(panel, closed, person), 'the master card opens every door');
    assert.ok(fetch > doorToll(panel, closed, person) && Number.isFinite(fetch), 'with no card it is a detour, not a wall');
    assert.equal(doorToll(card, closed, { ...person, held: ['blue'] }), fetch, 'a blue card does not open a red door');
  });

  it('lets an automatic door cost nothing, since it opens for any body near it', () => {
    assert.equal(doorToll(auto, closed, person), 0);
    assert.equal(doorToll(auto, closed, zombie), 0);
  });

  it('makes a zombie claw a breakable door for its health, never a panel it cannot break', () => {
    const claw = doorToll(panel, closed, zombie);
    assert.ok(Number.isFinite(claw) && claw > doorToll(panel, closed, person), 'clawing costs more than opening');
    assert.equal(doorToll(card, closed, zombie), claw, 'a card door is clawed like a panel');
    assert.equal(doorToll(grille, closed, zombie), claw, 'a grille is clawed like a panel');
    assert.equal(doorToll(panel, { ...closed, sealed: true }, zombie), Infinity);
  });
});

describe('a survivor at a shut panel door', () => {
  it('presses USE once, goes through, and leaves the door open behind it', () => {
    const door = indexOf('panel', 'do bunker', -168);
    const def = barriers[door];
    const rig = new Rig(SURVIVOR_TEAM, { x: def.x, y: 0, z: def.z + 90 });
    rig.brain.setDirective({ kind: 'goto', x: def.x, y: 0, z: def.z - 120 });
    assert.ok(rig.until(() => rig.brain.arrived, seconds(30)), 'it reaches the goal behind the door');
    assert.equal(rig.presses, 1, 'one press opens it; the bot never presses again');
    assert.ok(rig.state.z < def.z, 'it is on the far side');
    assert.equal(rig.director.barrierStates[door].open, true, 'the door stays open behind the bot');
    assert.ok(rig.events.every((e) => e.k !== 'refused' && e.k !== 'denied'), 'no refusal on the way');
  });
});

describe('the Sandbox door', () => {
  const door = barriers.findIndex((def) => def.card === 'sandbox');
  const def = barriers[door];
  const hall = { x: def.x + 90, y: def.y, z: 0 };
  const inRoom = { x: def.x - 200, y: def.y, z: 0 };

  it('stays shut to a survivor bot holding the card: bots leave the room alone', () => {
    const rig = new Rig(SURVIVOR_TEAM, hall);
    rig.director['cards'] = takeCard(rig.director['cards'], 'sandbox', rig.bot.id);
    rig.brain.setDirective({ kind: 'goto', ...inRoom });
    for (let i = 0; i < seconds(3); i++) rig.step();
    assert.equal(rig.presses, 0);
    assert.ok(rig.state.x > def.x, 'it is still in the hall');
  });

  it('lets a survivor bot out of the room, as leaving never asks for a card', () => {
    const rig = new Rig(SURVIVOR_TEAM, inRoom);
    rig.brain.setDirective({ kind: 'goto', x: hall.x + 100, y: hall.y, z: hall.z });
    assert.ok(rig.until(() => rig.state.x > def.x + 40, seconds(20)), `it is at ${rig.state.x}`);
  });
});

describe('a survivor without the card for a card door', () => {
  it('fetches the card from the floor, goes through the door with it, and never stands at the shut door without it', () => {
    // The arsenal's blue card door: its room has no other way in that is shorter than the fetch, so the errand is the way.
    const door = indexOf('card', 'do arsenal', -2004.8);
    const def = barriers[door];
    const side = across(def);
    const rig = new Rig(SURVIVOR_TEAM, { x: def.x + side.x * 70, y: 0, z: def.z + side.z * 70 });
    rig.brain.setDirective({ kind: 'goto', x: def.x - side.x * 150, y: 0, z: def.z - side.z * 150 });
    let longestWait = 0;
    let wait = 0;
    let gotCard = false;
    let pressedWithoutCard = 0;
    for (let i = 0; i < seconds(150) && !rig.brain.arrived; i++) {
      const presses = rig.presses;
      const wasOpen = rig.director.barrierStates[door].open;
      const holdingBefore = rig.director.held(rig.bot.id).includes('blue');
      rig.step();
      const holding = rig.director.held(rig.bot.id).includes('blue');
      gotCard ||= holding;
      const atDoor = near(rig.state, def, 112);
      if (rig.presses > presses && atDoor && !holdingBefore && !wasOpen) pressedWithoutCard++;
      const shutAndEmpty = !rig.director.barrierStates[door].open && !holding && atDoor;
      wait = shutAndEmpty ? wait + 1 : 0;
      longestWait = Math.max(longestWait, wait);
    }
    assert.ok(gotCard, 'the bot fetched the blue card');
    assert.ok(rig.brain.arrived, 'the bot got through to its goal');
    assert.ok(longestWait <= seconds(4), `${longestWait} ticks at the shut door without a card`);
    assert.equal(pressedWithoutCard, 0, 'it never pressed at the shut door without a card');
  });
});

/** The unit step across a door's plane: the way a person walks through it. */
function across(def: BarrierDef): Vec3 {
  return def.along === 'x' ? { x: 0, y: 0, z: 1 } : { x: 1, y: 0, z: 0 };
}

describe('a zombie at a shut card door', () => {
  it('claws it on the way and passes once it gives way, without pressing USE', () => {
    // The armoury card door: the room behind it has no other way in short of a long detour, so the claw is the way.
    const door = indexOf('card', 'do armazém', 2004.8);
    const def = barriers[door];
    const rig = new Rig(ZOMBIE_TEAM, { x: def.x - 90, y: 0, z: def.z });
    rig.brain.setDirective({ kind: 'goto', x: def.x + 120, y: 0, z: def.z });
    const started = rig.tick;
    assert.ok(rig.until(() => rig.brain.arrived, seconds(60)), 'it gets through');
    assert.ok(rig.events.some((e) => e.k === 'door' && e.index === door), 'the door gave way to its claws');
    assert.equal(rig.presses, 0, 'a zombie never presses USE at a door');
    const clawing = rig.cmds.filter((c) => (c.buttons & BTN.ATTACK) !== 0).length;
    assert.ok(clawing >= seconds(BARRIER_HEALTH_SECONDS) * 0.8, `${clawing} ticks of clawing`);
    assert.ok(rig.tick - started < seconds(BARRIER_HEALTH_SECONDS + 15), 'it does not wait longer than the door takes');
  });
});

describe('a zombie at the shut east gate', () => {
  it('claws it down and walks out to somebody on the sand', () => {
    const gate = barriers.findIndex((def) => def.kind === 'gate' && def.x > 0);
    const def = barriers[gate];
    const rig = new Rig(ZOMBIE_TEAM, { x: def.x - 120, y: 0, z: def.z });
    rig.brain.setDirective({ kind: 'goto', x: def.x + 200, y: 0, z: def.z });
    assert.ok(rig.until(() => rig.brain.arrived, seconds(60)), 'it gets out');
    assert.ok(rig.state.x > def.x + 100, `it stands at x ${rig.state.x}`);
    assert.ok(rig.events.some((e) => e.k === 'door' && e.index === gate), 'the gate gave way to its claws');
  });
});

describe('zombies do not ride lifts', () => {
  it('walks no lift edge on a route planned with the lifts closed', () => {
    let crossFloor = 0;
    for (let i = 0; i < 400; i++) {
      const from = nav.nodes[(i * 97) % nav.nodes.length];
      const to = nav.nodes[(i * 131 + 41) % nav.nodes.length];
      if (Math.abs(from.y - to.y) < 100) continue;
      const path = nav.findPath(from, to, undefined, 1, { lifts: false });
      if (path === null) continue;
      crossFloor++;
      assert.ok(path.every((n, k) => !nav.edgeBetween(k === 0 ? from : path[k - 1], n)?.lift), 'no lift edge on a zombie route');
    }
    assert.ok(crossFloor >= 10, `${crossFloor} routes across floors`);
  });
});

describe('a survivor and a called cab', () => {
  const lift = map.lifts[0];
  const cx = (lift.minX + lift.maxX) / 2;
  const cz = (lift.minZ + lift.maxZ) / 2;
  /** A stop on S3 near the shaft: the down-stop that asks for the yellow card. */
  const s3Stop = () => {
    const stop = nav.nodes.find((n) => n.y === -640 && Math.hypot(n.x - cx, n.z - cz) > 120 && Math.hypot(n.x - cx, n.z - cz) < 260);
    assert.ok(stop, 'a stop on S3 near the shaft');
    return stop;
  };

  it('does not plan a ride down into a stop that asks for a card it does not hold', () => {
    const target = s3Stop();
    const rig = new Rig(SURVIVOR_TEAM, { x: lift.minX - 60, y: 0, z: cz });
    rig.brain.setDirective({ kind: 'goto', x: target.x, y: target.y, z: target.z });
    let lowest = 0;
    for (let i = 0; i < seconds(40); i++) {
      rig.step();
      lowest = Math.min(lowest, rig.state.y);
    }
    assert.equal(rig.events.filter((e) => e.k === 'denied' || e.k === 'refused').length, 0, 'no cab order was asked and refused');
    assert.ok(lowest > -640 + 40, `it went down to ${lowest}, past the stop that asks for the yellow card`);
  });

  it('rides down to S3 once it holds the yellow card, boards, and gets off there', () => {
    const target = s3Stop();
    const rig = new Rig(SURVIVOR_TEAM, { x: lift.minX - 60, y: 0, z: cz });
    // The card lies on its floor: the bot stands on the spot and takes it, as a press does.
    const card = rig.director.cardsOnFloor().find((c) => c.card === 'yellow');
    assert.ok(card, 'the yellow card lies on the floor');
    spawnState(rig.state, card.at.x, card.at.y, card.at.z, 0, WEAPON.RIFLE);
    rig.director.use(rig.player);
    assert.ok(rig.director.held(rig.bot.id).includes('yellow'), 'the bot holds the yellow card');
    spawnState(rig.state, lift.minX - 60, 0, cz, 0, WEAPON.RIFLE);
    rig.brain.setDirective({ kind: 'goto', x: target.x, y: target.y, z: target.z });
    const onS3 = () => rig.state.y === -640 && Math.hypot(rig.state.x - target.x, rig.state.z - target.z) < ZOMBIE_ESCAPE_REACH_UNITS;
    assert.ok(rig.until(onS3, seconds(150)), `the bot reaches the stop on S3, at ${rig.state.y} ${rig.state.x.toFixed(0)},${rig.state.z.toFixed(0)}`);
    assert.equal(rig.events.filter((e) => e.k === 'denied' || e.k === 'refused').length, 0, 'no cab order of its was refused');
  });
});

describe('a route past a stop that asks for a card', () => {
  it('plans no ride down into the locked floor, and plans the ride when that floor is not locked', () => {
    const lift = map.lifts[0];
    const cx = (lift.minX + lift.maxX) / 2;
    const cz = (lift.minZ + lift.maxZ) / 2;
    const stop = nav.nodes.find((n) => n.y === -640 && Math.hypot(n.x - cx, n.z - cz) > 120 && Math.hypot(n.x - cx, n.z - cz) < 260);
    assert.ok(stop, 'a stop on S3 near the shaft');
    const from = nav.nearestOnFloor(lift.minX - 60, 0, cz);
    assert.ok(from);
    /** A lift edge that carries the walker down into the stop's floor. */
    const rideDownInto = (path: readonly NavNode[]) => path.some((n, k) => {
      const prev = k === 0 ? from : path[k - 1];
      return nav.edgeBetween(prev, n)?.lift === true && n.y < prev.y && n.y === stop.y;
    });
    const open = nav.findPath(from, stop);
    assert.ok(open && rideDownInto(open), 'without a lock, the ride down is the way');
    const locked = nav.findPath(from, stop, undefined, 1, { lockedFloors: [-640] });
    assert.ok(locked === null || !rideDownInto(locked), 'with S3 locked, no walk rides down into it');
  });
});

describe('the escape point in the escape phase', () => {
  it('is what a survivor goes to, and where it stays', () => {
    const survivor: BotAgent = { id: 4, team: SURVIVOR_TEAM, alive: true, state: createPlayerState() };
    spawnState(survivor.state, -1200, 0, -800, 0, WEAPON.RIFLE);
    survivor.state.dropping = false;
    const env: BotEnv = {
      world, nav, tick: 1, now: 0, mode: 'zumbi', random: () => 0.5, players: [survivor], airdrops: [],
      process: { terminal: { x: 0, y: 0, z: 0 }, operator: null, doses: [], infected: new Map(), escape: map.escape },
    };
    assert.deepEqual(pickProcessGoal(survivor, env), { ...map.escape, holdRadiusUnits: null }, 'the escape point, not the guard ring');
    const zombie: BotAgent = { id: 5, team: ZOMBIE_TEAM, alive: true, state: createPlayerState() };
    assert.notDeepEqual(pickProcessGoal(zombie, env), { ...map.escape, holdRadiusUnits: null }, 'zombies keep hunting');

    const rig = new Rig(SURVIVOR_TEAM, { x: -1200, y: 0, z: -800 });
    rig.escape = map.escape;
    const escape = map.escape ?? { x: 0, y: 0, z: 0 };
    const reached = rig.until(() => near(rig.state, escape, ZOMBIE_ESCAPE_REACH_UNITS), seconds(120));
    assert.ok(reached, `it reaches the escape point, ${Math.hypot(rig.state.x - escape.x, rig.state.z - escape.z)} units away`);
    for (let i = 0; i < seconds(10); i++) rig.step();
    assert.ok(near(rig.state, escape, ZOMBIE_ESCAPE_REACH_UNITS), 'it stays inside the reach');
    const moving = rig.cmds.slice(-seconds(5)).filter((c) => (c.buttons & (BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT)) !== 0).length;
    assert.equal(moving, 0, 'it does not walk off again');
  });
});

describe('a survivor that finds a door it cannot pass', () => {
  it('stops waiting at it after a few seconds and takes another way, rather than standing there', () => {
    const door = indexOf('panel', 'do bunker', -168);
    const def = barriers[door];
    const rig = new Rig(SURVIVOR_TEAM, { x: def.x, y: 0, z: def.z + 90 });
    rig.brain.setDirective({ kind: 'goto', x: def.x, y: 0, z: def.z - 120 });
    assert.ok(rig.until(() => near(rig.state, def, 70), seconds(20)), 'it walks up to the door');
    rig.director.startBlackout();
    let wait = 0;
    let longest = 0;
    for (let i = 0; i < seconds(12); i++) {
      const cmd = rig.step();
      const held = (cmd.buttons & (BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT)) === 0;
      wait = near(rig.state, def, 112) && held ? wait + 1 : 0;
      longest = Math.max(longest, wait);
    }
    assert.ok(longest <= seconds(6), `stood ${longest} ticks at the door`);
    assert.equal(rig.director.barrierStates[door].open, false, 'it did not break anything');
  });
});


describe('survivors on helicopter jobs', () => {
  const pad = map.escape!;
  const escape = new EscapeDirector(map.rescue!);
  const guard = { kind: 'guard' as const, pad };
  const jobs = (panel: Vec3): BotEnv['escapeJobs'] => new Map([[1, { kind: 'power', panel }]]);
  const enemy = (at: Vec3): BotAgent => ({
    id: 2, team: ZOMBIE_TEAM, alive: true, state: { ...createPlayerState(), ...at, dropping: false, protect: 0 },
  });

  it('clears the landing zone and waits outside it even as the patrol target changes', () => {
    const rig = new Rig(SURVIVOR_TEAM, pad);
    rig.escape = pad;
    rig.overrides = { escape: { state: { ...escape.state, rebooted: true, helicopter: { phase: 'landing', sinceTick: 0 } },
      interactionFor: () => null }, escapeJobs: new Map([[1, guard]]) };
    assert.ok(rig.until(() => !near(rig.state, pad, 110), seconds(3)));
    for (let i = 0; i < seconds(12); i++) {
      rig.step();
      assert.ok(Math.hypot(rig.state.x, rig.state.z) > 95);
    }
  });

  it('stays aboard during last call even with a nearby zombie and a curable cough', () => {
    const rig = new Rig(SURVIVOR_TEAM, { ...pad, x: 120 });
    rig.state.coughing = true;
    rig.overrides = { escape, escapeJobs: new Map([[1, { kind: 'stand', pad }]]),
      process: { terminal: pad, operator: null, escape: pad, infected: new Map([[1, 100]]), doses: [map.terminal!], radiationCough: () => true },
      players: [rig.bot, enemy({ ...pad, x: 220 })] };
    for (let i = 0; i < seconds(2); i++) rig.step();
    assert.ok(rig.brain.takeSpotted());
    assert.ok(near(rig.state, pad, 150));
  });

  it('works the bunker door while aiming at a zombie', () => {
    const def = barriers[indexOf('panel', 'do bunker', -168)];
    const rig = new Rig(SURVIVOR_TEAM, { ...def, z: def.z + 90 });
    rig.overrides = { escape, escapeJobs: jobs({ ...def, z: def.z - 120 }), players: [rig.bot, enemy({ ...def, z: def.z + 310 })] };
    assert.ok(rig.until(() => rig.presses > 0, seconds(2)));
    assert.ok(rig.brain.takeSpotted());
    assert.ok(rig.until(() => rig.state.z < def.z - 40, seconds(4)));
  });

  it('orders the cab while aiming out of the shaft', () => {
    const rig = new Rig(SURVIVOR_TEAM, { x: 980, y: 0, z: 406 });
    rig.overrides = { escape, escapeJobs: jobs({ x: 800, y: -200, z: 406 }), players: [rig.bot, enemy({ x: 760, y: 0, z: 406 })] };
    assert.ok(rig.until(() => rig.director.liftTrips[0].to === -200, seconds(2)));
    assert.ok(rig.brain.takeSpotted());
  });

  it('drops a card errand when a new job sends it away from the door', () => {
    const def = barriers[indexOf('card', 'do arsenal', -2004.8)];
    const rig = new Rig(SURVIVOR_TEAM, { ...def, x: def.x + 70 });
    rig.overrides = { escape, escapeJobs: jobs({ ...def, x: def.x - 150 }) };
    assert.ok(rig.until(() => rig.brain['errand'] !== null, seconds(2)));
    rig.overrides.escapeJobs = jobs({ ...def, x: def.x + 350 });
    rig.step();
    assert.equal(rig.brain['errand'], null);
    assert.ok(rig.until(() => rig.state.x > def.x + 160, seconds(3)));
  });

  it('opens the armoury from inside without fetching a card', () => {
    const def = barriers[indexOf('card', 'do arsenal', -2004.8)];
    const rig = new Rig(SURVIVOR_TEAM, { ...def, x: def.x - 130 });
    // A nearer interaction masks the latch until the bot walks closer to the exit.
    const choice = rig.director.interactionFor.bind(rig.director);
    rig.director.interactionFor = player => player.x < def.x - 45 ? null : choice(player);
    rig.overrides = { escape, escapeJobs: jobs({ ...def, x: def.x + 150 }) };
    assert.ok(rig.until(() => rig.state.x > def.x + 40, seconds(5)));
    assert.deepEqual(rig.director.held(1), []);
    assert.equal(rig.brain['errand'], null);
  });

  it('calls a cab down to its floor with a zombie in sight', () => {
    const rig = new Rig(SURVIVOR_TEAM, { x: 860, y: -200, z: 406 });
    rig.overrides = { escape, escapeJobs: jobs({ x: 800, y: 0, z: 406 }), players: [rig.bot, enemy({ x: 660, y: -200, z: 406 })] };
    assert.ok(rig.until(() => rig.director.liftTrips[0].to === -200, seconds(3)));
    assert.ok(rig.brain.takeSpotted());
  });

  it('seeks and uses a cabinet for a radiation cough only', () => {
    const rig = new Rig(SURVIVOR_TEAM, pad);
    rig.state.coughing = true;
    const cabinet = { ...pad, x: 160 };
    const process = { terminal: pad, operator: null, infected: new Map([[1, 100]]), doses: [cabinet], escape: pad };
    rig.overrides = { escape, escapeJobs: new Map([[1, guard]]), process };
    rig.step();
    assert.notEqual(rig.brain['goal']?.x, cabinet.x);
    rig.overrides.process = { ...process, radiationCough: () => true };
    assert.ok(rig.until(() => rig.presses > 0, seconds(3)));
    assert.ok(near(rig.state, cabinet, 100));
  });

  it('clears the last path and landing height at respawn', () => {
    const brain = new BotBrain(0.5);
    brain['ducks'] = [true];
    brain['pathIdx'] = 1;
    brain['landedY'] = -860;
    brain.reset();
    assert.deepEqual(brain['ducks'], []);
    assert.equal(brain['pathIdx'], 0);
    assert.equal(brain['landedY'], Infinity);
  });

  const NO_WALL = (): boolean => true;
  const air = { active: true, powered: true, storm: false, bodies: [], solidAbove: () => false, roofed: (at: Vec3) => at.x < -100, clear: NO_WALL };
  for (const weather of [{ weatherRadiation: WEATHERS.radioactiveRain.radiation }, { weatherHail: WEATHERS.hail.hail }]) {
    it(`shelters a free guard from ${Object.keys(weather)[0]} and keeps it there`, () => {
      const hazards = new HazardDirector({ places: map.hazards! });
      hazards.reset(() => 0.5);
      hazards.step({ ...air, ...weather });
      const rig = new Rig(SURVIVOR_TEAM, pad);
      rig.overrides = { escape, escapeJobs: new Map([[1, guard]]), hazards: hazards.botHazards };
      assert.ok(rig.until(() => air.roofed(rig.state), seconds(3)));
      for (let i = 0; i < seconds(3); i++) rig.step();
      assert.ok(air.roofed(rig.state));
    });
  }

  it('steps out of a hotspot at once when free', () => {
    const rig = new Rig(SURVIVOR_TEAM, pad);
    const unsafe = (at: Vec3) => near(at, pad, 100);
    rig.overrides = { escape, hazards: { unsafe, dose: () => 0 }, escapeJobs: new Map([[1, guard]]) };
    assert.ok(rig.until(() => !unsafe(rig.state), seconds(2)));
    assert.ok(rig.brain['refuge']);
  });

  it('interrupts work before contamination and resumes only after cooling off', () => {
    const rig = new Rig(SURVIVOR_TEAM, pad);
    const panel = { ...pad, x: 180 };
    let dose = 1;
    const unsafe = (at: Vec3) => at.x > -100;
    rig.overrides = { escape, escapeJobs: jobs(panel), hazards: { unsafe, dose: () => dose } };
    rig.step();
    assert.equal(rig.brain['goal']?.x, panel.x);
    dose = CONTAMINATION_DOSE - 10;
    assert.ok(rig.until(() => !unsafe(rig.state), seconds(3)));
    dose = 15;
    for (let i = 0; i < seconds(1); i++) rig.step();
    assert.ok(!unsafe(rig.state));
    dose = 0;
    assert.ok(rig.until(() => rig.state.x > 80, seconds(4)));
  });

  it('evacuates a room during its warning even at low dose', () => {
    const hazards = new HazardDirector({ places: map.hazards! });
    hazards.reset(() => 0.5);
    hazards.leakRoom(1);
    hazards.step(air);
    const room = hazards.botHazards?.warning;
    assert.ok(room);
    const door = barriers[indexOf('card', 'da enfermaria', 408.8)];
    const rig = new Rig(SURVIVOR_TEAM, { ...door, x: door.x - 90 });
    assert.ok(insideBox(room, rig.state));
    rig.overrides = { escape, escapeJobs: jobs({ ...door, x: 0 }), hazards: hazards.botHazards };
    assert.ok(rig.until(() => !insideBox(room, rig.state), seconds(5)));
  });
});

it('keeps the Sala de Servidores operator at the terminal under attack', () => {
  const room = getMaps().find(m => m.id === 'servidores')!;
  const terminal = room.terminal!;
  const world = new CollisionWorld(room);
  const nav = new NavGrid(world, room);
  const brain = new BotBrain(0.5);
  const player = (id: number, team: number, z: number): BotAgent => ({
    id, team, alive: true, state: { ...createPlayerState(), ...terminal, z, onGround: true, dropping: false, protect: 0 },
  });
  const operator = player(1, SURVIVOR_TEAM, 64);
  const zombie = player(2, ZOMBIE_TEAM, 144);
  const env: BotEnv = {
    world, nav, tick: 1, now: 0, mode: 'zumbi', random: mulberry32(1), players: [operator, zombie], airdrops: [],
    process: { terminal, operator: operator.id, doses: [], infected: new Map() },
  };
  for (; env.tick <= TICK_RATE; env.tick++) {
    const cmd = brain.think(operator, env);
    assert.ok(cmd.buttons & BTN.USE);
    assert.equal(cmd.buttons & (BTN.FWD | BTN.BACK | BTN.LEFT | BTN.RIGHT), 0);
    applyCmd(world, operator.state, cmd, operator.id, NO_JAMS);
  }
  assert.ok(brain.takeSpotted());
});
