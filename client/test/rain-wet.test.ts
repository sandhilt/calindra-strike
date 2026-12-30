import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearOfSurface, DRY_SECONDS, needsRainReach, SOAK_SECONDS, stepWetness } from '../src/game/render/rain-wet.ts';
import { getMaps, RAIN_CELL_UNITS, rainReach, SNOW_EDGE, SNOW_GATHER_SECONDS, SNOW_LINE_FULL, SNOW_LINE_THIN, SNOW_MELT_SECONDS, stepSnowCover, surfaceHeight, weatherCycleOf, weatherMix, type Box, type RainReach } from '@calindra-strike/shared';
import * as THREE from 'three';
import { BaseDesertView } from '../src/game/render/base-desert.ts';
import { BaseDressingView } from '../src/game/render/base-dressing.ts';
import { BaseYardView } from '../src/game/render/base-yard.ts';
import { collectWetMaterials, FRAGMENT_COLOR, FRAGMENT_HEAD, sandCoverTarget, WetGround } from '../src/game/render/wet-ground.ts';
import { QUALITY, QUALITY_TIERS } from '../src/game/render/quality.ts';

const BOUNDS = { minX: -80, maxX: 80, minZ: -80, maxZ: 80 };
const box = (min: [number, number, number], max: [number, number, number], over: Partial<Box> = {}): Box => ({
  min: { x: min[0], y: min[1], z: min[2] }, max: { x: max[0], y: max[1], z: max[2] }, mat: 'concrete', solid: true, shootThrough: false, visible: true, ...over,
});
const heightAt = (reach: RainReach, x: number, z: number) =>
  reach.heights[Math.floor((z - reach.minZ) / RAIN_CELL_UNITS) * reach.columns + Math.floor((x - reach.minX) / RAIN_CELL_UNITS)];

test('rain stops at a roof and reaches the ground beside it', () => {
  const reach = rainReach([box([-80, -10, -80], [80, 0, 80]), box([-40, 100, -40], [0, 110, 0])], BOUNDS);
  assert.equal(heightAt(reach, -20, -20), 110, 'under the roof the rain stops on it');
  assert.equal(heightAt(reach, 20, 20), 0, 'the open ground gets it');
});

test('a roof narrower than a cell still stops the rain', () => {
  const reach = rainReach([box([-3, 100, -3], [3, 110, 3])], BOUNDS);
  assert.equal(heightAt(reach, 0, 0), 110);
  assert.equal(heightAt(reach, 20, 20), 0);
});

test('a roof that only touches a cell edge leaves the next cell open', () => {
  const reach = rainReach([box([-80, 100, -80], [-72, 110, 80])], BOUNDS);
  assert.equal(heightAt(reach, -76, 0), 110);
  assert.equal(heightAt(reach, -70, 0), 0);
});

test('invisible blockers and boxes past the edge of the map do not stop the rain', () => {
  const reach = rainReach([box([-40, 100, -40], [0, 110, 0], { visible: false }), box([60, 0, 60], [500, 50, 500])], BOUNDS);
  assert.equal(heightAt(reach, -20, -20), 0);
  assert.equal(heightAt(reach, 70, 70), 50);
});

test('the ground soaks in the rain, dries slowly after it and stays between dry and soaked', () => {
  assert.equal(stepWetness(0, 0, 10), 0, 'no rain, no water');
  assert.ok(stepWetness(0, 1, SOAK_SECONDS / 2) > 0.4);
  assert.equal(stepWetness(0, 1, SOAK_SECONDS), 1);
  assert.ok(stepWetness(1, 0, SOAK_SECONDS) > 0.5, 'still wet when it stops');
  assert.equal(stepWetness(1, 0, DRY_SECONDS), 0);
  assert.equal(stepWetness(0, 1, Infinity), 1, 'a storm already falling');
  assert.ok(stepWetness(0, 0.3, Infinity) < 1, 'a drizzle leaves it less wet');
});

test('snow gathers while it falls, toward the snow that comes down and never past full cover', () => {
  assert.ok(stepSnowCover(0, 0.8, 0, 0, SNOW_GATHER_SECONDS / 2) > 0.3, 'a thin cover builds fast');
  assert.ok(stepSnowCover(0, 0.8, 0, 0, SNOW_GATHER_SECONDS / 2) < 0.8, 'not in a moment');
  assert.equal(stepSnowCover(0, 0.8, 0, 0, Infinity), 0.8, 'a snowfall already falling settles at its share');
  assert.equal(stepSnowCover(0, 1, 0, 0, Infinity), 1);
  assert.equal(stepSnowCover(0.5, 2, 0, 0, Infinity), 1, 'a snow value above one is clamped');
});

