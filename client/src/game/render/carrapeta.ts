import type { CarrapetaSnapshot } from '@calindra-strike/shared';
import * as THREE from 'three';
import { BATATA_RED, CARRAPETA_GOLD } from '../carrapeta.ts';
import { AURA_PULSE_RATE, carrapetaAuraLook, type CarrapetaAuraLook } from './carrapeta-aura-look.ts';
import { CARRAPETA_TOP_PROFILE, carrapetaTopPose, carrapetaTopShade } from './carrapeta-top.ts';
import { FLAME_GOLD_LAYER, FLAME_RED_LAYER, flameMesh, flameMotion, type FlameMotion } from './flame-look.ts';
import type { QualityProfile } from './quality.ts';

const BEAM_HEIGHT_UNITS = 140;
const AURA_RADIUS_UNITS = 30;
/** The red floor ring sits just outside the gold one (tuning values, units). */
const BATATA_RING_INNER_UNITS = 33;
const BATATA_RING_OUTER_UNITS = 37;
const TOP_SEGMENTS = 20;
/** A little gold of its own, so the top still reads where the scene is dark (tuning value). */
const TOP_EMISSIVE_INTENSITY = 0.25;

/** The tier columns this view reads: floor ring and beam, and whether the flame aura flickers. */
export type CarrapetaTier = Pick<QualityProfile, 'carrapetaAura' | 'carrapetaGlowPulse'>;

/** A mesh the holder wears: its fade is `material.opacity`, its size `scale`. */
type WornMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
type AuraRing = THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
type FlameLayer = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

interface CarrapetaEffects {
  readonly beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  readonly aura: AuraRing;
  /** Built the first time a Batata Quente shows with the floor ring on, so the calm game never allocates it. */
  redAura?: AuraRing;
}

interface BodyGlow {
  /** The flame shape, shared by the gold and the red layer. */
  readonly geometry: THREE.BufferGeometry;
  readonly gold: FlameLayer;
  /** Built the first time a Batata Quente shows the holder, so the calm game never allocates it. */
  red?: FlameLayer;
}

function auraRing(inner: number, outer: number, color: string): AuraRing {
  return new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 24).rotateX(-Math.PI / 2).translate(0, 2, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
  );
}

