import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { glowMaterial } from '../src/game/render/glow.ts';

test('a glow keeps the vertex colour of its box in its emissive light', () => {
  const material = glowMaterial();
  assert.ok(material instanceof THREE.MeshStandardMaterial);
  assert.equal(material.vertexColors, true);
  assert.ok(material.emissiveIntensity > 0, 'the night look scales it through emissiveIntensity');
  const shader = { vertexShader: '', fragmentShader: 'void main() {\n#include <emissivemap_fragment>\n}' };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \*= vec3\( vColor \);/);
});
