import * as THREE from 'three';

/** A neon strip's material and how it looks at its usual light. */
export interface NeonStrip {
  readonly material: THREE.MeshStandardMaterial;
  readonly glow: number;
  readonly paint: THREE.Color;
}

export function neonStrip(material: THREE.MeshStandardMaterial): NeonStrip {
  return { material, glow: material.emissiveIntensity, paint: material.color.clone() };
}

/**
 * Lights a strip at `level` (0..1 of usual) on top of the day's `lookGlow`. The paint dims with the glow: its bright colour under the sun
 * reads as a lit tube, so dimming the glow alone does not show.
 */
export function lightNeon(strip: NeonStrip, lookGlow: number, level: number): void {
  strip.material.emissiveIntensity = strip.glow * lookGlow * level;
  strip.material.color.copy(strip.paint).multiplyScalar(level);
}
