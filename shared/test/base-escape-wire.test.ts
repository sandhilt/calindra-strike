import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMaps, mulberry32 } from '../src/index.ts';
import { startCivilians } from '../src/base/civilians.ts';
import { initialAircraftState, type AircraftState } from '../src/base/aircraft.ts';
import { initialCodeRedState } from '../src/base/code-red.ts';
import { escapeRows, readEscape, type EscapeRows } from '../src/base/escape-wire.ts';
import { type EscapeState } from '../src/base/escape-interactions.ts';
import { startSupplies } from '../src/base/helicopter-supplies.ts';
import { initialHelicopterState } from '../src/base/helicopter.ts';
import { initialSatelliteState } from '../src/base/satellite.ts';
import { initialTurretsState } from '../src/base/turrets.ts';
import type { BaseEscape } from '../src/maps/base/escape.ts';

function baseEscape(): BaseEscape {
  const escape = getMaps().find((m) => m.id === 'base')?.rescue;
  if (!escape) throw new Error('the base map has its escape places');
  return escape;
}
const escape = baseEscape();

function freshState(): EscapeState {
  const random = mulberry32(3);
  return {
    tick: 0,
    active: false,
    powered: true,
    rebooted: false,
    turrets: initialTurretsState(escape.turrets),
    codeRed: initialCodeRedState(),
    satellite: initialSatelliteState(random),
    supplies: startSupplies(escape.partSpots, random),
    helicopter: initialHelicopterState(),
    civilians: startCivilians(escape.civilians),
    aircraft: initialAircraftState(),
  };
}

test('a round at rest sends only the four parts, and reads back as the start of the round', () => {
  const state = freshState();
  const rows: EscapeRows = escapeRows(state, escape);
  assert.equal(rows.length, 4);
  assert.ok(rows.every((row) => row[0] === 'p'), 'only floor part rows');
  const view = readEscape(rows, escape);
  assert.deepEqual(view.consoles, { east: { wanted: false, armed: false }, west: { wanted: false, armed: false } });
  assert.deepEqual(view.codeRed, { cooldownTicks: 0, alarmTicks: 0 });
  assert.equal(view.satellite.down, false);
  assert.equal(view.helicopter.phase, 'gone');
  assert.equal(view.helicopter.firstCall, true);
  assert.equal(view.fuel, 70);
  assert.deepEqual(view.solids, []);
  assert.ok(view.turrets.every((t, i) => t.yaw === escape.turrets[i].homeYaw && !t.live && t.heat === 0));
});

test('a busy round comes back whole: turrets, Code Red, the satellite, parts, cans, fuel, civilians, the helicopter and the aircraft', () => {
  const base = freshState();
  const state: EscapeState = {
    ...base,
    active: true,
    turrets: {
      consoles: { ...base.turrets.consoles, east: { wanted: true, armed: false, armTicks: 50 } },
      turrets: base.turrets.turrets.with(0, { ...base.turrets.turrets[0], yaw: 1.23456, pitch: -0.2, heat: 40.4, jam: 'cooling', jamTicks: 300 }),
    },
    codeRed: { cooldownTicks: 100, alarmTicks: 50, lastPostId: 'bunker', lastActorId: '2', lastTick: 1 },
    satellite: { ...base.satellite, status: 'down', reason: 'storm', aligningBy: '3', axis: 2, phaseTicks: 40 },
    supplies: {
      ...base.supplies,
      parts: { ...base.supplies.parts, bateria: { kind: 'carried', by: '2' } },
      cans: [{ id: 0, holder: { kind: 'floor', at: { x: 100.4, y: 0, z: -50.6 } } }],
      percent: 84.6,
      jobs: [{ by: '2', kind: 'fill', site: escape.fuelTanks[0], ticksLeft: 100 }],
      nextCanId: 1,
    },
    civilians: {
      ...base.civilians,
      civilians: base.civilians.civilians.map((c) => (c.id === 1 ? { ...c, status: 'follow', guide: '4', at: { x: 10.3, y: 0, z: 20.7 } } : c)),
    },
    helicopter: { phase: 'broken', sinceTick: 500, part: 'vela', repair: { actorId: '5', doneAtTick: 900 } },
    aircraft: {
      ...base.aircraft,
      crashes: {
        jet: null,
        heli: {
          kind: 'heli', zone: 'desert', phase: 'falling', x: 1200.2, z: -800.7, yaw: 0.5, startX: 1500, startY: 660, startZ: -900,
          elapsedTicks: 10, fallDurationTicks: 300, warned: false, solid: false,
        },
      },
      flyovers: {
        ...base.aircraft.flyovers,
        jet: { kind: 'jet', active: true, nextTicks: 0, u: 100.7, yaw: 0.333, height: 960, crashRolled: false },
      },
    } as AircraftState,
  };

  const view = readEscape(escapeRows(state, escape), escape);

  assert.equal(view.turrets[0].yaw, 1.23);
  assert.equal(view.turrets[0].pitch, -0.2);
  assert.equal(view.turrets[0].heat, 40);
  assert.equal(view.turrets[0].jam, 'cooling');
  assert.deepEqual(view.consoles.east, { wanted: true, armed: false });
  assert.deepEqual(view.codeRed, { cooldownTicks: 100, alarmTicks: 50 });
  assert.deepEqual(view.satellite, { down: true, reason: 'storm', aligningBy: 3, axis: 2, pendingCall: false, phaseTicks: 40 });
  assert.deepEqual(view.parts.bateria, { at: null, by: 2 });
  assert.deepEqual(view.cans, [{ id: 0, at: { x: 100, y: 0, z: -51 }, by: null }]);
  assert.equal(view.fuel, 85);
  assert.deepEqual(view.jobs, [{ by: 2, kind: 'fill', ticksLeft: 100 }]);
  assert.deepEqual(view.civilians[1], { id: 1, at: { x: 10, y: 0, z: 21 }, status: 'follow', guide: 4 });
  assert.deepEqual(view.civilians[0].at, escape.civilians[0]);
  assert.equal(view.helicopter.phase, 'broken');
  assert.equal(view.helicopter.part, 'vela');
  assert.equal(view.helicopter.actor, 5);
  assert.equal(view.helicopter.untilTick, 900);
  assert.equal(view.crashes.heli?.phase, 'falling');
  assert.deepEqual(view.crashes.heli?.site, { x: 1200, z: -801 });
  assert.deepEqual(view.flyovers.jet, { u: 101, height: 960, yaw: 0.33 });
  assert.equal(view.flyovers.heli, null);
  assert.equal(view.solids.length, 1, 'the broken helicopter is a solid; the falling wreck is not yet');
});

test('a wreck on the ground and a parked helicopter are solids, from the same boxes as the server', () => {
  const base = freshState();
  const state: EscapeState = {
    ...base,
    helicopter: { phase: 'ok', sinceTick: 0, breakAtTick: 9999, takeOffAtTick: null },
    aircraft: {
      ...base.aircraft,
      crashes: {
        jet: { kind: 'jet', zone: 'base', phase: 'burning', x: 300, z: -300, yaw: 0, startX: 300, startY: 0, startZ: -300, elapsedTicks: 5, fallDurationTicks: 240, warned: true, solid: true },
        heli: null,
      },
    },
  };
  const view = readEscape(escapeRows(state, escape), escape);
  assert.equal(view.solids.length, 2);
});
