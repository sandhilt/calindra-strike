import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DISASTER_PACE_AT_LIMIT, QUAKE_SHAKE_TICKS, TICK_RATE, mulberry32, type HazardEvent } from '@calindra-strike/shared';
import { BASE_HAZARDS } from '../../shared/src/maps/base/hazards.ts';
import { HazardDirector, type HazardBody, type HazardHarm, type HazardInput, type HazardOrder } from '../src/hazard-director.ts';

const NO_ROOF = (): boolean => false;
const NO_WALL = (): boolean => true;
const NO_SOLID = (): boolean => false;
/** Out in the open of the Base Militar, far from its rooms, so nothing but the timers decides what happens. */
const bodies: readonly HazardBody[] = [{
  id: 1, x: -1900, y: 0, z: 1500, zombie: false, awake: true, onFoot: true, crouched: false, sheltered: false, healthy: true,
}];
const TWENTY_MINUTES = 20 * 60 * TICK_RATE;

const roundInput = (pace: number | undefined): HazardInput => ({
  active: true, powered: true, storm: false, bodies, roofed: NO_ROOF, solidAbove: NO_SOLID, clear: NO_WALL, pace,
});

interface Run {
  readonly events: HazardEvent[];
  readonly harm: HazardHarm[];
  readonly orders: HazardOrder[];
}

/** Plays a round of `ticks` ticks with the same seed and pace, and gathers what came out. */
function play(pace: number | undefined, seed: number, ticks: number): Run {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(mulberry32(seed));
  const run: Run = { events: [], harm: [], orders: [] };
  for (let tick = 0; tick < ticks; tick++) {
    const step = director.step(roundInput(pace));
    run.events.push(...step.events);
    run.harm.push(...step.harm);
    run.orders.push(...step.orders);
  }
  return run;
}

/** The disasters that start: accidents, quakes, lava, cables, leaks, room seals and blackouts. */
function disasterStarts(run: Run): number {
  const starts = run.events.filter((e) => (e.kind === 'accident' && e.phase === 'started')
    || (e.kind === 'quake' && e.phase === 'started')
    || (e.kind === 'lava' && e.phase === 'erupted')
    || (e.kind === 'shock' && e.phase === 'loose')
    || (e.kind === 'nitrogen' && e.phase === 'leaked')
    || (e.kind === 'seal' && e.phase === 'warned'));
  return starts.length + run.orders.filter((o) => o.kind === 'blackout').length;
}

/** Ticks from the first quake's start to its end, in a round of the same seed. */
function firstQuakeTicks(pace: number): number {
  const director = new HazardDirector({ places: BASE_HAZARDS });
  director.reset(mulberry32(1));
  let started = -1;
  for (let tick = 0; tick < TWENTY_MINUTES; tick++) {
    for (const e of director.step(roundInput(pace)).events) {
      if (e.kind !== 'quake') continue;
      if (e.phase === 'started' && started < 0) started = tick;
      if (e.phase === 'ended' && started >= 0) return tick - started;
    }
  }
  assert.fail('no quake started and ended in twenty minutes');
}

test('a calm round is tick for tick what it was: pace 1 changes nothing', () => {
  assert.deepStrictEqual(play(1, 7, TWENTY_MINUTES), play(undefined, 7, TWENTY_MINUTES));
});

test('with the same seed, the being agitated at its limit brings clearly more disasters than calm', () => {
  for (const seed of [1, 2, 3]) {
    const calm = disasterStarts(play(1, seed, TWENTY_MINUTES));
    const agitated = disasterStarts(play(DISASTER_PACE_AT_LIMIT, seed, TWENTY_MINUTES));
    assert.ok(agitated >= 2 * calm, `seed ${seed}: ${agitated} agitated against ${calm} calm`);
  }
});

test('a running quake keeps its length while the countdown to the next one runs fast', () => {
  assert.equal(firstQuakeTicks(DISASTER_PACE_AT_LIMIT), firstQuakeTicks(1));
  assert.equal(firstQuakeTicks(1), QUAKE_SHAKE_TICKS);
});
