import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  escapeRows, escapeStateOf, getMaps, initialAircraftState, initialCodeRedState, initialHelicopterState, initialSatelliteState, initialTurretsState,
  mulberry32, readEscape, startCivilians, startSupplies, type BaseEscape, type EscapeState, type EscapeView,
} from '@calindra-strike/shared';
import { blendEscape, EscapeSync, yawBetween } from '../src/game/base/escape-sync.ts';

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

const viewOf = (state: EscapeState): EscapeView => readEscape(escapeRows(state, escape), escape);

test('the rule state carries the reboot, the first zombie and the helicopter with its last call', () => {
  const base = freshState();
  const view = viewOf({
    ...base,
    rebooted: true,
    active: true,
    helicopter: { phase: 'ok', sinceTick: 30, breakAtTick: 900, takeOffAtTick: 1200 },
  });
  const state = escapeStateOf(view, escape, { powered: true, tick: 600 });
  assert.equal(state.rebooted, true);
  assert.equal(state.active, true);
  assert.equal(state.tick, 600);
  assert.deepEqual(state.helicopter, { phase: 'ok', sinceTick: 30, breakAtTick: 0, takeOffAtTick: 1200 });
});

test('a broken helicopter under repair names its repairer as a rule id', () => {
  const base = freshState();
  const view = viewOf({
    ...base,
    helicopter: { phase: 'broken', sinceTick: 5, part: 'vela', repair: { actorId: '42', doneAtTick: 300 } },
  });
  const state = escapeStateOf(view, escape, { powered: false, tick: 100 });
  assert.deepEqual(state.helicopter, { phase: 'broken', sinceTick: 5, part: 'vela', repair: { actorId: '42', doneAtTick: 300 } });
  assert.equal(state.powered, false);
});

test('a carried part and a can name their carrier, a floor one keeps its point', () => {
  const base = freshState();
  const floor = base.supplies.parts.pa;
  assert.equal(floor.kind, 'floor');
  const view = viewOf({
    ...base,
    supplies: {
      ...base.supplies,
      parts: { ...base.supplies.parts, bateria: { kind: 'carried', by: '7' } },
      cans: [{ id: 3, holder: { kind: 'carried', by: '9' } }],
    },
  });
  const state = escapeStateOf(view, escape, { powered: true, tick: 0 });
  assert.deepEqual(state.supplies.parts.bateria, { kind: 'carried', by: '7' });
  assert.deepEqual(state.supplies.parts.pa, floor);
  assert.deepEqual(state.supplies.cans, [{ id: 3, holder: { kind: 'carried', by: '9' } }]);
  assert.equal(state.supplies.nextCanId, 4);
});

test('yaw takes the shorter way round, across the seam at pi', () => {
  assert.ok(Math.abs(yawBetween(3.1, -3.1, 0.5)) > 3.1, 'the turn goes through pi, not back through zero');
  assert.ok(Math.abs(yawBetween(3.1, -3.1, 0.5) - Math.PI) < 0.01);
  assert.equal(yawBetween(0, 1, 0.25), 0.25);
});

test('two snapshots blend turret angles and walking civilians, and freeze the rest', () => {
  const base = freshState();
  const first = viewOf({ ...base, civilians: { ...base.civilians, civilians: base.civilians.civilians.map((c, i) => (i === 0 ? { ...c, status: 'follow' as const, guide: '5', at: { x: 0, y: 0, z: 0 } } : c)) } });
  const second = viewOf({ ...base, civilians: { ...base.civilians, civilians: base.civilians.civilians.map((c, i) => (i === 0 ? { ...c, status: 'follow' as const, guide: '5', at: { x: 100, y: 0, z: -50 } } : c)) } });
  const turned = { ...second, turrets: second.turrets.map((t, i) => (i === 0 ? { ...t, yaw: first.turrets[0].yaw + 1, live: true } : t)) };
  const middle = blendEscape(first, turned, 0.5);
  assert.equal(middle.civilians[0].at.x, 50);
  assert.equal(middle.civilians[0].at.z, -25);
  assert.ok(Math.abs(middle.turrets[0].yaw - (first.turrets[0].yaw + 0.5)) < 1e-9);
  assert.equal(middle.turrets[0].live, true, 'the newer snapshot decides everything that is not an angle');
});

test('the sync draws between the last two snapshots, holds the newest one, and forgets on clear', () => {
  const base = freshState();
  const first = viewOf(base);
  const later = viewOf({ ...base, active: true });
  const sync = new EscapeSync();
  assert.equal(sync.sample(0), null);
  sync.push(first, 1000);
  assert.equal(sync.sample(1000), first);
  sync.push(later, 1100);
  assert.equal(sync.latest, later);
  assert.equal(sync.sample(1050)?.active, true, 'mid-way through the newest interval the blend keeps the newer flags');
  assert.equal(sync.sample(1500), later, 'past the newest snapshot the newest one holds');
  sync.clear();
  assert.equal(sync.latest, null);
  assert.equal(sync.sample(1600), null);
});
