import type { CarrapetaSnapshot } from '@calindra-strike/shared';
import * as THREE from 'three';
import { CARRAPETA_GOLD } from '../carrapeta.ts';
import { CARRAPETA_TOP_PROFILE, carrapetaTopPose, carrapetaTopShade } from './carrapeta-top.ts';

const BEAM_HEIGHT_UNITS = 140;
const AURA_RADIUS_UNITS = 30;
const TOP_SEGMENTS = 20;
/** A little gold of its own, so the top still reads where the scene is dark (tuning value). */
const TOP_EMISSIVE_INTENSITY = 0.25;

interface CarrapetaEffects {
  readonly beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  readonly aura: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
}

function buildEffects(): CarrapetaEffects {
  return {
    beam: new THREE.Mesh(
      new THREE.CylinderGeometry(9, 21, BEAM_HEIGHT_UNITS, 12, 1, true).translate(0, BEAM_HEIGHT_UNITS / 2, 0),
      new THREE.MeshBasicMaterial({ color: CARRAPETA_GOLD, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    ),
    aura: new THREE.Mesh(
      new THREE.RingGeometry(AURA_RADIUS_UNITS - 7, AURA_RADIUS_UNITS, 24).rotateX(-Math.PI / 2).translate(0, 2, 0),
      new THREE.MeshBasicMaterial({ color: CARRAPETA_GOLD, transparent: true, depthWrite: false }),
    ),
  };
}

function topGeometry(): THREE.LatheGeometry {
  const geometry = new THREE.LatheGeometry(CARRAPETA_TOP_PROFILE.map(([radius, height]) => new THREE.Vector2(radius, height)), TOP_SEGMENTS);
  // Lathe vertices come in rings, one per profile point, and ring i sits at i / TOP_SEGMENTS of a turn. The painted
  // meridians are vertex colours, so the spin shows with one draw call and no texture.
  const colors: number[] = [];
  for (let ring = 0; ring <= TOP_SEGMENTS; ring++) {
    const shade = carrapetaTopShade((ring / TOP_SEGMENTS) * Math.PI * 2);
    for (let point = 0; point < CARRAPETA_TOP_PROFILE.length; point++) colors.push(shade, shade, shade);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/**
 * The dropped Carrapeta: a spinning golden top over the floor, one opaque mesh drawn on every tier. The beam of light
 * and the holder's aura are the tier's carrapetaAura. One set of objects is shared by all possible holders.
 */
export class CarrapetaView {
  private readonly scene: THREE.Scene;
  private readonly top = new THREE.Mesh(
    topGeometry(),
    new THREE.MeshStandardMaterial({
      color: CARRAPETA_GOLD,
      vertexColors: true,
      metalness: 0.7,
      roughness: 0.35,
      emissive: CARRAPETA_GOLD,
      emissiveIntensity: TOP_EMISSIVE_INTENSITY,
    }),
  );
  /** Built on the first update with `effects` on, so a tier without carrapetaAura never allocates them. */
  private fx?: CarrapetaEffects;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.top.visible = false;
    scene.add(this.top);
  }

  /** `effects` is the tier's carrapetaAura. Off, the beam and the aura leave the scene and the top still shows. */
  update(state: CarrapetaSnapshot | null, holder: THREE.Object3D | undefined, elapsed: number, effects: boolean): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5);
    const dropped = state?.kind === 'dropped';
    this.top.visible = dropped;
    if (state?.kind === 'dropped') {
      const pose = carrapetaTopPose(elapsed);
      this.top.position.set(state.x, state.y + pose.lift, state.z);
      this.top.rotation.set(pose.tilt, pose.spin, 0);
    }

    const fx = effects ? (this.fx ??= buildEffects()) : this.fx;
    if (!fx) return;
    if (state?.kind === 'dropped' && effects) {
      fx.beam.position.set(state.x, state.y, state.z);
      fx.beam.material.opacity = 0.35 + 0.25 * pulse;
      if (fx.beam.parent !== this.scene) this.scene.add(fx.beam);
    } else fx.beam.removeFromParent();

    if (holder && state?.kind === 'held' && effects) {
      if (fx.aura.parent !== holder) holder.add(fx.aura);
      fx.aura.material.opacity = 0.6 + 0.4 * pulse;
      fx.aura.scale.set(1 + 0.2 * pulse, 1, 1 + 0.2 * pulse);
    } else fx.aura.removeFromParent();
  }

  dispose(): void {
    const meshes = this.fx ? [this.top, this.fx.beam, this.fx.aura] : [this.top];
    for (const mesh of meshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.fx = undefined;
  }
}
