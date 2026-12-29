import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import type { Vec3 } from '../src/math.ts';
import type { BarrierBox } from '../src/base/barriers.ts';
import {
  QUAKE_FIRST_TICKS, QUAKE_SHAKE_TICKS, RESTING_QUAKE, RUBBLE_DIGS, RUBBLE_FALL_TICKS, RUBBLE_SOLID_TICKS, blockedSite,
  digRubble, startQuake, stepQuake, type QuakeEvent, type QuakeInput, type QuakeState,
} from '../src/base/hazards/quake.ts';

/** Two sites, mirrored through the middle of the map, as the base has them. */
const SITE_A: BarrierBox = { minX: 100, maxX: 200, minY: -200, maxY: -58, minZ: 100, maxZ: 200 };
const SITE_B: BarrierBox = { minX: -200, maxX: -100, minY: -200, maxY: -58, minZ: -200, maxZ: -100 };
const SITES = [SITE_A, SITE_B];
const UNDER_A: Vec3 = { x: 120, y: -150, z: 150 };
const ABOVE_A: Vec3 = { x: 120, y: -20, z: 150 };

const input = (bodies: readonly Vec3[] = [], active = false): QuakeInput => ({ active, sites: SITES, bodies, random: () => 0 });

/** Runs one quake to its end, and returns each event with the shaking age it came at. */
function shakeOut(start: QuakeState, bodies: readonly Vec3[]): { state: QuakeState; seen: Array<[number, QuakeEvent]> } {
  let state = start;
  const seen: Array<[number, QuakeEvent]> = [];
  while (state.shake !== null) {
    const step = stepQuake(state, input(bodies));
    state = step.state;
    for (const event of step.events) seen.push([state.shake ?? QUAKE_SHAKE_TICKS, event]);
  }
  return { state, seen };
}

test('an automatic quake comes after 140 s of activity and shakes for 4.5 s', () => {
  let state = RESTING_QUAKE;
  let startedAt = -1;
  for (let tick = 1; startedAt < 0; tick++) {
    const step = stepQuake(state, input([], true));
    state = step.state;
    if (step.events.some((event) => event.kind === 'started')) startedAt = tick;
  }
  assert.equal(startedAt, QUAKE_FIRST_TICKS);
  assert.equal(QUAKE_SHAKE_TICKS, 4.5 * TICK_RATE);
});

test('rubble falls 1.2 s into the quake, turns solid 0.7 s later and crushes whoever is under it', () => {
  const started = startQuake(RESTING_QUAKE, input());
  const { state, seen } = shakeOut(started.state, [UNDER_A, ABOVE_A]);
  const fell = seen.find(([, event]) => event.kind === 'fell');
  assert.deepEqual(fell, [RUBBLE_FALL_TICKS, { kind: 'fell', site: 0 }]);
  const crushed = seen.filter(([, event]) => event.kind === 'crushed');
  assert.deepEqual(crushed, [[RUBBLE_FALL_TICKS + RUBBLE_SOLID_TICKS, { kind: 'crushed', body: 0, x: 54 }]],
    'thrown 96 out to the west of the site middle at x 150');
  assert.ok(seen.some(([, event]) => event.kind === 'ended'));
  assert.equal(state.shake, null);
  assert.equal(blockedSite(state), 0, 'solid rubble blocks its site');
});

test('five presses clear the rubble, and nothing blocks before it is solid', () => {
  const falling = { ...RESTING_QUAKE, shake: RUBBLE_FALL_TICKS, rubble: { site: 1, fallAge: 3, solid: false, digs: 0 } };
  assert.equal(blockedSite(falling), null);
  let state: QuakeState = falling;
  const events: QuakeEvent[] = [];
  for (let press = 0; press < RUBBLE_DIGS; press++) {
    const step = digRubble(state);
    state = step.state;
    events.push(...step.events);
  }
  assert.deepEqual(events, [
    { kind: 'dug', left: 4 }, { kind: 'dug', left: 3 }, { kind: 'dug', left: 2 }, { kind: 'dug', left: 1 }, { kind: 'cleared' },
  ]);
  assert.equal(state.rubble, null);
});

test('a quake cannot start while one shakes, and one that starts while rubble lies on a site drops none', () => {
  const shaking = startQuake(RESTING_QUAKE, input()).state;
  assert.deepEqual(startQuake(shaking, input()).events, [{ kind: 'refused' }]);

  const withRubble: QuakeState = { ...RESTING_QUAKE, rubble: { site: 0, fallAge: 500, solid: true, digs: 2 } };
  const { seen } = shakeOut(startQuake(withRubble, input()).state, []);
  assert.equal(seen.some(([, event]) => event.kind === 'fell'), false, 'the other site is free, but the rule is one heap');
});

test('a quake does not hurt anybody: only solid rubble blocks, and only where it lies', () => {
  const solid: QuakeState = { ...RESTING_QUAKE, rubble: { site: 1, fallAge: 999, solid: true, digs: 0 } };
  assert.equal(blockedSite(solid), 1);
  assert.equal(blockedSite({ ...solid, rubble: null }), null);
});
