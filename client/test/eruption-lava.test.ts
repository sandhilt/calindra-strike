import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ERUPTION_FLOOD_SECONDS, floodFrontUnits, type MapDef } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { createEruptionLava } from '../src/game/render/eruption-lava.ts';

const map = { bounds: { minX: -200, maxX: 200, minZ: -100, maxZ: 100, minY: 0, maxY: 400 } } as unknown as Pick<MapDef, 'bounds'>;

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

  it('keeps the plane on the floor: it does not rise with the flood', () => {
    const lava = createEruptionLava(map, QUALITY.high);
    const y = lava.mesh.position.y;
    lava.setFlood(1);
    lava.setFlood(ERUPTION_FLOOD_SECONDS);
    assert.equal(lava.mesh.position.y, y);
    lava.dispose();
  });

  it('adds the splash sparks only on the high tier', () => {
    const splash = (tier: 'high' | 'low' | 'performance') => {
      const lava = createEruptionLava(map, QUALITY[tier]);
      const defines = (lava.mesh.material as THREE.ShaderMaterial).defines;
      lava.dispose();
      return defines.FLOOD_SPLASH;
    };
    assert.equal(splash('high'), 1);
    assert.equal(splash('low'), 0);
    assert.equal(splash('performance'), 0);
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
