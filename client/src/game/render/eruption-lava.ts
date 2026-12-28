import * as THREE from 'three';
import { floodFrontUnits, type MapDef } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { floodLavaMaterial } from './volcano-lava.ts';

/**
 * The flood's lava: one plane over the map bounds that lies on the floor from the flood's start. Its shader cuts it at the
 * rule's front (`floodFrontUnits`), so the lava spreads outward from the volcano instead of rising everywhere at once.
 */
export interface EruptionLava {
  readonly mesh: THREE.Mesh;
  /** Shows the flood from its start: `seconds` since the flood began, or null while no flood runs (the plane is hidden). */
  setFlood(seconds: number | null): void;
  dispose(): void;
}

/** The sheet's height over the floor in units, low enough to read as lying on the floor (tuning value). */
const SHEET_UNITS = 0.6;
/** The flood's lava is a little see-through, so a player standing in it still reads at range (tuning value, 0..1). */
const FLOOD_LAVA_ALPHA = 0.9;
/** Speed of the texture, outward from the volcano, in units a second (tuning value, inside the 1.6..2.4 range). */
const FLOW_UNITS_PER_SECOND = 2;

/** The crater's glow while the volcano builds and floods: one soft additive sprite over the vent. */
export interface CraterGlow {
  readonly sprite: THREE.Sprite;
  /** 0 out, 1 at full glow (the warning's end and the flood). */
  setShare(share: number): void;
  dispose(): void;
}

/** Side of the glow sprite and how high over the vent it sits, in units; its strength at full share (tuning values). */
const CRATER_GLOW_UNITS = 320;
const CRATER_GLOW_LIFT_UNITS = 30;
const CRATER_GLOW_OPACITY = 0.7;
const CRATER_GLOW_COLOUR = '#ff6a1a';

/** Built only where the tier has the eruption's extra effects (`eruptionFx`), so the performance tier never gets the sprite. */
export function createCraterGlow(vent: THREE.Vector3): CraterGlow {
  const texture = softSpriteTexture();
  const material = new THREE.SpriteMaterial({
    map: texture,
    color: CRATER_GLOW_COLOUR,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(vent.x, vent.y + CRATER_GLOW_LIFT_UNITS, vent.z);
  sprite.scale.set(CRATER_GLOW_UNITS, CRATER_GLOW_UNITS, 1);
  return {
    sprite,
    setShare(share) {
      material.opacity = CRATER_GLOW_OPACITY * share;
    },
    dispose() {
      material.dispose();
      texture.dispose();
    },
  };
}

export function createEruptionLava(map: Pick<MapDef, 'bounds'>, quality: Pick<QualityProfile, 'lavaDetail'>): EruptionLava {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ);
  geometry.rotateX(-Math.PI / 2);
  const center = new THREE.Vector2((minX + maxX) / 2, (minZ + maxZ) / 2);
  const { material, uniforms } = floodLavaMaterial(quality.lavaDetail, center, 0.5, FLOOD_LAVA_ALPHA);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(center.x, SHEET_UNITS, center.y);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    setFlood(seconds) {
      mesh.visible = seconds !== null;
      if (seconds === null) return;
      uniforms.uFront.value = floodFrontUnits(map.bounds, seconds);
      uniforms.uFlowPhase.value = FLOW_UNITS_PER_SECOND * seconds;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
