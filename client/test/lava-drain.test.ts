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
  DRAIN_WARM_MS,
  DRAIN_WISP_MS,
  DRAIN_WISP_PEAK,
  DrainCue,
  drainLookInto,
  type DrainClock,
  type DrainLook,
} from '../src/game/render/lava-drain-look.ts';
import { DRAIN_BAR_UNITS, DRAIN_RIM_UNITS, drainLayout } from '../src/game/render/lava-drain-layout.ts';
import { DRAIN_SHEET_MS } from '../src/game/render/lava-drain-look.ts';
import { DRAIN_OPENING_UNITS, DRAIN_STREAM_TOP_UNITS, drainStreams, streamShape } from '../src/game/render/lava-drain-streams.ts';

/** When the front reaches the grate of these tests, ms into the flood. */
const ARRIVAL_MS = 4000;
const fresh = (): DrainLook => ({ heat: 0, falling: 0, sink: 0, smoke: 0, glow: 0 });
const at = (clock: Partial<DrainClock>): DrainLook => drainLookInto(fresh(), { floodMs: null, sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0, ...clock }, ARRIVAL_MS);

test('a grate does not change until the lava reaches it, then it heats up under the lava', () => {
  assert.deepEqual(at({ floodMs: 0 }), at({}));
  assert.deepEqual(at({ floodMs: ARRIVAL_MS - 1 }), at({}));
  assert.ok(at({ floodMs: ARRIVAL_MS }).heat === 0);
  const half = at({ floodMs: ARRIVAL_MS + DRAIN_WARM_MS / 2 });
  assert.ok(half.heat > 0 && half.heat < 1 && half.glow > DRAIN_QUIET_GLOW && half.glow < 1);
});

test('the flood keeps the bars red hot and the lava off the grate', () => {
  assert.deepEqual(at({ floodMs: ARRIVAL_MS + DRAIN_WARM_MS }), { heat: 1, falling: 0, sink: 0, smoke: 0, glow: 1 });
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
  const rest = at({ sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0 });
  assert.deepEqual(rest, { heat: 0, falling: 0, sink: 1, smoke: 0, glow: DRAIN_QUIET_GLOW });
  const inWisp = at({ nowMs: DRAIN_WISP_MS / 2 });
  assert.ok(Math.abs(inWisp.smoke - DRAIN_WISP_PEAK) < 1e-9);
  assert.equal(at({ nowMs: DRAIN_WISP_MS + 1 }).smoke, 0);
});

