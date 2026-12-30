import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUTO_HOLD_TICKS, BARRIER_HEALTH_SECONDS, BTN, CARD_HOLD_TICKS, CollisionWorld, NO_JAMS, TICK_RATE, WEAPON,
  applyCmd, barrierBlocks, barrierOpening, barrierRows, barriersFromRows, createPlayerState, getMaps, restingBarrier,
  sealBarrier, spawnState, stepBarrier, useBarrier, type BarrierDef, type BarrierState, type BarrierUser, type CardId, type Vec3,
} from '../src/index.ts';

const door = (kind: BarrierDef['kind'], card?: CardId): BarrierDef =>
  ({ kind, card, name: 'de teste', x: 0, y: 0, z: 0, along: 'x', width: 120, height: 112 });
const person = (z: number, cards: CardId[] = [], inside = false): BarrierUser => ({ x: 0, y: 0, z, cards: new Set(cards), inside });
const quiet = { bodies: [], clawing: [], powered: true };

/** The state after a press, which must have worked. */
function pressed(def: BarrierDef, state: BarrierState, user: BarrierUser, tick: number): BarrierState {
  const use = useBarrier(def, state, user, true, tick);
  assert.equal(use.kind, 'moved');
  return use.kind === 'moved' ? use.state : state;
}
function run(def: BarrierDef, state: BarrierState, from: number, ticks: number, input: { bodies?: Vec3[]; clawing?: Vec3[]; powered?: boolean }) {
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
