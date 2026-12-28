import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { getMaps, lavaDrains } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { buildLavaDrains } from '../src/game/render/lava-drains-view.ts';
import {
  DRAIN_COOL_MS,
  DRAIN_FALL_MS,
  DRAIN_HOLD_MS,
  DRAIN_QUIET_GLOW,
  DRAIN_WISP_MS,
  DRAIN_WISP_PEAK,
  drainLookInto,
  type DrainClock,
  type DrainLook,
} from '../src/game/render/lava-drain-look.ts';
import { DRAIN_BAR_UNITS, DRAIN_COLLAR_UNITS, DRAIN_RIM_UNITS, drainLayout } from '../src/game/render/lava-drain-layout.ts';
import { DRAIN_PULL_SHARE } from '../src/game/render/lava-drain-look.ts';
import { DRAIN_OPENING_UNITS, DRAIN_SHEET_REACH_UNITS, DRAIN_STREAM_TOP_UNITS, drainStreams, sheetReachUnits, streamShape } from '../src/game/render/lava-drain-streams.ts';

const fresh = (): DrainLook => ({ heat: 0, falling: 0, sink: 0, smoke: 0, glow: 0, front: 0 });
const at = (clock: Partial<DrainClock>): DrainLook => drainLookInto(fresh(), { phase: 'quiet', sinceFloodMs: Infinity, nowMs: 0, ...clock });

test('the flood keeps the bars red hot and the lava off the grate', () => {
  assert.deepEqual(at({ phase: 'flood', sinceFloodMs: 0 }), { heat: 1, falling: 0, sink: 0, smoke: 0, glow: 1, front: 0 });
});

test('the bars stay red hot through the hold, and the lava falls only after it', () => {
  const held = at({ sinceFloodMs: DRAIN_HOLD_MS - 1 });
  assert.equal(held.heat, 1);
  assert.equal(held.falling, 0);
  assert.equal(at({ sinceFloodMs: DRAIN_HOLD_MS }).falling, 1);
});

test('while the lava falls the glow sinks from the bars to the depth', () => {
  const start = at({ sinceFloodMs: DRAIN_HOLD_MS });
  const middle = at({ sinceFloodMs: DRAIN_HOLD_MS + DRAIN_FALL_MS / 2 });
  const end = at({ sinceFloodMs: DRAIN_HOLD_MS + DRAIN_FALL_MS - 1 });
  assert.equal(start.sink, 0);
  assert.ok(Math.abs(middle.sink - 0.5) < 1e-9);
  assert.ok(end.sink > 0.99);
  assert.ok(end.glow < start.glow);
});

test('once the lava has drained the iron cools from red hot to black, with a little soot', () => {
  const cooling = DRAIN_HOLD_MS + DRAIN_FALL_MS;
  const first = at({ sinceFloodMs: cooling });
  const half = at({ sinceFloodMs: cooling + DRAIN_COOL_MS / 2 });
  const last = at({ sinceFloodMs: cooling + DRAIN_COOL_MS - 1 });
  assert.equal(first.falling, 0);
  assert.equal(first.heat, 1);
  assert.ok(Math.abs(half.heat - 0.5) < 1e-9);
  assert.ok(last.heat < 0.01);
  assert.ok(half.smoke > first.smoke && half.smoke > last.smoke);
  assert.ok(half.smoke <= 0.35 + 1e-9);
});

test('the heat only falls while the iron cools', () => {
  const cooling = DRAIN_HOLD_MS + DRAIN_FALL_MS;
  let previous = 1;
  for (let t = cooling; t < cooling + DRAIN_COOL_MS; t += 250) {
    const heat = at({ sinceFloodMs: t }).heat;
    assert.ok(heat <= previous);
    previous = heat;
  }
});

test('quiet, the shaft keeps a faint glow deep down, and wisps of heat come now and then', () => {
  const rest = at({ sinceFloodMs: Infinity, nowMs: 0 });
  assert.deepEqual(rest, { heat: 0, falling: 0, sink: 1, smoke: 0, glow: DRAIN_QUIET_GLOW, front: 0 });
  const inWisp = at({ nowMs: DRAIN_WISP_MS / 2 });
  assert.ok(Math.abs(inWisp.smoke - DRAIN_WISP_PEAK) < 1e-9);
  assert.equal(at({ nowMs: DRAIN_WISP_MS + 1 }).smoke, 0);
});

test('the lava sheet is pulled in from the ground to the frame early in the fall, and the streams fall as it thins', () => {
  const start = at({ sinceFloodMs: DRAIN_HOLD_MS });
  assert.equal(start.front, 1);
  assert.equal(start.falling, 1);
  assert.ok(at({ sinceFloodMs: DRAIN_HOLD_MS + (DRAIN_FALL_MS * DRAIN_PULL_SHARE) / 2 }).front > 0);
  assert.equal(at({ sinceFloodMs: DRAIN_HOLD_MS + DRAIN_FALL_MS * DRAIN_PULL_SHARE }).front, 0);
  assert.ok(Math.abs(at({ sinceFloodMs: DRAIN_HOLD_MS + DRAIN_FALL_MS / 2 }).falling - 0.5) < 1e-9);
});

