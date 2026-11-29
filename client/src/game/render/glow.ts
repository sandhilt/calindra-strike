import * as THREE from 'three';

/**
 * A light that glows in the tint of each box. The vertex colour is multiplied into the emissive light, so a red
 * bauble or nose glows red where the plain white 'lamp' ignores its tint. The night look scales it through
 * emissiveIntensity, as it does the lamp.
 */
export function glowMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.5, roughness: 0.5, vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vec3( vColor );');
  };
  return material;
}
