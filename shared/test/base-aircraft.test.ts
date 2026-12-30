import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mulberry32 } from '../src/math.ts';
import {
  AIRCRAFT_DESERT_MARGIN_UNITS,
  AIRCRAFT_FIRE_DAMAGE_PER_TICK,
  AIRCRAFT_FIRE_TICKS,
  AIRCRAFT_IMPACT_PLAYER_DAMAGE,
  AIRCRAFT_IMPACT_ZOMBIE_DAMAGE,
  AIRCRAFT_MIN_ORIGIN_DIST_UNITS,
  AIRCRAFT_MIN_PLAYER_DIST_UNITS,
  AIRCRAFT_SINK_END_TICKS,
  AIRCRAFT_SMOKE_END_TICKS,
  AIRCRAFT_SPECS,
  AIRCRAFT_WARNING_TICKS,
  AIRCRAFT_WRECK_HEIGHT_UNITS,
  crashPosition,
  findCrashSite,
  initialAircraftState,
  rollRescueCrash,
  stepAircraft,
  wreckBox,
  wreckSinkProgress,
  type AircraftActor,
  type AircraftEvent,
  type AircraftState,
  type CrashBounds,
} from '../src/base/aircraft.ts';

const BOUNDS: CrashBounds = { minX: -2419.2, maxX: 2419.2, minZ: -1881.6, maxZ: 1881.6 };
const person = (id: string, x: number, z: number, extra: Partial<AircraftActor> = {}): AircraftActor => ({
  id, x, y: 0, z, isZombie: false, alive: true, ...extra,
});

