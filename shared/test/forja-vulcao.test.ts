import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FORJA_NEON_LIME, buildForja } from '../src/maps/forja.ts';
import { VULCAO_ACCENT, VULCAO_LIGHT_RED, VULCAO_NEON_BLOOD_RED, buildForjaVulcao } from '../src/maps/forja-vulcao.ts';
import { getMaps, lavaAt, overLava } from '../src/index.ts';
import type { Box, MapDef } from '../src/maps/types.ts';

const key = (value: unknown): string => JSON.stringify(value);
const notNeon = (box: Box): boolean => box.mat !== 'glow';
const base = buildForja();
const variant = buildForjaVulcao();
const JUMP_UNITS = 45;

/** Boxes of `from` that `to` does not repeat, by content. */
function missingFrom(from: readonly Box[], to: readonly Box[]): Box[] {
  const keys = new Set(to.map(key));
  return from.filter((box) => !keys.has(key(box)));
}

describe('Forja: Vulcão inherits the base map', () => {
  it('is the base map with the anvil core replaced by the volcano', () => {
    assert.deepEqual(missingFrom(base.boxes, variant.boxes).filter(notNeon).map((box) => box.mat), ['lime']);
    const added = missingFrom(variant.boxes, base.boxes).filter(notNeon);
    assert.ok(added.length > 0);
    assert.ok(added.every((box) => box.mat === 'lava' || box.mat === 'charcoal' || box.mat === 'brick'));
  });

  it('keeps every other box, feature and landing point of the base', () => {
    assert.deepEqual(variant.features, base.features);
    assert.deepEqual(variant.airdropPoints, base.airdropPoints);
    assert.deepEqual(variant.supplies, base.supplies);
    assert.deepEqual(variant.lifts, base.lifts);
    assert.deepEqual(variant.lights.map(({ color: _, ...light }) => light), base.lights.map(({ color: _, ...light }) => light));
    assert.equal(base.weather, 'forge');
    assert.equal(variant.weather, 'volcano');
  });

  it('keeps the base props, but the speakers play the variant station', () => {
    const others = (map: MapDef) => map.props.filter((p) => p.kind !== 'speaker' && p.kind !== 'volcanoSmoke' && p.kind !== 'neonWash' && p.kind !== 'lavaDrain');
    assert.deepEqual(others(variant), others(base));
    const speakers = variant.props.filter((p) => p.kind === 'speaker');
    assert.equal(speakers.length, base.props.filter((p) => p.kind === 'speaker').length);
    assert.ok(speakers.every((p) => p.kind === 'speaker' && p.station === 'forja-vulcao'));
  });

  it('turns the perimeter neon from lime to blood red, baseboards and wash alike, and nothing else about them', () => {
    const neon = (map: MapDef) => ({
      stripes: map.boxes.filter((box) => box.mat === 'glow'),
      washes: map.props.filter((p) => p.kind === 'neonWash'),
    });
    const [lime, red] = [neon(base), neon(variant)];
    assert.equal(red.stripes.length, 4);
    assert.equal(red.washes.length, 4);
    assert.ok(lime.stripes.every((box) => box.tint === FORJA_NEON_LIME));
    assert.ok(red.stripes.every((box) => box.tint === VULCAO_NEON_BLOOD_RED));
    assert.ok(red.washes.every((p) => p.kind === 'neonWash' && p.color === VULCAO_NEON_BLOOD_RED));
    assert.deepEqual(red.stripes.map(({ tint: _, ...box }) => box), lime.stripes.map(({ tint: _, ...box }) => box));
    assert.deepEqual(red.washes.map((p) => ({ ...p, color: 0 })), lime.washes.map((p) => ({ ...p, color: 0 })));
  });

  it('repaints every lime in red: the theme accent and the light halos, with the boxes untouched', () => {
    assert.equal(base.theme.accent, undefined);
    assert.equal(variant.theme.accent, VULCAO_ACCENT);
    assert.ok(variant.lights.length > 0 && variant.lights.length === base.lights.length);
    assert.ok(variant.lights.every((light) => light.color === VULCAO_LIGHT_RED));
    assert.ok(base.lights.every((light) => light.color !== VULCAO_LIGHT_RED));
    const containers = (map: MapDef) => map.boxes.filter((box) => box.mat === 'container');
    assert.equal(containers(variant).length, 4);
    assert.deepEqual(containers(variant), containers(base));
  });

  it('keeps the base map free of lava and volcano smoke', () => {
    assert.equal(base.boxes.some((box) => box.mat === 'lava'), false);
    assert.equal(base.props.some((p) => p.kind === 'volcanoSmoke'), false);
  });

  it('is registered in the rotation after Shopping Valhalla: Natal', () => {
    const ids = getMaps().map((map) => map.id);
    assert.equal(ids.at(-1), 'forja-vulcao');
    assert.equal(ids.indexOf('forja-vulcao'), ids.indexOf('shopping-natal') + 1);
  });

  it('has its own name, subtitle and a warmer theme', () => {
    assert.equal(variant.id, 'forja-vulcao');
    assert.equal(variant.name, 'Forja: Vulcão');
    assert.notEqual(variant.subtitle, base.subtitle);
    assert.notEqual(variant.theme.skyTop, base.theme.skyTop);
  });

  it('has ash falling over the whole yard, grey and not snow white, and the base map has none', () => {
    const ash = variant.theme.snow;
    assert.ok(ash, 'the Vulcão has a falling-flake volume');
    assert.equal(base.theme.snow, undefined);
    assert.notEqual(ash.color, undefined);
    assert.notEqual(ash.color?.toLowerCase(), '#f5faff');
    assert.ok(ash.flakes > 0 && ash.flakes <= 3000, 'a thin fall, not a storm');
    const { minX, maxX, minZ, maxZ } = variant.bounds;
    assert.deepEqual([ash.min.x, ash.max.x, ash.min.z, ash.max.z], [minX, maxX, minZ, maxZ]);
    const craterTop = Math.max(...variant.boxes.filter((box) => box.mat === 'lava').map((box) => box.max.y));
    assert.ok(ash.min.y <= 0 && ash.max.y > craterTop, 'it falls from above the crater down to the floor');
  });
});

