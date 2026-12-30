import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE, getMaps, mulberry32, type EscapeEvent, type EscapeHarm, type EscapeStep, type Vec3 } from '@calindra-strike/shared';
import { EscapeDirector, type EscapeInput, type EscapePlayer } from '../src/escape-director.ts';
import type { BaseEscape } from '@calindra-strike/shared';

function baseEscape(): BaseEscape {
  const escape = getMaps().find((m) => m.id === 'base')?.rescue;
  if (!escape) throw new Error('the base map has its escape places');
  return escape;
}
const escape = baseEscape();

/** A zombie in the east turret's firing arc, and a survivor a little nearer to it, also inside the arc. */
const SHOT_ZOMBIE_AT: Vec3 = { x: 1255.6, y: 0, z: -1064.4 };
const SHOT_SURVIVOR_AT: Vec3 = { x: 1205.6, y: 0, z: -1050 };

const person = (id: number, at: Vec3, over: Partial<EscapePlayer> = {}): EscapePlayer => ({
  id, x: at.x, y: at.y, z: at.z, zombie: false, alive: true, able: true, ...over,
});

interface Frames {
  readonly events: EscapeEvent[];
  readonly harm: EscapeHarm[];
}

function harness(seed = 11) {
  const director = new EscapeDirector(escape);
  director.reset(mulberry32(seed));
  let tick = 0;
  const frame = (people: readonly EscapePlayer[], over: Partial<EscapeInput> = {}): EscapeStep => {
    tick++;
    return director.step({
      tick, active: true, powered: true, rebooted: true, storm: false, people, hasLineOfSight: () => true, ...over,
    });
  };
  /** Runs `ticks` frames and collects what they answered. */
  const run = (ticks: number, people: readonly EscapePlayer[], over: Partial<EscapeInput> = {}): Frames => {
    const out: Frames = { events: [], harm: [] };
    for (let i = 0; i < ticks; i++) {
      const step = frame(people, over);
      out.events.push(...step.events);
      out.harm.push(...step.harm);
    }
    return out;
  };
  /** Runs frames until `done` holds, at most `limit` of them. */
  const until = (limit: number, people: readonly EscapePlayer[], done: () => boolean, over: Partial<EscapeInput> = {}): Frames => {
    const out: Frames = { events: [], harm: [] };
    for (let i = 0; i < limit && !done(); i++) {
      const step = frame(people, over);
      out.events.push(...step.events);
      out.harm.push(...step.harm);
    }
    return out;
  };
  return { director, frame, run, until };
}

test('nothing breaks, falls or fails before the first zombie rises', () => {
  const { director } = harness();
  const survivor = person(1, escape.civilians[0]);
  for (let tick = 1; tick <= TICK_RATE * 300; tick++) {
    const step = director.step({ tick, active: false, powered: true, rebooted: false, storm: true, people: [survivor], hasLineOfSight: () => true });
    assert.deepEqual(step.events, []);
    assert.deepEqual(step.harm, []);
  }
  assert.equal(director.state.helicopter.phase, 'gone');
  assert.equal(director.state.satellite.status, 'ok');
});

test('Code Red calls the helicopter, which lands on a clear pad and is ready', () => {
  const { director, frame, until } = harness();
  const guard = person(1, escape.codeRedPosts[1]);
  frame([guard]);
  const raised = director.use(guard);
  assert.deepEqual(raised.events.map((e) => e.k), ['code-red', 'turrets-armed']);
  assert.deepEqual(raised.orders.map((o) => o.kind), ['shut-grilles']);

  const people = [person(1, escape.civilians[0])];
  const called = until(2, people, () => director.state.helicopter.phase !== 'gone');
  assert.ok(called.events.some((e) => e.k === 'heli-called'), 'the call goes out on the next tick');

  const landed = until(TICK_RATE * 120, people, () => director.state.helicopter.phase === 'ok');
  assert.ok(landed.events.some((e) => e.k === 'heli-landing'));
  assert.ok(landed.events.some((e) => e.k === 'heli-landed'), 'the helicopter lands with the pad clear');
  assert.equal(director.state.helicopter.phase, 'ok');
});