function runAircraft(
  initial: AircraftState,
  ticks: number,
  random: () => number,
  options: { active?: boolean; actors?: readonly AircraftActor[]; isSpotClear?: (x: number, z: number) => boolean } = {},
): { state: AircraftState; events: AircraftEvent[] } {
  let state = initial;
  const events: AircraftEvent[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    const step = stepAircraft(state, {
      tick,
      active: options.active ?? true,
      bounds: BOUNDS,
      actors: options.actors ?? [],
      random,
      isSpotClear: options.isSpotClear,
    });
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

test('timers and fly-overs stay paused during the calm', () => {
  const state = initialAircraftState();
  const res = stepAircraft(state, { tick: 0, active: false, bounds: BOUNDS, actors: [], random: () => 0 });
  assert.equal(res.state, state);
  assert.deepEqual(res.events, []);
});

test('first rescue helicopter landing never crashes; later landings can crash in the desert', () => {
  const state = initialAircraftState();
  const first = rollRescueCrash(state, { bounds: BOUNDS, actors: [], random: () => 0 });
  assert.equal(first.crashed, false);
  assert.equal(first.state.firstRescueSafe, false);
  assert.equal(first.state.crashes.heli, null);

  const blocked = rollRescueCrash(first.state, {
    bounds: BOUNDS, actors: [], random: () => 0, isSpotClear: () => false,
  });
  assert.equal(blocked.crashed, false);

  const second = rollRescueCrash(first.state, { bounds: BOUNDS, actors: [], random: () => 0.05 });
  assert.equal(second.crashed, true);
  assert.equal(second.state.crashes.heli?.zone, 'desert');
  assert.equal(second.events[0]?.type, 'crashStarted');
});

test('findCrashSite respects base margins, player spacing, origin spacing and desert exclusion', () => {
  const p = person('p1', 1000, 500);
  const inside = findCrashSite('base', BOUNDS, [p], null, mulberry32(42));
  assert.ok(inside);
  assert.ok(inside.x > BOUNDS.minX && inside.x < BOUNDS.maxX && inside.z > BOUNDS.minZ && inside.z < BOUNDS.maxZ);
  assert.ok(Math.hypot(inside.x, inside.z) >= AIRCRAFT_MIN_ORIGIN_DIST_UNITS);
  assert.ok(Math.hypot(inside.x - p.x, inside.z - p.z) >= AIRCRAFT_MIN_PLAYER_DIST_UNITS);

  const desert = findCrashSite('desert', BOUNDS, [p], null, mulberry32(7));
  assert.ok(desert);
  const inBase = desert.x > BOUNDS.minX && desert.x < BOUNDS.maxX && desert.z > BOUNDS.minZ && desert.z < BOUNDS.maxZ;
  assert.ok(!inBase);
});

test('desert crashes stay within 900 units of the wall and 420 units away from players', () => {
  const fromCorner = findCrashSite('desert', BOUNDS, [], null, () => 0);
  assert.ok(fromCorner);
  const dx = Math.max(0, BOUNDS.minX - fromCorner.x, fromCorner.x - BOUNDS.maxX);
  const dz = Math.max(0, BOUNDS.minZ - fromCorner.z, fromCorner.z - BOUNDS.maxZ);
  assert.ok(Math.hypot(dx, dz) <= AIRCRAFT_DESERT_MARGIN_UNITS);

  const probe = () => 0.05;
  const site = findCrashSite('desert', BOUNDS, [], null, probe);
  assert.ok(site);
  const onlySite = (x: number, z: number) => x === site.x && z === site.z;
  const tooClose = person('near', site.x + AIRCRAFT_MIN_PLAYER_DIST_UNITS - 1, site.z);
  assert.equal(findCrashSite('desert', BOUNDS, [tooClose], null, probe, onlySite), null);
  const farEnough = { ...tooClose, x: tooClose.x + 1 };
  assert.deepEqual(findCrashSite('desert', BOUNDS, [farEnough], null, probe, onlySite), site);
});

test('fly-overs follow the schedule and a forced crash warns, impacts, burns, smokes, sinks and clears', () => {
  const start = initialAircraftState();
  const afterJet = runAircraft(start, AIRCRAFT_SPECS.jet.firstTicks + 1, () => 0.9);
  assert.ok(afterJet.events.some((e) => e.type === 'flyoverStarted' && e.kind === 'jet'));

  // Force a desert rescue crash with deterministic random=0.
  const firstSafe = rollRescueCrash(start, { bounds: BOUNDS, actors: [], random: () => 0 }).state;
  const crashed = rollRescueCrash(firstSafe, { bounds: BOUNDS, actors: [], random: () => 0 });
  assert.equal(crashed.crashed, true);
  const site = crashed.state.crashes.heli;
  assert.ok(site);

  const startPos = crashPosition(site);
  assert.equal(startPos.x, site.startX);
  assert.equal(startPos.y, site.startY);
  assert.equal(startPos.z, site.startZ);
  assert.equal(wreckBox(site), null, 'falling aircraft has no ground solid yet');

  const actors: AircraftActor[] = [
    person('s-near', site.x + 50, site.z),
    person('s-far', site.x + 600, site.z),
    person('z-near', site.x + 120, site.z, { isZombie: true }),
  ];

  // Pause flyover schedules by setting nextTicks far out so only the crash timeline is tested.
  const isolated: AircraftState = {
    ...crashed.state,
    flyovers: {
      jet: { ...crashed.state.flyovers.jet, nextTicks: 999_999 },
      heli: { ...crashed.state.flyovers.heli, nextTicks: 999_999 },
    },
  };

  const toImpact = runAircraft(isolated, site.fallDurationTicks, () => 0.5, { actors });
  const warn = toImpact.events.find((e) => e.type === 'crashWarning');
  assert.ok(warn && warn.remainingTicks <= AIRCRAFT_WARNING_TICKS);
  assert.ok(toImpact.events.some((e) => e.type === 'crashImpacted'));

  const playerHit = toImpact.events.find(
    (e): e is Extract<AircraftEvent, { type: 'crashImpactDamage' }> => e.type === 'crashImpactDamage' && e.actorId === 's-near',
  );
  assert.ok(playerHit && playerHit.damage > 0 && playerHit.damage < AIRCRAFT_IMPACT_PLAYER_DAMAGE);
  assert.ok(!toImpact.events.some((e) => e.type === 'crashImpactDamage' && e.actorId === 's-far'));
  const zombieHit = toImpact.events.find(
    (e): e is Extract<AircraftEvent, { type: 'crashImpactDamage' }> => e.type === 'crashImpactDamage' && e.actorId === 'z-near',
  );
  assert.ok(zombieHit && zombieHit.damage === AIRCRAFT_IMPACT_ZOMBIE_DAMAGE);

  const wreck = toImpact.state.crashes.heli;
  assert.ok(wreck && wreck.phase === 'burning' && wreck.solid);
  const box = wreckBox(wreck);
  assert.ok(box && box.maxY === AIRCRAFT_WRECK_HEIGHT_UNITS);

  const burning = runAircraft(toImpact.state, AIRCRAFT_FIRE_TICKS, () => 0.5, { actors });
  const fireHits = burning.events.filter(
    (e): e is Extract<AircraftEvent, { type: 'wreckFireDamage' }> => e.type === 'wreckFireDamage' && e.actorId === 's-near',
  );
  assert.ok(fireHits.length > 0 && fireHits[0].damage === AIRCRAFT_FIRE_DAMAGE_PER_TICK);
  assert.equal(burning.state.crashes.heli?.phase, 'smoking');

  const sinking = runAircraft(burning.state, AIRCRAFT_SMOKE_END_TICKS - AIRCRAFT_FIRE_TICKS + 30, () => 0.5);
  assert.equal(sinking.state.crashes.heli?.phase, 'sinking');
  assert.ok(sinking.state.crashes.heli && wreckSinkProgress(sinking.state.crashes.heli) > 0);

  const done = runAircraft(sinking.state, AIRCRAFT_SINK_END_TICKS - AIRCRAFT_SMOKE_END_TICKS, () => 0.5);
  assert.equal(done.state.crashes.heli, null);
  assert.ok(done.events.some((e) => e.type === 'wreckRemoved' && e.kind === 'heli'));
});

test('wreck fire burns only living survivors within the 110-unit sphere', () => {
  const state = initialAircraftState();
  const options = { bounds: BOUNDS, actors: [], random: () => 0 };
  const first = rollRescueCrash(state, options);
  const falling = rollRescueCrash(first.state, options).state;
  const site = falling.crashes.heli;
  assert.ok(site);
  const impact = runAircraft(falling, site.fallDurationTicks, () => 0.5);
  const actors = [
    person('above', site.x, site.z, { y: 100 }),
    person('below', site.x, site.z, { y: -100 }),
    person('outside-sphere', site.x + 105, site.z, { y: 50 }),
    person('zombie', site.x, site.z, { isZombie: true }),
    person('dead', site.x, site.z, { alive: false }),
  ];
  const burning = runAircraft(impact.state, 1, () => 0.5, { actors });
  assert.deepEqual(burning.events, ['above', 'below'].map((actorId) => ({
    type: 'wreckFireDamage', kind: 'heli', actorId, isZombie: false, damage: AIRCRAFT_FIRE_DAMAGE_PER_TICK,
  })));
});

test('two runs with the same seed produce the same aircraft schedule', () => {
  const a = runAircraft(initialAircraftState(), 3600, mulberry32(12345));
  const b = runAircraft(initialAircraftState(), 3600, mulberry32(12345));
  assert.deepEqual(a, b);
});
