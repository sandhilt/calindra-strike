import * as THREE from 'three';
import type { MapDef } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { lavaMaterial } from './volcano-lava.ts';

/**
 * The flood's lava: one plane over the map bounds, moved up and down by the level the server state gives. It draws the
 * volcano's own lava (`volcano-lava.ts`), one draw call on every tier.
 */
export interface EruptionLava {
  readonly mesh: THREE.Mesh;
  /** Height of the surface over the floor in units (see `lavaLevelUnits`). */
  setLevel(units: number): void;
  dispose(): void;
}

/** The flood's lava is a little see-through, so a player standing in it still reads at range (tuning value, 0..1). */
const FLOOD_LAVA_ALPHA = 0.9;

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
  const material = lavaMaterial(quality.lavaDetail, 0.5, FLOOD_LAVA_ALPHA);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  mesh.frustumCulled = false;
  return {
    mesh,
    setLevel(units) {
      mesh.position.y = units;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
