import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { lightNeon, neonStrip } from '../src/game/render/neon-light.ts';

describe('lightNeon', () => {
  const strip = () => neonStrip(new THREE.MeshStandardMaterial({ color: 0xff2030, emissive: 0xff2030, emissiveIntensity: 1.6 }));

  it('dims the paint with the glow, so a strip in the sun goes dark too', () => {
    const s = strip();
    lightNeon(s, 1, 0.12);
    assert.ok(Math.abs(s.material.emissiveIntensity - 1.6 * 0.12) < 1e-9);
    assert.ok(Math.abs(s.material.color.r - s.paint.r * 0.12) < 1e-9);
  });

  it('comes back to its usual look exactly after any number of blinks', () => {
    const s = strip();
    for (let i = 0; i < 50; i++) lightNeon(s, 0.7, i % 2);
    lightNeon(s, 1, 1);
    assert.equal(s.material.emissiveIntensity, 1.6);
    assert.ok(s.material.color.equals(s.paint));
  });
});
