import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import { closeTo } from './helpers.ts';
import {
  TURRET_ARM_TICKS,
  TURRET_DAMAGE,
  TURRET_FIRE_COOLDOWN_TICKS,
  TURRET_FOG_RANGE_MULT,
  TURRET_FROZEN_DAMAGE_MULT,
  TURRET_HEAT_MAX,
  TURRET_JAM_TICKS,
  TURRET_SAND_RANGE_MULT,
  armAllTurrets,
  initialTurretsState,
  radarZombies,
  recordTurretKill,
  restartTurret,
  stepTurrets,
  toggleTurretConsole,
  turretOverheatedCount,
  type TurretActor,
  type TurretConsoleDef,
  type TurretDef,
  type TurretEvent,
  type TurretTarget,
  type TurretsState,
} from '../src/base/turrets.ts';

const EAST_TURRET: TurretDef = { id: 'A', side: 'east', x: 0, y: 138, z: 0, homeYaw: 0, range: 896, halfArc: 0.56 };
const ROOF_TURRET: TurretDef = { id: 'B', side: 'east', x: 200, y: 138, z: 0, homeYaw: 0, range: 700, halfArc: 0.72, underRoof: true };
const WEST_TURRET: TurretDef = { id: 'C', side: 'west', x: -1000, y: 138, z: 0, homeYaw: Math.PI, range: 896, halfArc: 0.56 };
const DEFS: readonly TurretDef[] = [EAST_TURRET, ROOF_TURRET, WEST_TURRET];
const EAST_CONSOLE: TurretConsoleDef = { side: 'east', x: 500, y: 0, z: 0 };

const survivor = (x = 500, y = 0, z = 0): TurretActor => ({ id: 's1', x, y, z, isZombie: false, alive: true });
const zombie = (id: string, x: number, z: number, extra: Partial<TurretTarget> = {}): TurretTarget => ({
  id, x, y: 0, z, isZombie: true, alive: true, active: true, ...extra,
});
const clearSight = () => true;

function armEast(defs: readonly TurretDef[], state: TurretsState): TurretsState {
  const toggled = toggleTurretConsole(defs, EAST_CONSOLE, state, survivor(), true);
  assert.equal(toggled.kind, 'ok');
  if (toggled.kind !== 'ok') return state;
  let next = toggled.state;
  for (let tick = 0; tick < TURRET_ARM_TICKS; tick++) {
    next = stepTurrets(defs, next, { tick, powered: true, targets: [], hasLineOfSight: clearSight }).state;
  }
  return next;
}

