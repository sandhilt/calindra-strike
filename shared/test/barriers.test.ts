import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUTO_HOLD_TICKS, BARRIER_HEALTH_SECONDS, BTN, CARD_HOLD_TICKS, CollisionWorld, NO_JAMS, PLAYER_RADIUS, STAND_HEIGHT, TICK_RATE, WEAPON,
  applyCmd, barrierBlocks, barrierOpening, barrierRows, barriersFromRows, createPlayerState, gateLeaves, getMaps, inBarrierReach, inYard, restingBarrier,
  sealBarrier, spawnState, stepBarrier, useBarrier, type BarrierDef, type BarrierState, type BarrierUser, type CardId, type Vec3,
} from '../src/index.ts';

const BASE = getMaps().find((m) => m.id === 'base')!;
const BASE_GATES = BASE.barriers!.filter((def) => def.kind === 'gate');
const door = (kind: BarrierDef['kind'], card?: CardId): BarrierDef =>
  ({ kind, card, name: 'de teste', x: 0, y: 0, z: 0, along: 'x', width: 120, height: 112 });
const person = (z: number, cards: CardId[] = [], inside = false): BarrierUser => ({ x: 0, y: 0, z, cards: new Set(cards), inside });
const quiet = { bodies: [], people: [], clawing: [], powered: true };

/** The state after a press, which must have worked. */
function pressed(def: BarrierDef, state: BarrierState, user: BarrierUser, tick: number): BarrierState {
  const use = useBarrier(def, state, user, true, tick);
  assert.equal(use.kind, 'moved');
  return use.kind === 'moved' ? use.state : state;
}
function run(def: BarrierDef, state: BarrierState, from: number, ticks: number, input: { bodies?: Vec3[]; people?: Vec3[]; clawing?: Vec3[]; powered?: boolean }) {
  let broken = false;
  for (let tick = from; tick < from + ticks; tick++) {
    const step = stepBarrier(def, state, { ...quiet, ...input, tick });
    state = step.state;
    broken ||= step.broken;
  }
  return { state, broken };
}

test('a panel door opens on a press, blocks until it is most of the way, and shuts on the next', () => {
  const def = door('panel');
  const open = pressed(def, restingBarrier(def), person(60), 100);
  assert.ok(barrierBlocks(def, open, 100) && barrierBlocks(def, open, 120));
  assert.ok(!barrierBlocks(def, open, 130));
  assert.equal(barrierOpening(def, open, 200), 1);
  const shut = pressed(def, open, person(60), 300);
  assert.ok(!barrierBlocks(def, shut, 300) && barrierBlocks(def, shut, 330));
});

test('a press halfway turns the door back from where it is', () => {
  const def = door('panel');
  const open = pressed(def, restingBarrier(def), person(60), 0);
  const halfway = barrierOpening(def, open, 18);
  const shut = pressed(def, open, person(60), 18);
  assert.equal(barrierOpening(def, shut, 18), halfway);
});

test('nobody shuts a door from its doorway, works one without power, or moves a sealed one', () => {
  const def = door('panel');
  const open = pressed(def, restingBarrier(def), person(60), 0);
  assert.deepEqual(useBarrier(def, open, person(10), true, 100), { kind: 'refused', why: 'doorway' });
  assert.deepEqual(useBarrier(def, open, person(60), false, 100), { kind: 'refused', why: 'power' });
  assert.deepEqual(useBarrier(def, sealBarrier(def, open, true, 100), person(60), true, 110), { kind: 'refused', why: 'sealed' });
  assert.equal(useBarrier(door('grille'), restingBarrier(door('grille')), person(40), false, 0).kind, 'moved', 'a grille has a latch, not a motor');
});