describe('the volcano', () => {
  const added = missingFrom(variant.boxes, base.boxes);
  const cone = added.filter((box) => box.mat === 'charcoal' || box.mat === 'brick');

  it('steps up in tiers a player can jump', () => {
    const tops = [...new Set(cone.map((box) => box.max.y))].sort((a, b) => a - b);
    assert.deepEqual(tops, [120, 144, 168, 192]);
    const widths = tops.map((top) => Math.max(...cone.filter((box) => box.max.y === top).map((box) => box.max.x - box.min.x)));
    assert.deepEqual(widths, [176, 144, 112, 80]);
    for (let i = 1; i < tops.length; i++) assert.ok(tops[i] - tops[i - 1] <= JUMP_UNITS);
  });

  it('has a crater lake on the top tier and smoke above it', () => {
    const crater = added.filter((box) => box.mat === 'lava' && box.min.y === 192);
    assert.equal(crater.length, 1);
    assert.equal(crater[0].max.y, 196);
    assert.equal(crater[0].min.x, -24);
    assert.equal(crater[0].max.x, 24);
    assert.ok(variant.props.some((p) => p.kind === 'volcanoSmoke' && p.x === 0 && p.z === 0 && p.y >= 196));
  });

  it('puts four pools on the platform corners, each clear of every solid box', () => {
    const pools = added.filter((box) => box.mat === 'lava' && box.min.y === 96);
    assert.equal(pools.length, 4);
    for (const pool of pools) {
      const blocked = variant.boxes.filter((box) => box.solid && box.min.y < pool.max.y && box.max.y > pool.min.y
        && box.min.x < pool.max.x && box.max.x > pool.min.x && box.min.z < pool.max.z && box.max.z > pool.min.z);
      assert.deepEqual(blocked.map((box) => box.mat), []);
    }
  });

  it('leaves the stairs and the platform walk to the cone dry', () => {
    for (let x = -80; x <= 80; x += 16) {
      for (let z = -416; z <= -224; z += 16) assert.equal(lavaAt(variant, x, 0, z), false);
    }
    for (let z = -200; z <= 0; z += 16) assert.equal(lavaAt(variant, 0, 96, z), false);
  });

  it('keeps every drop point clear of the lava', () => {
    for (const point of variant.airdropPoints) {
      assert.equal(overLava(variant, point.x, point.z), false, `point at ${point.x}, ${point.z}`);
    }
  });
});