function runTurrets(
  defs: readonly TurretDef[],
  initial: TurretsState,
  from: number,
  ticks: number,
  options: {
    powered?: boolean;
    noOverheat?: boolean;
    rangeMult?: number;
    targets?: readonly TurretTarget[];
    hasLineOfSight?: (from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => boolean;
  } = {},
): { state: TurretsState; events: TurretEvent[] } {
  let state = initial;
  const events: TurretEvent[] = [];
  for (let tick = from; tick < from + ticks; tick++) {
    const step = stepTurrets(defs, state, {
      tick,
      powered: options.powered ?? true,
      noOverheat: options.noOverheat,
      rangeMult: options.rangeMult,
      targets: options.targets ?? [],
      hasLineOfSight: options.hasLineOfSight ?? clearSight,
    });
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

test('console arming takes 1.8 s and pauses without power', () => {
  const toggled = toggleTurretConsole(DEFS, EAST_CONSOLE, initialTurretsState(DEFS), survivor(), true);
  assert.equal(toggled.kind, 'ok');
  if (toggled.kind !== 'ok') return;

  const half = Math.floor(TURRET_ARM_TICKS / 2);
  const mid = runTurrets(DEFS, toggled.state, 0, half);
  assert.equal(mid.state.consoles.east.armed, false);
  assert.equal(mid.state.consoles.east.armTicks, TURRET_ARM_TICKS - half);

  const paused = runTurrets(DEFS, mid.state, half, 60, { powered: false });
  assert.equal(paused.state.consoles.east.armTicks, mid.state.consoles.east.armTicks);

  const finished = runTurrets(DEFS, paused.state, half + 60, TURRET_ARM_TICKS - half);
  assert.equal(finished.state.consoles.east.armed, true);
  assert.ok(finished.events.some((e) => e.type === 'sideArmed' && e.side === 'east'));
});

test('console refuses zombies, dead players, out-of-range players and blackouts', () => {
  const state = initialTurretsState(DEFS);
  assert.deepEqual(toggleTurretConsole(DEFS, EAST_CONSOLE, state, { ...survivor(), alive: false }, true), { kind: 'refused', why: 'dead' });
  assert.deepEqual(toggleTurretConsole(DEFS, EAST_CONSOLE, state, { ...survivor(), isZombie: true }, true), { kind: 'refused', why: 'zombie' });
  assert.deepEqual(toggleTurretConsole(DEFS, EAST_CONSOLE, state, survivor(900, 0, 0), true), { kind: 'refused', why: 'range' });
  assert.deepEqual(toggleTurretConsole(DEFS, EAST_CONSOLE, state, survivor(), false), { kind: 'refused', why: 'power' });
});

test('turrets fire only at active zombies with clear line of sight and never at survivors', () => {
  const armed = armEast([EAST_TURRET], initialTurretsState([EAST_TURRET]));
  const human: TurretTarget = { id: 'p1', x: 0, y: 0, z: -300, isZombie: false, alive: true, active: true };
  const sleeping = zombie('z-wait', 0, -250, { active: false });
  const dead = zombie('z-dead', 0, -250, { alive: false });
  const blocked = zombie('z-wall', 0, -200);
  const open = zombie('z-open', 0, -400);

  const res = runTurrets([EAST_TURRET], armed, TURRET_ARM_TICKS, 20, {
    targets: [human, sleeping, dead, blocked, open],
    hasLineOfSight: (_from, to) => to.z < -300,
  });
  const shots = res.events.filter((e) => e.type === 'turretFired');
  assert.ok(shots.length > 0);
  assert.ok(shots.every((s) => s.targetId === 'z-open' && s.damage === TURRET_DAMAGE));
});

test('turret range is horizontal even for a zombie below its pivot', () => {
  const defs = [EAST_TURRET];
  const armed = armEast(defs, initialTurretsState(defs));
  const inRange = zombie('below', 0, 1 - EAST_TURRET.range, { y: -420 });
  const outOfRange = zombie('farther', 0, -1 - EAST_TURRET.range, { y: EAST_TURRET.y - 42 });
  const { events } = runTurrets(defs, armed, TURRET_ARM_TICKS, 20, { targets: [outOfRange, inRange] });
  const shots = events.filter((event) => event.type === 'turretFired');
  assert.ok(shots.length > 0);
  assert.ok(shots.every((shot) => shot.targetId === inRange.id));
});

test('frozen zombies take 4x damage and kill counter increments explicitly', () => {
  const armed = armEast([EAST_TURRET], initialTurretsState([EAST_TURRET]));
  const res = runTurrets([EAST_TURRET], armed, TURRET_ARM_TICKS, TURRET_FIRE_COOLDOWN_TICKS + 1, {
    targets: [zombie('z-ice', 0, -300, { frozen: true })],
  });
  const shot = res.events.find((e) => e.type === 'turretFired');
  assert.ok(shot && shot.damage === TURRET_DAMAGE * TURRET_FROZEN_DAMAGE_MULT);
  assert.equal(recordTurretKill(res.state, 0).turrets[0].kills, 1);
});

test('weather shortens range for open-air turrets but not under-roof turrets', () => {
  const defs = [EAST_TURRET, ROOF_TURRET];
  const armed = armEast(defs, initialTurretsState(defs));
  const farEast = zombie('z-east', 0, -600);
  const farRoof = zombie('z-roof', 200, -600);

  const fog = runTurrets(defs, armed, TURRET_ARM_TICKS, 20, {
    rangeMult: TURRET_FOG_RANGE_MULT,
    targets: [farEast, farRoof],
  });
  assert.ok(!fog.events.some((e) => e.type === 'turretFired' && e.id === 'A'));
  assert.ok(fog.events.some((e) => e.type === 'turretFired' && e.id === 'B'));

  const sand = runTurrets(defs, armed, TURRET_ARM_TICKS, 20, {
    rangeMult: TURRET_SAND_RANGE_MULT,
    targets: [farEast],
  });
  assert.ok(!sand.events.some((e) => e.type === 'turretFired' && e.id === 'A'), '896 * 0.55 = 492.8 < 600');
});

test('sustained fire overheats, counts down 8 s, then allows manual restart or switch-off reset', () => {
  const defs = [EAST_TURRET];
  const armed = armEast(defs, initialTurretsState(defs));
  const target = [zombie('z1', 0, -300)];

  const hot = runTurrets(defs, armed, TURRET_ARM_TICKS, 10 * TICK_RATE, { targets: target });
  const overheatedAt = hot.events.findIndex((e) => e.type === 'turretOverheated');
  assert.ok(overheatedAt >= 0);
  assert.equal(hot.state.turrets[0].jam, 'cooling');
  assert.equal(hot.state.turrets[0].heat, TURRET_HEAT_MAX);
  assert.equal(turretOverheatedCount(hot.state), 1);

  assert.deepEqual(restartTurret(defs, hot.state, 0, survivor(0, 0, 50)), { kind: 'refused', why: 'cooling' });

  const ready = runTurrets(defs, hot.state, 2000, TURRET_JAM_TICKS, { targets: target });
  assert.equal(ready.state.turrets[0].jam, 'ready');
  assert.ok(ready.events.some((e) => e.type === 'turretJamReady'));

  assert.deepEqual(restartTurret(defs, ready.state, 0, survivor(200, 0, 0)), { kind: 'refused', why: 'range' });
  assert.deepEqual(restartTurret(defs, ready.state, 0, survivor(0, -40, 0)), { kind: 'refused', why: 'range' });
  assert.deepEqual(restartTurret(defs, ready.state, 0, { ...survivor(0, 0, 50), isZombie: true }), { kind: 'refused', why: 'zombie' });

  const restarted = restartTurret(defs, ready.state, 0, survivor(0, 0, 50));
  assert.equal(restarted.kind, 'ok');
  if (restarted.kind === 'ok') {
    assert.equal(restarted.state.turrets[0].jam, 'ok');
    assert.equal(restarted.state.turrets[0].heat, 0);
    assert.ok(restarted.events.some((e) => e.type === 'turretRestarted'));
  }

  const switchedOff = toggleTurretConsole(defs, EAST_CONSOLE, ready.state, survivor(), true);
  assert.equal(switchedOff.kind, 'ok');
  if (switchedOff.kind === 'ok') {
    assert.equal(switchedOff.state.turrets[0].jam, 'ok', 'switching a side off clears ready turrets');
    assert.equal(switchedOff.state.consoles.east.wanted, false);
  }
});

test('noOverheat prevents heat buildup and armAllTurrets clears even cooling turrets', () => {
  const defs = [EAST_TURRET, WEST_TURRET];
  const armed = armEast(defs, initialTurretsState(defs));
  const cool = runTurrets(defs, armed, TURRET_ARM_TICKS, 8 * TICK_RATE, {
    noOverheat: true,
    targets: [zombie('z1', 0, -300)],
  });
  assert.equal(cool.state.turrets[0].heat, 0);
  assert.equal(cool.state.turrets[0].jam, 'ok');

  const hot = runTurrets(defs, armed, TURRET_ARM_TICKS, 10 * TICK_RATE, {
    targets: [zombie('z1', 0, -300)],
  });
  assert.equal(hot.state.turrets[0].jam, 'cooling');

  const codeRed = armAllTurrets(hot.state);
  assert.equal(codeRed.state.turrets[0].jam, 'ok');
  assert.equal(codeRed.state.turrets[0].heat, 0);
  assert.equal(codeRed.state.consoles.east.armed, true);
  assert.equal(codeRed.state.consoles.west.wanted, true);
  assert.equal(codeRed.state.consoles.west.armTicks, TURRET_ARM_TICKS);
  assert.ok(codeRed.events.some((e) => e.type === 'turretsArmedByCodeRed'));
});

test('idle live turrets sweep smoothly within 80 percent of their half-arc', () => {
  const armed = armEast([EAST_TURRET], initialTurretsState([EAST_TURRET]));
  const res = runTurrets([EAST_TURRET], armed, TURRET_ARM_TICKS, 120);
  assert.ok(Math.abs(res.state.turrets[0].yaw) <= EAST_TURRET.halfArc * 0.8 + 0.01);
  closeTo(res.state.turrets[0].pitch, 0, 1);
});

test('the radar shows only the zombies a live turret could engage', () => {
  const defs = [EAST_TURRET];
  const off = initialTurretsState(defs);
  const armed: TurretsState = { ...off, consoles: { east: { wanted: true, armed: true, armTicks: 0 }, west: off.consoles.west } };
  const on = stepTurrets(defs, armed, { tick: 0, powered: true, targets: [], hasLineOfSight: () => true }).state;
  const zombie = (id: string, x: number, y: number, z: number, alive = true): TurretTarget => (
    { id, isZombie: true, alive, active: true, x, y, z }
  );
  const targets: TurretTarget[] = [
    zombie('near', 0, 0, -300),
    { ...zombie('human', 0, 0, -300), isZombie: false },
    zombie('underground', 0, -200, -300),
    zombie('far', 0, 0, -1200),
    zombie('behind-wall', 0, 0, -400),
    zombie('dead', 0, 0, -320, false),
  ];
  const hasLineOfSight = (_from: { x: number; y: number; z: number }, to: { z: number }) => to.z !== -400;
  assert.deepEqual(radarZombies(defs, off, { targets, hasLineOfSight }), []);
  assert.deepEqual(radarZombies(defs, on, { targets, hasLineOfSight }), [{ x: 0, y: 0, z: -300 }]);
});