test('a blackout shuts nobody in: a card door opens by hand from the inside only', () => {
  const def = door('card', 'red');
  const shut = restingBarrier(def);
  assert.equal(useBarrier(def, shut, { ...person(60), inside: true }, false, 0).kind, 'moved');
  assert.deepEqual(useBarrier(def, shut, person(60, ['red']), false, 0), { kind: 'refused', why: 'power' });
});

test('a card door takes its card or the master card, and none from inside', () => {
  const def = door('card', 'red');
  const shut = restingBarrier(def);
  assert.deepEqual(useBarrier(def, shut, person(60, ['blue']), true, 0), { kind: 'refused', why: 'card' });
  assert.partialDeepStrictEqual(useBarrier(def, shut, person(60, ['red', 'master']), true, 0), { kind: 'moved', paid: 'red' });
  assert.partialDeepStrictEqual(useBarrier(def, shut, person(60, ['master']), true, 0), { kind: 'moved', paid: 'master' });
  const left = useBarrier(def, shut, person(60, [], true), true, 0);
  assert.ok(left.kind === 'moved' && left.paid === undefined);
});

test('a card door shuts by itself once nobody is near, but not one that zombies forced', () => {
  const def = door('card', 'red');
  const open = pressed(def, restingBarrier(def), person(60, ['red']), 0);
  const held = run(def, open, 1, 1000, { bodies: [person(100)] }).state;
  assert.ok(held.open);
  assert.ok(run(def, held, 1001, CARD_HOLD_TICKS - 1, {}).state.open);
  assert.ok(!run(def, held, 1001, CARD_HOLD_TICKS + 1, {}).state.open);
  const forced = run(def, restingBarrier(def), 0, BARRIER_HEALTH_SECONDS * TICK_RATE + 1, { clawing: [person(20)] });
  assert.ok(forced.broken && run(def, forced.state, 5000, 2000, {}).state.open);
});

test('an automatic door opens for anybody near on its floor, and fails open without power', () => {
  const def = door('auto');
  const shut = restingBarrier(def);
  assert.ok(!run(def, shut, 0, 5, { bodies: [{ x: 0, y: -200, z: 0 }] }).state.open, 'a body one storey down');
  const open = run(def, shut, 0, 60, { bodies: [person(100)] }).state;
  assert.ok(!barrierBlocks(def, open, 60));
  assert.ok(!run(def, open, 60, AUTO_HOLD_TICKS + 2, {}).state.open);
  assert.ok(run(def, shut, 0, 5, { powered: false }).state.open);
});

test('one zombie claws a door open in 25 seconds, two in half of that, and never a sealed or a fire door', () => {
  const zombie = person(20);
  const def = door('panel');
  const ticks = BARRIER_HEALTH_SECONDS * TICK_RATE;
  assert.ok(!run(def, restingBarrier(def), 0, ticks - 2, { clawing: [zombie] }).broken);
  assert.ok(run(def, restingBarrier(def), 0, ticks + 1, { clawing: [zombie] }).broken);
  assert.ok(run(def, restingBarrier(def), 0, ticks / 2 + 1, { clawing: [zombie, zombie] }).broken);
  assert.ok(!run(def, restingBarrier(def), 0, ticks + 1, { clawing: [person(80)] }).broken, 'out of reach');
  assert.ok(!run(def, sealBarrier(def, restingBarrier(def), true, 0), 0, ticks + 1, { clawing: [zombie] }).broken);
  const shutter = door('fire');
  const sealed = sealBarrier(shutter, restingBarrier(shutter), true, 0);
  assert.ok(barrierBlocks(shutter, sealed, 60));
  assert.ok(!barrierBlocks(shutter, sealBarrier(shutter, sealed, false, 100), 160), 'a fire shutter goes back up');
});

const map = getMaps().find((m) => m.id === 'base')!;