test('snow melts slowly after it stops, faster with rain and heat, and clears in time', () => {
  const half = stepSnowCover(1, 0, 0, 0, SNOW_MELT_SECONDS / 2);
  assert.ok(Math.abs(half - 0.5) < 1e-9, 'still cold and dry it takes the melt time for a full cover');
  assert.ok(stepSnowCover(1, 0, 1, 0, SNOW_MELT_SECONDS / 2) < half, 'rain melts it faster');
  assert.ok(stepSnowCover(1, 0, 0, 1, SNOW_MELT_SECONDS / 2) < half, 'heat melts it faster');
  assert.equal(stepSnowCover(1, 0, 0, 0, SNOW_MELT_SECONDS), 0);
  assert.equal(stepSnowCover(1, 0, 0, 0, Infinity), 0, 'no snow and no time left: bare');
});

test('sleet settles at the snow share, not at the rain', () => {
  assert.equal(stepSnowCover(0, 0.6, 0.6, 0, Infinity), 0.6);
  assert.equal(stepSnowCover(0.6, 0.6, 1, 1, SNOW_MELT_SECONDS), 0.6, 'falling snow holds the cover it has');
});

test('Natal keeps its own snow: it has no weather pool, so the ground does not gather any', () => {
  const natal = getMaps().find((m) => m.id === 'shopping-natal');
  assert.equal(natal?.weather, undefined);
});

test('only the high and low tiers wet the ground', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].wetGround), ['high', 'low']);
});

test('only the high tier builds puddles', () => {
  assert.deepEqual(QUALITY_TIERS.filter((tier) => QUALITY[tier].wetPuddles), ['high']);
});

test('a rain streak is lifted onto a roof its tail is under, not only its head', () => {
  const reach = rainReach([box([-40, 100, -40], [0, 110, 0])], BOUNDS);
  assert.equal(clearOfSurface(reach, -20, 5, -20), 110, 'a tail under the roof is lifted to it');
  assert.equal(clearOfSurface(reach, 20, 5, 20), 5, 'a tail in the open keeps its height');
});

test('the rain surfaces are built only for a tier that shows them: performance builds none', () => {
  assert.equal(needsRainReach(QUALITY.performance), false);
  assert.equal(needsRainReach(QUALITY.low), true);
  assert.equal(needsRainReach(QUALITY.high), true);
});

test('snow noise is computed only where snow lies, and the hash does not use sin', () => {
  assert.ok(!FRAGMENT_HEAD.includes('sin('), 'the wet ground hash is sin-free');
  const gate = FRAGMENT_COLOR.indexOf('snowCover > 0.0');
  const noise = FRAGMENT_COLOR.indexOf('float drift = wetNoise');
  assert.ok(gate > 0 && noise > gate, 'the snow patch sits behind the snow test');
  assert.ok(FRAGMENT_COLOR.slice(gate, noise).includes('open > 0.0') && FRAGMENT_COLOR.slice(gate, noise).includes('flatness > 0.0'));
});

test('a long pause melts snow and soaks the ground in closed form, as far as the weather says', () => {
  assert.equal(stepSnowCover(1, 0, 0, 0, SNOW_MELT_SECONDS * 3), 0, 'a three-times melt time clears the cover');
  assert.ok(Math.abs(stepSnowCover(1, 0, 0, 0, SNOW_MELT_SECONDS * 0.5) - 0.5) < 1e-9, 'half the time is half the melt');
  assert.equal(stepWetness(0, 1, 1000), 1);
});

test('draws the drift threshold and soft edge with the shared snow constants', () => {
  assert.ok(FRAGMENT_COLOR.includes(`mix(${SNOW_LINE_THIN.toFixed(2)}, ${SNOW_LINE_FULL.toFixed(2)}, snowCover)`));
  assert.ok(FRAGMENT_COLOR.includes(`smoothstep(line, line + ${SNOW_EDGE.toFixed(2)}, drift)`));
});

test('sand cover targets only sandstorms, never plain gales, dust devils, fog or rain', () => {
  const sand = weatherMix(weatherCycleOf('sandstorm'));
  assert.ok(sandCoverTarget(sand.dust, sand.fog) > 0.8);
  for (const id of ['clear', 'rain', 'storm', 'snow', 'fog', 'gale', 'dustDevil', 'hail'] as const) {
    const mix = weatherMix(weatherCycleOf(id));
    assert.equal(sandCoverTarget(mix.dust, mix.fog), 0, `${id} should not gather sand`);
  }
});

