import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  escapeRows, getMaps, initialAircraftState, initialCodeRedState, initialHelicopterState, initialSatelliteState, initialTurretsState, mulberry32,
  readEscape, startCivilians, startSupplies, TICK_MS, TICK_RATE, type EscapeView, type HelicopterState,
} from '@calindra-strike/shared';
import { escapeRideCameraPose } from '../src/game/base/escape-camera.ts';
import { EscapeSync } from '../src/game/base/escape-sync.ts';
import { helicopterPoseOf } from '../src/game/render/base-escape-scene.ts';

const table = getMaps().find((m) => m.id === 'base')!.rescue!;
const pad = table.helicopterPad;

function parkedView(helicopter: HelicopterState = initialHelicopterState()): EscapeView {
  const random = mulberry32(3);
  return readEscape(escapeRows({
    tick: 0, active: true, powered: true, rebooted: true, turrets: initialTurretsState(table.turrets), codeRed: initialCodeRedState(),
    satellite: initialSatelliteState(random), supplies: startSupplies(table.partSpots, random), helicopter,
    civilians: startCivilians(table.civilians), aircraft: initialAircraftState(),
  }, table), table);
}

test('after the last snapshot of the round the helicopter still climbs, and the camera of who was aboard follows it', () => {
  const sync = new EscapeSync();
  sync.push(parkedView(), 1000);
  assert.equal(escapeRideCameraPose(sync.sample(1000)!, pad, 1000 / TICK_MS), null);
  sync.takeOff(2000, true);
  assert.equal(sync.riding, true);
  assert.equal(sync.latest, null, 'nothing answers a press in the climb');
  const at = [2000, 9000].map((now) => ({ view: sync.sample(now)!, ticks: now / TICK_MS }));
  const [low, high] = at.map(({ view, ticks }) => escapeRideCameraPose(view, pad, ticks)!);
  const [start, later] = at.map(({ view, ticks }) => helicopterPoseOf(view, pad, ticks).position!);
  assert.ok(high.y > low.y + 20);
  const climbed = later.y - start.y;
  assert.ok(Math.abs(high.y - low.y - climbed) < 1e-6, 'as much as the helicopter drawn');
});

test('the helicopter sits in the middle of the view', () => {
  const sync = new EscapeSync();
  sync.push(parkedView(), 0);
  sync.takeOff(0, true);
  const pose = escapeRideCameraPose(sync.sample(3000)!, pad, 3000 / TICK_MS)!;
  const heli = helicopterPoseOf(sync.sample(3000)!, pad, 3000 / TICK_MS).position!;
  const [dx, dy, dz] = [heli.x - pose.x, heli.y + 60 - pose.y, heli.z - pose.z];
  const forward = [-Math.sin(pose.yaw) * Math.cos(pose.pitch), Math.sin(pose.pitch), -Math.cos(pose.yaw) * Math.cos(pose.pitch)];
  const cos = (dx * forward[0] + dy * forward[1] + dz * forward[2]) / Math.hypot(dx, dy, dz);
  assert.ok(cos > 0.999, `off the centre by ${Math.acos(cos)} rad`);
});

test('who stayed behind sees it leave without riding, and a new round ends the ride', () => {
  const sync = new EscapeSync();
  sync.push(parkedView(), 0);
  sync.takeOff(0, false);
  assert.equal(sync.flying, true);
  assert.equal(sync.riding, false);
  sync.takeOff(0, true);
  sync.push(parkedView(), 9000);
  assert.equal(sync.flying, false);
  assert.equal(sync.riding, false);
  assert.notEqual(sync.sample(9000)!.helicopter.phase, 'departed');
  sync.takeOff(9000, true);
  sync.clear();
  assert.equal(sync.sample(9100), null);
});

test('late in a round the rescue still flies in from far out, and a burning helicopter burns from its first second', () => {
  const began = 11_000;
  const landing = parkedView({ phase: 'landing', sinceTick: began });
  const away = (seconds: number): number => {
    const at = helicopterPoseOf(landing, pad, began + seconds * TICK_RATE).position!;
    return Math.hypot(at.x - pad.x, at.z - pad.z);
  };
  assert.ok(away(0) > 2000, 'it starts far from the pad');
  assert.ok(away(4) < away(0) && away(4) > 200, 'half way in');
  assert.ok(away(13) < 1, 'on the pad at the end');
  const burning = helicopterPoseOf(parkedView({ phase: 'burning', sinceTick: began }), pad, began + 2 * TICK_RATE);
  assert.equal(burning.stateSeconds, 2);
});