test('the rows of a snapshot rebuild the same barriers, and barriers at rest cost nothing', () => {
  const defs = map.barriers!;
  const states = defs.map(restingBarrier);
  assert.deepEqual(barrierRows(defs, states, 0), []);
  states[0] = pressed(defs[0], states[0], { ...defs[0], z: defs[0].z + 60, cards: new Set(), inside: false }, 100);
  states[4] = sealBarrier(defs[4], states[4], true, 110);
  const heard = barriersFromRows(defs, JSON.parse(JSON.stringify(barrierRows(defs, states, 112))));
  for (const tick of [112, 118, 126, 140]) {
    assert.deepEqual(defs.map((def, i) => barrierBlocks(def, heard[i], tick)), defs.map((def, i) => barrierBlocks(def, states[i], tick)));
  }
});

test('a shut door stops a walker and a bullet, an open one neither, and one that shuts on a walker lets them out', () => {
  const world = new CollisionWorld(map);
  const def = map.barriers![0];
  const walk = (z: number, ticks: number, buttons: number, from = 0) => {
    const player = createPlayerState();
    spawnState(player, def.x, 0, z, 0, WEAPON.RIFLE);
    Object.assign(player, { dropping: false, onGround: true });
    for (let tick = from; tick < from + ticks; tick++) {
      world.liftTick = tick;
      applyCmd(world, player, { seq: tick, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
    }
    return player;
  };
  const shot = () => world.trace(def.x, 40, def.z + 60, 0, 0, -1, 100);
  assert.ok(walk(def.z + 60, 60, BTN.FWD).z > def.z);
  assert.equal(shot()?.mat, 'metal');

  const open = pressed(def, restingBarrier(def), { ...def, z: def.z + 60, cards: new Set(), inside: false }, 0);
  world.barriers = world.barriers.with(0, open);
  assert.ok(walk(def.z + 60, 60, BTN.FWD, 100).z < def.z - 30);
  assert.equal(shot(), null);

  world.barriers = world.barriers.with(0, sealBarrier(def, open, true, 200));
  const caught = walk(def.z + 2, 60, 0, 200);
  assert.ok(caught.z > def.z + 15, `pushed clear of the door: ${caught.z - def.z}`);
  assert.ok(world.withDoorsOpen(() => shot() === null));
});

test('a vehicle gate is worked from its keypad and never shuts on whoever stands in it', () => {
  const gate = BASE_GATES[0];
  const at = (x: number, z: number): BarrierUser => ({ x: gate.x + x, y: 0, z: gate.z + z, cards: new Set(), inside: false });
  assert.ok(inBarrierReach(gate, at(-60, 197)), 'the keypad on the pillar is in reach');
  const opened = useBarrier(gate, restingBarrier(gate), at(-60, 197), true, 0);
  assert.ok(opened.kind === 'moved');
  assert.ok(barrierBlocks(gate, opened.state, 20), 'it is heavy: nobody fits after a third of a second');
  assert.ok(!barrierBlocks(gate, opened.state, 60));
  assert.deepEqual(useBarrier(gate, opened.state, at(0, 150), true, 200), { kind: 'refused', why: 'doorway' });
  assert.equal(useBarrier(gate, opened.state, at(-60, 150), true, 200).kind, 'moved');
  assert.deepEqual(useBarrier(gate, opened.state, at(-60, 150), false, 200), { kind: 'refused', why: 'power' });
});

test('a gate blocks people and shots where its leaves stand, not across the whole opening', () => {
  const world = new CollisionWorld(BASE);
  const index = BASE.barriers!.indexOf(BASE_GATES[0]);
  const gate = BASE_GATES[0];
  const show = (state: BarrierState, tick: number) => {
    world.barriers = BASE.barriers!.map((def, i) => (i === index ? state : restingBarrier(def)));
    world.liftTick = tick;
  };
  const standsAt = (along: number) => !world.hullOverlaps(gate.x, 0.1, gate.z + along, STAND_HEIGHT);
  const shotAt = (along: number) => world.trace(gate.x - 30, 50, gate.z + along, 1, 0, 0, 60) === null;
  const opening: BarrierState = { ...restingBarrier(gate), open: true };
  show(restingBarrier(gate), 0);
  assert.ok(!standsAt(0) && !shotAt(0), 'shut, it blocks in the middle');
  show(opening, 60);
  assert.ok(standsAt(0) && shotAt(0), 'a second in, the gap in the middle is free');
  assert.ok(!standsAt(155) && !shotAt(155) && !shotAt(-155), 'and the leaves still block at the sides');
  // 72 percent open: the old rule let everything through here.
  show(opening, Math.round((0.72 / 0.45) * 60));
  assert.ok(!shotAt(155) && !shotAt(-155));
  show(opening, 200);
  assert.ok(standsAt(0) && shotAt(155) && shotAt(-155), 'open, the whole way is free');
});

test('a gate opens again instead of shutting on a person, and a zombie does not hold it', () => {
  const gate = BASE_GATES[0];
  const shutting: BarrierState = { ...restingBarrier(gate), open: false, from: 1 };
  const shutFully = 3 * 60;
  const inTheGap = { x: gate.x, y: 0, z: gate.z + 10 };
  const world = new CollisionWorld(BASE);
  let state = shutting;
  for (let tick = 0; tick < shutFully; tick++) {
    state = stepBarrier(gate, state, { ...quiet, bodies: [inTheGap], people: [inTheGap], tick }).state;
    world.barriers = BASE.barriers!.map((def) => (def === gate ? state : restingBarrier(def)));
    world.liftTick = tick;
    assert.ok(!world.hullOverlaps(inTheGap.x, 0.1, inTheGap.z, STAND_HEIGHT), `a leaf is in the person at tick ${tick}`);
  }
  assert.ok(state.open);
  assert.ok(!run(gate, shutting, 0, shutFully, { bodies: [inTheGap] }).state.open, 'a zombie in the gap');
  const outside = { x: gate.x + 21, y: 0, z: gate.z };
  assert.ok(!run(gate, shutting, 0, shutFully, { bodies: [outside], people: [outside] }).state.open, 'somebody standing against its face');
  const late = { x: gate.x, y: 0, z: gate.z };
  const halfway = run(gate, shutting, 0, 60, {}).state;
  assert.ok(run(gate, halfway, 60, shutFully, { people: [late] }).state.open, 'somebody who walks in while it shuts');
});

test('a client puts the leaves of a turned-back gate where the server has them', () => {
  const gate = BASE_GATES[0];
  const turned: BarrierState = { ...restingBarrier(gate), open: false, since: 0, from: 0.50499 };
  const [seen] = barriersFromRows([gate], JSON.parse(JSON.stringify(barrierRows([gate], [turned], 10))));
  const gap = Math.abs(gateLeaves(gate, turned, 10)[0].maxZ - gateLeaves(gate, seen, 10)[0].maxZ);
  assert.ok(gap < 0.01, `${gap} units apart`);
});

test('both gates of the base open onto the desert, and only the gates do', () => {
  assert.equal(BASE_GATES.length, 2);
  const map = BASE;
  const world = new CollisionWorld(map);
  for (const gate of BASE_GATES) {
    const side = Math.sign(gate.x);
    const free = (x: number) => !world.hullOverlaps(x, 0.1, gate.z, STAND_HEIGHT);
    assert.ok(free(gate.x - side * 60) && free(gate.x + side * 60));
    assert.ok(!free(gate.x), 'a shut gate blocks');
    world.withDoorsOpen(() => assert.ok(free(gate.x), 'an open one lets people through'));
    assert.ok(!inYard(map, { x: gate.x + side * 60, z: gate.z }));
  }
  for (const mine of map.hazards!.mines) {
    assert.ok(!inYard(map, mine));
    assert.ok(world.groundBelow(mine.x, 40, mine.z, PLAYER_RADIUS) === 0, 'every mine lies on sand people can walk on');
  }
});
