import * as THREE from 'three';
import { ERUPTION_FLOOD_SECONDS, floodFrontUnits, lavaDrains, type MapDef } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { floodLavaMaterial } from './volcano-lava.ts';

/**
 * The flood's lava: one plane over the map bounds that lies on the floor from the flood's start. Its shader cuts it at the
 * rule's front (`floodFrontUnits`), so the lava spreads outward from the volcano instead of rising everywhere at once.
 */
export interface EruptionLava {
  readonly mesh: THREE.Mesh;
  /**
   * Shows the flood from its start: `seconds` since the flood began, or null while no flood runs. `drained` (0..1) is how much of
   * the sheet has run off into the grates after it, or null; with both null the plane is hidden. `ranSeconds` is how long the flood
   * that drains had run, so a flood cut short drains from where it got to.
   */
  setFlood(seconds: number | null, drained?: number | null, ranSeconds?: number): void;
  dispose(): void;
}

/** The sheet's height over the floor in units, low enough to read as lying on the floor (tuning value). */
export const SHEET_UNITS = 0.6;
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

/** The farthest any floor of the map lies from its nearest grate, on a coarse grid: the sheet starts to draw back from there. */
function drainReach(bounds: MapDef['bounds'], drains: readonly THREE.Vector4[]): number {
  const STEP_UNITS = 64;
  let farthest = 0;
  for (let x = bounds.minX; x <= bounds.maxX; x += STEP_UNITS) {
    for (let z = bounds.minZ; z <= bounds.maxZ; z += STEP_UNITS) {
      const near = Math.min(...drains.map((d) => Math.hypot(Math.max(0, Math.abs(x - d.x) - d.z), Math.max(0, Math.abs(z - d.y) - d.w))));
      farthest = Math.max(farthest, near);
    }
  }
  return farthest;
}

export function createEruptionLava(map: Pick<MapDef, 'bounds' | 'props'>, quality: Pick<QualityProfile, 'lavaDetail' | 'lavaDrainFlow'>): EruptionLava {
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ);
  geometry.rotateX(-Math.PI / 2);
  const center = new THREE.Vector2((minX + maxX) / 2, (minZ + maxZ) / 2);
  const drains = lavaDrains(map).map((d) => new THREE.Vector4(d.x, d.z, d.width / 2, d.depth / 2));
  // Without the drain flow (performance) the shader is built with no grates, so the sheet only fades out.
  const pulls = quality.lavaDrainFlow ? drains : [];
  const { material, uniforms } = floodLavaMaterial(quality.lavaDetail, center, 0.5, FLOOD_LAVA_ALPHA, pulls, pulls.length > 0 ? drainReach(map.bounds, pulls) : 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(center.x, SHEET_UNITS, center.y);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    mesh,
    setFlood(seconds, drained = null, ranSeconds = ERUPTION_FLOOD_SECONDS) {
      const draining = seconds === null && drained !== null && drains.length > 0;
      mesh.visible = seconds !== null || draining;
      if (!mesh.visible) return;
      const at = seconds ?? ranSeconds;
      uniforms.uFront.value = floodFrontUnits(map.bounds, at);
      uniforms.uFlowPhase.value = FLOW_UNITS_PER_SECOND * at;
      uniforms.uDrain.value = draining ? drained : 0;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
