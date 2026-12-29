import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ERUPTION_FLOOD_SECONDS, floodFrontUnits, type MapDef } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { drainShareOf } from '../src/game/eruption.ts';
import { DRAIN_SHEET_MS } from '../src/game/render/lava-drain-look.ts';
import { createEruptionLava } from '../src/game/render/eruption-lava.ts';
import { FLOOD_SHEET, floodSheetAlpha, lavaMaterial } from '../src/game/render/volcano-lava.ts';

const map = { bounds: { minX: -200, maxX: 200, minZ: -100, maxZ: 100, minY: 0, maxY: 400 }, props: [{ kind: 'lavaDrain', x: 0, y: 0, z: -50, width: 40, depth: 20 }] } as unknown as Pick<MapDef, 'bounds' | 'props'>;

describe('the flood plane', () => {
  it('is hidden while no flood runs and shows from the flood start', () => {
    const lava = createEruptionLava(map, QUALITY.high);
    assert.equal(lava.mesh.visible, false);
    lava.setFlood(0);
    assert.equal(lava.mesh.visible, true);
    lava.setFlood(null);
    assert.equal(lava.mesh.visible, false);
    lava.dispose();
  });

  it('sets its front from the rule, so the edge is where the server burns', () => {
    const lava = createEruptionLava(map, QUALITY.high);
    const material = lava.mesh.material as THREE.ShaderMaterial;
    lava.setFlood(ERUPTION_FLOOD_SECONDS / 2);
    assert.equal(material.uniforms.uFront.value, floodFrontUnits(map.bounds, ERUPTION_FLOOD_SECONDS / 2));
    lava.dispose();
  });

  it('draws lava over every point the server burns, in bays as in tongues', () => {
    for (let tongue = 0; tongue <= 1; tongue += 0.05) {
      for (const inside of [0.01, 1, FLOOD_SHEET.tongueUnits / 2, FLOOD_SHEET.tongueUnits, 1000]) {
        const alpha = floodSheetAlpha(inside, tongue, 0.9);
        assert.ok(alpha >= FLOOD_SHEET.sheetAlpha, `${inside} units inside at tongue ${tongue}: alpha ${alpha}`);
      }
    }
    assert.ok(FLOOD_SHEET.sheetAlpha >= 0.7, 'the thin sheet is plainly visible');
    assert.equal(floodSheetAlpha(-1, 1, 0.9), 0);
  });

  it('clamps the thin sheet glow, which overflows to NaN deep inside the body', () => {
    const lava = createEruptionLava(map, QUALITY.high);
    assert.doesNotMatch((lava.mesh.material as THREE.ShaderMaterial).fragmentShader, /exp\(depth/);
    lava.dispose();
  });

  it('keeps the plane on the floor: it does not rise with the flood', () => {
    const lava = createEruptionLava(map, QUALITY.high);
    const y = lava.mesh.position.y;
    lava.setFlood(1);
    lava.setFlood(ERUPTION_FLOOD_SECONDS);
    assert.equal(lava.mesh.position.y, y);
    lava.dispose();
  });

  it('runs off into the grates after the flood, then goes', () => {
    const lava = createEruptionLava(map, QUALITY.high);
    const { uniforms } = lava.mesh.material as THREE.ShaderMaterial;
    lava.setFlood(ERUPTION_FLOOD_SECONDS, null);
    assert.equal(uniforms.uDrain.value, 0);
    lava.setFlood(null, drainShareOf(DRAIN_SHEET_MS / 2));
    assert.equal(lava.mesh.visible, true);
    assert.equal(uniforms.uDrain.value, 0.5);
    assert.deepEqual(uniforms.uDrains.value[0].toArray(), [0, -50, 20, 10]);
    lava.setFlood(null, drainShareOf(DRAIN_SHEET_MS));
    assert.equal(lava.mesh.visible, false);
    lava.dispose();
  });

  it('fades the sheet on performance instead of running it to the grates', () => {
    for (const tier of ['high', 'low', 'performance'] as const) {
      const lava = createEruptionLava(map, QUALITY[tier]);
      const material = lava.mesh.material as THREE.ShaderMaterial;
      assert.equal(material.defines.DRAIN_COUNT, tier === 'performance' ? 0 : 1, tier);
      lava.setFlood(null, 0.5);
      assert.equal(lava.mesh.visible, true);
      assert.equal(material.uniforms.uDrain.value, 0.5);
      lava.dispose();
    }
  });

  it('has nowhere to run off without grates, so it ends with the flood', () => {
    const lava = createEruptionLava({ ...map, props: [] }, QUALITY.high);
    lava.setFlood(null, 0.5);
    assert.equal(lava.mesh.visible, false);
    lava.dispose();
  });

  it('stills the texture on the performance tier', () => {
    const animated = (tier: 'high' | 'low' | 'performance') => {
      const lava = createEruptionLava(map, QUALITY[tier]);
      const value = (lava.mesh.material as THREE.ShaderMaterial).uniforms.uAnimated.value;
      lava.dispose();
      return value;
    };
    assert.equal(animated('high'), 1);
    assert.equal(animated('performance'), 0);
  });
});

describe('the liquid lava shader', () => {
  it('guards every pow, exp and view normalization against NaN across all materials', () => {
    const flood = createEruptionLava(map, QUALITY.high);
    const surfaces = [lavaMaterial(2, 0.5), lavaMaterial(1, 0.5), lavaMaterial(0, 0.5)];
    for (const material of [...surfaces, flood.mesh.material as THREE.ShaderMaterial]) {
      const frag = material.fragmentShader;
      assert.doesNotMatch(frag, /\bexp2?\(\s*depth\b/, 'no unclamped exp(depth)');
      assert.doesNotMatch(frag, /\bnormalize\(\s*cameraPosition\s*-\s*vWorld\s*\)/, 'safe view vector normalization');
      for (const match of frag.matchAll(/\bpow\s*\(([^,]+),/g)) {
        assert.match(match[1], /\bmax\s*\(/, `pow base must be guarded against <= 0: ${match[0]}`);
      }
    }
    for (const material of surfaces) material.dispose();
    flood.dispose();
  });

  it('builds lavaMaterial for every detail tier and stills only performance', () => {
    for (const detail of [0, 1, 2] as const) {
      const material = lavaMaterial(detail, 0.5);
      assert.equal(material.defines.LAVA_DETAIL, detail);
      assert.equal(material.uniforms.uAnimated.value, detail > 0 ? 1 : 0);
      material.dispose();
    }
  });
});