test('sand cover settles on the first frame, gathers and clears slowly, and yields to snow', (t) => {
  const reach = rainReach([], BOUNDS);
  const mat = new THREE.MeshStandardMaterial({ color: 0x59614f });
  const wet = new WetGround(reach, [mat], false);
  t.after(() => {
    wet.dispose();
    mat.dispose();
  });

  // First call settles immediately for late joins and paused stills.
  const sand = weatherMix(weatherCycleOf('sandstorm'));
  wet.setSand(sand.dust, sand.fog, 0, 0, 0);
  const full = sandCoverTarget(sand.dust, sand.fog);
  assert.ok(Math.abs(wet.sandCovered - full) < 1e-9);

  // Clears slowly when the sandstorm ends, faster in rain.
  wet.setSand(0, 0, 0, 0, SNOW_MELT_SECONDS / 4);
  const dryFade = wet.sandCovered;
  assert.ok(dryFade < full && dryFade > 0);
  wet.setSand(0, 0, 1, 0, SNOW_MELT_SECONDS / 4);
  assert.ok(wet.sandCovered < dryFade - SNOW_MELT_SECONDS / (4 * SNOW_MELT_SECONDS), 'rain washes sand away faster');

  // Reuses one drift sample and keeps snow drawn above sand.
  assert.equal(FRAGMENT_COLOR.match(/float drift = wetNoise/g)?.length, 1);
  assert.ok(FRAGMENT_COLOR.indexOf('sandAmount') < FRAGMENT_COLOR.lastIndexOf('snowAmount'));
  assert.ok(FRAGMENT_COLOR.includes('sandCover > 0.0'));

  // Yields when snow lies on the ground.
  wet.setSand(sand.dust, sand.fog, 0, 0, SNOW_GATHER_SECONDS);
  assert.ok(wet.sandCovered > 0.5);
  wet.setSnow(0.6);
  wet.setSand(sand.dust, sand.fog, 0, 0.8, SNOW_MELT_SECONDS);
  assert.equal(wet.sandCovered, 0);
});

test('base yard crates, desert surfaces and dressing are collected for snow and sand, without wires or patrol jeep', (t) => {
  const base = getMaps().find((candidate) => candidate.id === 'base')!;
  const yard = new BaseYardView(base.boxes, QUALITY.high);
  const dressing = new BaseDressingView();
  const desert = new BaseDesertView(QUALITY.high);
  t.after(() => {
    yard.dispose();
    dressing.dispose();
    desert.dispose();
  });

  const collected = collectWetMaterials([yard.group, dressing.group, desert.group], new Set(['desert-patrol-jeep']));
  const fixtures = yard.group.getObjectByName('yard-fixtures') as THREE.Mesh;
  const dunes = desert.group.getObjectByName('desert-dunes') as THREE.Mesh;
  const roads = desert.group.getObjectByName('desert-gate-roads') as THREE.Mesh;
  const checkpoints = desert.group.getObjectByName('desert-checkpoints-body') as THREE.Mesh;
  const watchtowers = desert.group.getObjectByName('desert-watchtowers') as THREE.Mesh;
  const outerSand = dressing.group.getObjectByName('dressing-sand') as THREE.Mesh;
  const wire = dressing.group.getObjectByName('dressing-wire') as THREE.LineSegments;
  const jeep = desert.group.getObjectByName('desert-patrol-jeep')!;
  const jeepMats = new Set<THREE.Material>();
  jeep.traverse((o) => {
    if (o instanceof THREE.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) jeepMats.add(m);
  });

  for (const mesh of [fixtures, dunes, roads, checkpoints, watchtowers, outerSand]) {
    assert.ok(collected.includes(mesh.material as THREE.Material), `${mesh.name} material should receive snow and sand`);
  }
  assert.ok(!collected.includes(wire.material as THREE.Material), 'wire LineSegments excluded');
  for (const mat of jeepMats) assert.ok(!collected.includes(mat), 'patrol jeep excluded');
  assert.equal(collected.length, new Set(collected).size, 'no duplicate materials');

  // Roofs, perimeter wall tops and outdoor crate positions are all exposed to the sky on base.
  const reach = rainReach(base.boxes, base.bounds);
  const crate = base.boxes.find((b) => b.mat === 'crate' && !b.visible)!;
  const crateX = (crate.min.x + crate.max.x) / 2;
  const crateZ = (crate.min.z + crate.max.z) / 2;
  assert.ok(crate.max.y + 2 >= surfaceHeight(reach, crateX, crateZ), 'outdoor crate top is open to the sky');
  assert.ok(240 + 2 >= surfaceHeight(reach, 0, -base.yard!.maxZ - 20), 'perimeter wall top is open to the sky');
  assert.ok(176 + 2 >= surfaceHeight(reach, -150, 0), 'bunker roof is open to the sky');
});