test('the streams are placed in the gaps, one row across each, and each breaks at its own share of the fall', () => {
  const map = getMaps().find((m) => m.id === 'forja-vulcao');
  assert.ok(map);
  for (const drain of lavaDrains(map)) {
    const layout = drainLayout(drain);
    const streams = drainStreams(layout);
    assert.equal(streams.length, layout.gaps.length * Math.max(2, Math.round((Math.min(layout.floor.sx, layout.floor.sz)) / 2.6)));
    for (const s of streams) {
      assert.ok(Math.abs(s.x - layout.floor.x) <= layout.floor.sx / 2 + 1 && Math.abs(s.z - layout.floor.z) <= layout.floor.sz / 2 + 1, 'a stream falls inside the grate');
      assert.ok(s.breakAt > 0 && s.breakAt <= 1);
    }
    assert.equal(streamShape(streams[0], 0)?.bottom, DRAIN_OPENING_UNITS + 0, 'a fresh stream reaches the opening');
    const alive = (sink: number) => streams.filter((s) => streamShape(s, sink) !== null).length;
    assert.equal(alive(0), streams.length);
    assert.equal(alive(1), 0, 'every stream has ended by the bottom of the fall');
    assert.ok(alive(0.5) < alive(0.2) && alive(0.5) > 0, 'the streams end one by one, not all at once');
    const shape = streamShape(streams[0], streams[0].breakAt / 2);
    assert.ok(shape && shape.bottom > DRAIN_OPENING_UNITS && shape.bottom < DRAIN_STREAM_TOP_UNITS && shape.scale < 1, 'a breaking stream rises and thins');
  }
});

test('the lava sheet reaches 60 units out at most, and at least over the collar', () => {
  assert.equal(sheetReachUnits(1), DRAIN_SHEET_REACH_UNITS);
  assert.equal(sheetReachUnits(0), DRAIN_COLLAR_UNITS);
});

test('the warning changes nothing: it reads as quiet', () => {
  const quiet = at({ phase: 'quiet', sinceFloodMs: 1000, nowMs: 400 });
  assert.deepEqual(at({ phase: 'warning', sinceFloodMs: 1000, nowMs: 400 }), quiet);
});

test('the grates keep one look object: writing it again overwrites every field', () => {
  const out = fresh();
  assert.equal(drainLookInto(out, { phase: 'flood', sinceFloodMs: 0, nowMs: 0 }), out);
  drainLookInto(out, { phase: 'quiet', sinceFloodMs: Infinity, nowMs: 0 });
  assert.equal(out.heat, 0);
  assert.equal(out.glow, DRAIN_QUIET_GLOW);
});

test('a grate has a frame of bars across its short side, spaced along the long one, with gaps between them', () => {
  const wide = drainLayout({ x: 0, z: -620, width: 160, depth: 56 });
  assert.equal(wide.bars.length, 12);
  assert.equal(wide.gaps.length, 13);
  assert.equal(wide.rim.length, 4);
  for (const bar of wide.bars) assert.deepEqual([bar.sx, bar.sz], [DRAIN_BAR_UNITS, 56 - DRAIN_RIM_UNITS]);
  for (const gap of wide.gaps) {
    for (const bar of wide.bars) assert.ok(Math.abs(gap.x - bar.x) > DRAIN_BAR_UNITS, 'a gap sits on a bar');
  }
  const long = drainLayout({ x: 700, z: -1490, width: 200, depth: 40 });
  for (const bar of long.bars) assert.deepEqual([bar.sx, bar.sz], [DRAIN_BAR_UNITS, 40 - DRAIN_RIM_UNITS]);
  assert.equal(long.bars.length, 16);
});

test('the falling lava is built on high and low, the soot on high only, and performance keeps the grate still', () => {
  assert.deepEqual([QUALITY.high.lavaDrainFlow, QUALITY.high.lavaDrainSmoke], [true, true]);
  assert.deepEqual([QUALITY.low.lavaDrainFlow, QUALITY.low.lavaDrainSmoke], [true, false]);
  assert.deepEqual([QUALITY.performance.lavaDrainFlow, QUALITY.performance.lavaDrainSmoke], [false, false]);
});

test('the built grates draw the falling lava and the soot only on the tiers that have them', () => {
  const map = getMaps().find((m) => m.id === 'forja-vulcao');
  assert.ok(map);
  const drains = lavaDrains(map);
  assert.equal(drains.length, 8);
  const names = (profile: keyof typeof QUALITY) => {
    const view = buildLavaDrains(drains, QUALITY[profile], undefined);
    assert.ok(view);
    const found: string[] = [];
    view.object.traverse((child) => {
      if (child instanceof THREE.Mesh) found.push(child.name);
    });
    return found.sort();
  };
  assert.ok(names('high').includes('lavaDrainStream') && names('high').includes('lavaDrainSheet') && names('high').includes('lavaDrainSmoke'));
  assert.ok(names('low').includes('lavaDrainStream') && names('low').includes('lavaDrainSheet') && !names('low').includes('lavaDrainSmoke'));
  assert.ok(!names('performance').includes('lavaDrainStream') && !names('performance').includes('lavaDrainSheet') && !names('performance').includes('lavaDrainSmoke'));
  assert.equal(buildLavaDrains([], QUALITY.high, undefined), null);
});