test('an armed turret shoots an awake zombie and never a survivor', () => {
  const { director, run } = harness();
  const guard = person(1, escape.codeRedPosts[1]);
  const zombie = person(2, SHOT_ZOMBIE_AT, { zombie: true });
  const survivor = person(3, SHOT_SURVIVOR_AT);
  const people = [guard, zombie, survivor];
  director.step({ tick: 1, active: true, powered: true, rebooted: true, storm: false, people, hasLineOfSight: () => true });
  director.use(guard);
  const { events, harm } = run(TICK_RATE * 4, people);
  const fired = events.filter((e) => e.k === 'turret-fired');
  assert.ok(fired.length > 0, 'the armed turret fires');
  assert.ok(fired.every((e) => e.k === 'turret-fired' && e.target === 2), 'every shot is at the zombie');
  assert.ok(harm.length > 0 && harm.every((h) => h.target === 2 && h.cause === 'turret' && h.damage > 0));
});

test('one person aligns the satellite at a time', () => {
  const { director, run } = harness();
  const first = person(1, escape.satellite);
  const second = person(2, escape.satellite);
  const { events } = run(TICK_RATE * 12100, [first, second], { storm: true });
  assert.ok(events.some((e) => e.k === 'satellite-down'), 'a storm takes the satellite down');
  const started = director.use(first);
  assert.ok(started.events.some((e) => e.k === 'satellite-align' && e.by === 1));
  assert.equal(director.interactionFor(second), null, 'the second one finds nothing at the dish');
});

test('a part is taken, and falls where its carrier leaves', () => {
  const { director, frame } = harness();
  const spot = director.places().find((p) => p.ref.kind === 'part' && p.ref.part === 'pa');
  assert.ok(spot, 'a part lies on the floor');
  const carrier = person(1, spot.at);
  frame([carrier]);
  assert.deepEqual(director.use(carrier).events, [{ k: 'part-taken', part: 'pa', by: 1 }]);

  const where = { x: 2000, y: 0, z: -40 };
  director.leave(1, where);
  const left = frame([]);
  assert.ok(left.events.some((e) => e.k === 'part-dropped' && e.part === 'pa' && e.by === 1));
  assert.deepEqual(director.state.supplies.parts.pa, { kind: 'floor', at: where });
});

test('a civilian follows the survivor who called, and waits when that survivor leaves', () => {
  const { director, frame, run } = harness();
  const caller = person(1, { x: escape.civilians[0].x + 20, y: 0, z: escape.civilians[0].z });
  frame([caller]);
  assert.deepEqual(director.use(caller).events, [{ k: 'civilian-called', id: 0, by: 1 }]);
  run(TICK_RATE * 2, [caller]);
  assert.equal(director.state.civilians.civilians[0].status, 'follow');

  director.leave(1, caller);
  const after = frame([]);
  assert.ok(after.events.some((e) => e.k === 'civilian-waiting' && e.id === 0 && e.why === 'guide-gone'));
  assert.equal(director.state.civilians.civilians[0].status, 'wait');
});

test('a filled can is carried by the one who filled it', () => {
  const { director, frame, run } = harness();
  const filler = person(1, escape.fuelTanks[0]);
  frame([filler]);
  assert.deepEqual(director.use(filler).events, []);
  const { events } = run(TICK_RATE * 5, [filler]);
  assert.ok(events.some((e) => e.k === 'fuel-filled' && e.by === 1));
  assert.deepEqual(director.state.supplies.cans.map((c) => c.holder), [{ kind: 'carried', by: '1' }]);
});

test('a part swap drops the old part at the survivor’s feet', () => {
  const { director, frame } = harness();
  const old = director.state.supplies.parts.pa;
  const next = director.state.supplies.parts.vela;
  assert.ok(old.kind === 'floor' && next.kind === 'floor');
  const survivor = person(1, old.at);
  frame([survivor]);
  director.use(survivor);
  const at = { ...next.at, x: next.at.x + 2 };
  assert.deepEqual(director.use(person(1, at)).events, [
    { k: 'part-dropped', part: 'pa', by: 1 },
    { k: 'part-taken', part: 'vela', by: 1 },
  ]);
  assert.deepEqual(director.state.supplies.parts.pa, { kind: 'floor', at });
  assert.deepEqual(director.state.supplies.parts.vela, { kind: 'carried', by: '1' });
});

test('departures queue only once the escape is running', () => {
  const { director, frame } = harness();
  const spot = director.state.supplies.parts.pa;
  assert.equal(spot.kind, 'floor');
  const survivor = person(1, spot.at);
  frame([survivor], { active: false });
  director.use(survivor);
  const at = { x: 2000, y: 0, z: -40 };
  director.leave(1, at);
  assert.deepEqual(director['departures'], []);
  assert.deepEqual(director.state.supplies.parts.pa, { kind: 'floor', at });
  frame([], { active: true });
  director.leave(2, at);
  assert.equal(director['departures'].length, 1);
  frame([]);
  assert.deepEqual(director['departures'], []);
});