test('the yard is empty of lava just before the last streams break off', () => {
  assert.ok(DRAIN_SHEET_MS > DRAIN_HOLD_MS && DRAIN_SHEET_MS < DRAIN_HOLD_MS + DRAIN_FALL_MS);
  assert.ok(at({ sinceFloodMs: DRAIN_SHEET_MS }).falling > 0);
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

test('the grates keep one look object: writing it again overwrites every field', () => {
  const out = fresh();
  assert.equal(drainLookInto(out, { floodMs: 9000, sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0 }, ARRIVAL_MS), out);
  drainLookInto(out, { floodMs: null, sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0 }, ARRIVAL_MS);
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
  assert.ok(names('high').includes('lavaDrainStream') && names('high').includes('lavaDrainSmoke'));
  assert.ok(names('low').includes('lavaDrainStream') && !names('low').includes('lavaDrainSmoke'));
  assert.ok(!names('performance').includes('lavaDrainStream') && !names('performance').includes('lavaDrainSmoke'));
  assert.equal(buildLavaDrains([], QUALITY.high, undefined), null);
});

test('the run-off sounds once per completed flood, inside the fall', () => {
  const cue = new DrainCue();
  assert.equal(cue.take(1_000_000), false, 'nothing before any flood has ended');
  for (const end of [20_000, 90_000]) {
    cue.arm(end);
    assert.equal(cue.take(end), false, 'the grates hold first');
    assert.equal(cue.take(end + DRAIN_HOLD_MS), true);
    assert.equal(cue.take(end + DRAIN_HOLD_MS + 16), false, 'once');
  }
  cue.arm(20_000);
  assert.equal(cue.take(20_000 + DRAIN_HOLD_MS + DRAIN_FALL_MS), false, 'too late to be heard');
  cue.arm(20_000);
  cue.clear();
  assert.equal(cue.take(20_000 + DRAIN_HOLD_MS), false, 'a map change drops it');
});

test('a tier change frees the instances and materials of the parts it drops', () => {
  const map = getMaps().find((m) => lavaDrains(m).length > 0)!;
  const view = buildLavaDrains(lavaDrains(map), QUALITY.high, undefined)!;
  const freed: string[] = [];
  for (const name of ['lavaDrainStream', 'lavaDrainSmoke']) {
    const mesh = view.object.getObjectByName(name) as THREE.InstancedMesh;
    mesh.addEventListener('dispose', () => freed.push(`${name} instances`));
    (mesh.material as THREE.Material).addEventListener('dispose', () => freed.push(`${name} material`));
  }
  view.setQuality(QUALITY.performance);
  assert.deepEqual(freed.toSorted(), ['lavaDrainSmoke instances', 'lavaDrainSmoke material', 'lavaDrainStream instances', 'lavaDrainStream material']);
});

test('the shaft glow sinks with the lava on high and low and stays deep on performance', () => {
  const map = getMaps().find((m) => lavaDrains(m).length > 0)!;
  const sink = (tier: 'high' | 'low' | 'performance') => {
    const view = buildLavaDrains(lavaDrains(map), QUALITY[tier], undefined)!;
    view.setDrains({ floodMs: 9000, sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0 }, () => 0);
    const opening = view.object.getObjectByName('lavaDrainOpening') as THREE.InstancedMesh;
    return opening.geometry.getAttribute('aLook').getY(0);
  };
  assert.deepEqual([sink('high'), sink('low'), sink('performance')], [0, 0, 1]);
});

test('the shaft shader never raises a signed distance with pow', () => {
  const map = getMaps().find((m) => lavaDrains(m).length > 0)!;
  const view = buildLavaDrains(lavaDrains(map), QUALITY.high, undefined)!;
  const opening = view.object.getObjectByName('lavaDrainOpening') as THREE.InstancedMesh;
  assert.doesNotMatch((opening.material as THREE.ShaderMaterial).fragmentShader, /pow\(\(/);
});

test('each grate reddens when the lava is on it, not all at once', () => {
  const map = getMaps().find((m) => lavaDrains(m).length > 0)!;
  const drains = lavaDrains(map);
  const view = buildLavaDrains(drains, QUALITY.performance, undefined)!;
  const iron = view.object.getObjectByName('lavaDrainIron') as THREE.InstancedMesh;
  const heat = iron.geometry.getAttribute('aHeat');
  const arrivalMsAt = (x: number, z: number) => (Math.hypot(x - drains[0].x, z - drains[0].z) < 200 ? 1000 : 5000);
  view.setDrains({ floodMs: 3000, sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0 }, arrivalMsAt);
  assert.equal(heat.getX(0), 1);
  assert.equal(heat.getX(iron.count - 1), 0);
  view.setDrains({ floodMs: 7000, sinceFloodMs: Infinity, ranMs: 16_000, nowMs: 0 }, arrivalMsAt);
  assert.equal(heat.getX(iron.count - 1), 1);
});

test('a grate a cut short flood never reached stays cold', () => {
  assert.deepEqual(at({ sinceFloodMs: 1000, ranMs: ARRIVAL_MS - 1 }), at({}));
  assert.equal(at({ sinceFloodMs: 1000, ranMs: ARRIVAL_MS }).heat, 1);
});

test('lava falls only through the grates a cut short flood had reached', () => {
  const map = getMaps().find((m) => lavaDrains(m).length > 0)!;
  const drains = lavaDrains(map);
  const view = buildLavaDrains(drains, QUALITY.high, undefined)!;
  const streams = view.object.getObjectByName('lavaDrainStream') as THREE.InstancedMesh;
  const drawn = (i: number) => {
    const matrix = new THREE.Matrix4();
    streams.getMatrixAt(i, matrix);
    return matrix.elements[0] !== 0;
  };
  const firstGrate = drainStreams(drainLayout(drains[0])).length;
  const near = (x: number, z: number) => Math.hypot(x - drains[0].x, z - drains[0].z) < 200;
  const ended = { floodMs: null, sinceFloodMs: DRAIN_HOLD_MS + 100, ranMs: 3600, nowMs: 0 };
  view.setDrains(ended, (x, z) => (near(x, z) ? 1000 : 5000));
  view.update(1 / 60);
  assert.ok(streams.visible && drawn(0) && drawn(firstGrate - 1));
  assert.equal(drawn(streams.count - 1), false, 'the far grate stays dry');
  // The other way round: the first grate dry, the far one draining.
  view.setDrains(ended, (x, z) => (near(x, z) ? 5000 : 1000));
  view.update(1 / 60);
  assert.ok(streams.visible && drawn(streams.count - 1));
  assert.equal(drawn(0), false);
});
