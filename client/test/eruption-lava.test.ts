import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ERUPTION_FLOOD_SECONDS, floodFrontUnits, type MapDef } from '@calindra-strike/shared';
import { QUALITY } from '../src/game/render/quality.ts';
import { drainShareOf } from '../src/game/eruption.ts';
import { DRAIN_SHEET_MS } from '../src/game/render/lava-drain-look.ts';
import { createEruptionLava } from '../src/game/render/eruption-lava.ts';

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