/** The flame's triangles as one geometry, with vertex shades that fade to nothing at the tips under additive blending. */
function flameGeometry(): THREE.BufferGeometry {
  const { positions, shades } = flameMesh();
  const colors = shades.flatMap((shade) => [shade, shade, shade]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** One flame layer in a colour. Additive and depth-free, so it glows over the body without sorting. */
function flameLayer(geometry: THREE.BufferGeometry, color: string): FlameLayer {
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
}

function buildEffects(): CarrapetaEffects {
  return {
    beam: new THREE.Mesh(
      new THREE.CylinderGeometry(9, 21, BEAM_HEIGHT_UNITS, 12, 1, true).translate(0, BEAM_HEIGHT_UNITS / 2, 0),
      new THREE.MeshBasicMaterial({ color: CARRAPETA_GOLD, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    ),
    aura: auraRing(AURA_RADIUS_UNITS - 7, AURA_RADIUS_UNITS, CARRAPETA_GOLD),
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

/** Parents a worn mesh to the holder and sets its fade and size. The caller takes it off when it is not worn. */
function wear(mesh: WornMesh, holder: THREE.Object3D, opacity: number, scale: number): void {
  if (mesh.parent !== holder) holder.add(mesh);
  mesh.material.opacity = opacity;
  mesh.scale.set(scale, 1, scale);
}

/** Parents a flame layer to the holder, with its fade and this frame's scale and turn. */
function wearFlame(layer: FlameLayer, holder: THREE.Object3D, opacity: number, motion: FlameMotion): void {
  if (layer.parent !== holder) holder.add(layer);
  layer.material.opacity = opacity;
  layer.scale.set(motion.sway, motion.rise, motion.sway);
  layer.rotation.y = motion.spin;
}

/**
 * The dropped Carrapeta: a spinning golden top over the floor, one opaque mesh drawn on every tier.
 *
 * The holder's flame aura is one shared shape drawn in gold, and in red during Batata Quente: two draw calls at most,
 * on every tier (cheap: no pass, no per-vertex work), so other players see who holds it. Only its flicker follows the
 * tier (`carrapetaGlowPulse`). The floor ring and the dropped beam follow `carrapetaAura`. One set of objects is shared
 * by all possible holders.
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
  /** Built on the first update with `carrapetaAura` on, so a tier without it never allocates them. */
  private fx?: CarrapetaEffects;
  /** Built on the first update with a holder, on every tier. */
  private glow?: BodyGlow;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.top.visible = false;
    scene.add(this.top);
  }

  /**
   * `tier` supplies carrapetaAura (floor ring and beam) and carrapetaGlowPulse (whether the flame aura flickers).
   * `frenzy` is Batata Quente: the holder then also gets the red ring and the red flame (see `carrapetaAuraLook`).
   * `holder` is the holder's avatar root, so the flame and the rings move, hide and die with the avatar.
   */
  update(state: CarrapetaSnapshot | null, holder: THREE.Object3D | undefined, elapsed: number, tier: CarrapetaTier, frenzy: boolean): void {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * AURA_PULSE_RATE);
    const dropped = state?.kind === 'dropped';
    this.top.visible = dropped;
    if (state?.kind === 'dropped') {
      const pose = carrapetaTopPose(elapsed);
      this.top.position.set(state.x, state.y + pose.lift, state.z);
      this.top.rotation.set(pose.tilt, pose.spin, 0);
    }

    const wearer = holder && state?.kind === 'held' ? holder : null;
    // A steady tier reads the look at time 0, which never changes from frame to frame.
    const flickerTime = tier.carrapetaGlowPulse ? elapsed : 0;
    const look = wearer ? carrapetaAuraLook(frenzy, flickerTime) : null;
    this.wearGlow(wearer, look, flickerTime);

    const fx = tier.carrapetaAura ? (this.fx ??= buildEffects()) : this.fx;
    if (!fx) return;
    if (state?.kind === 'dropped' && tier.carrapetaAura) {
      fx.beam.position.set(state.x, state.y, state.z);
      fx.beam.material.opacity = 0.35 + 0.25 * pulse;
      if (fx.beam.parent !== this.scene) this.scene.add(fx.beam);
    } else fx.beam.removeFromParent();

    const ringWearer = tier.carrapetaAura ? wearer : null;
    if (ringWearer && look) wear(fx.aura, ringWearer, look.gold.opacity, look.gold.scale);
    else fx.aura.removeFromParent();
    if (ringWearer && look?.red) {
      fx.redAura ??= auraRing(BATATA_RING_INNER_UNITS, BATATA_RING_OUTER_UNITS, BATATA_RED);
      wear(fx.redAura, ringWearer, look.red.opacity, look.red.scale);
    } else fx.redAura?.removeFromParent();
  }

  private wearGlow(holder: THREE.Object3D | null, look: CarrapetaAuraLook | null, flickerTime: number): void {
    if (!holder || !look) {
      this.glow?.gold.removeFromParent();
      this.glow?.red?.removeFromParent();
      return;
    }
    if (!this.glow) {
      const geometry = flameGeometry();
      this.glow = { geometry, gold: flameLayer(geometry, CARRAPETA_GOLD) };
    }
    const glow = this.glow;
    wearFlame(glow.gold, holder, look.glow.gold, flameMotion(flickerTime, FLAME_GOLD_LAYER));
    if (look.glow.red === null) glow.red?.removeFromParent();
    else {
      glow.red ??= flameLayer(glow.geometry, BATATA_RED);
      wearFlame(glow.red, holder, look.glow.red, flameMotion(flickerTime, FLAME_RED_LAYER));
    }
  }

  dispose(): void {
    const sharedFlame = this.glow?.geometry;
    const parts = [this.top, this.fx?.beam, this.fx?.aura, this.fx?.redAura, this.glow?.gold, this.glow?.red];
    for (const part of parts) {
      if (!part) continue;
      part.removeFromParent();
      // The gold and red flame layers share one geometry, which is disposed once below.
      if (part.geometry !== sharedFlame) part.geometry.dispose();
      part.material.dispose();
    }
    sharedFlame?.dispose();
    this.fx = undefined;
    this.glow = undefined;
  }
}
