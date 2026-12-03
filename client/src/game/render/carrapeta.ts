import type { CarrapetaSnapshot } from '@calindra-strike/shared';
import * as THREE from 'three';
import { BATATA_RED, CARRAPETA_GOLD } from '../carrapeta.ts';
import { AURA_PULSE_RATE, carrapetaAuraLook, type CarrapetaAuraLook } from './carrapeta-aura-look.ts';
import { AVATAR_HEAD_WIDTH, AVATAR_HEAD_Y, AVATAR_TORSO_WIDTH } from './avatar-proportions.ts';
import { CARRAPETA_TOP_PROFILE, carrapetaTopPose, carrapetaTopShade } from './carrapeta-top.ts';
import type { QualityProfile } from './quality.ts';

const BEAM_HEIGHT_UNITS = 140;
const AURA_RADIUS_UNITS = 30;
/** The red floor ring sits just outside the gold one (tuning values, units). */
const BATATA_RING_INNER_UNITS = 33;
const BATATA_RING_OUTER_UNITS = 37;
/** The body haze: an open cylinder a little wider than the avatar and about its height (tuning values, units). */
const GLOW_RADIUS_UNITS = AVATAR_TORSO_WIDTH / 2 + 6;
const GLOW_HEIGHT_UNITS = AVATAR_HEAD_Y + AVATAR_HEAD_WIDTH / 2 + 4;
const GLOW_SEGMENTS = 16;
/** The red haze shell sits just outside the gold one (tuning value, units). */
const BATATA_GLOW_EXTRA_UNITS = 3;
const TOP_SEGMENTS = 20;
/** A little gold of its own, so the top still reads where the scene is dark (tuning value). */
const TOP_EMISSIVE_INTENSITY = 0.25;

/** The tier columns this view reads: floor ring and beam, and whether the body haze breathes. */
export type CarrapetaTier = Pick<QualityProfile, 'carrapetaAura' | 'carrapetaGlowPulse'>;

/** A mesh the holder wears: its fade is `material.opacity`, its size `scale`. */
type WornMesh = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
type AuraRing = THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
type GlowShell = THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;

interface CarrapetaEffects {
  readonly beam: THREE.Mesh<THREE.CylinderGeometry, THREE.MeshBasicMaterial>;
  readonly aura: AuraRing;
  /** Built the first time a Batata Quente shows with the floor ring on, so the calm game never allocates it. */
  redAura?: AuraRing;
}

interface BodyGlow {
  readonly gold: GlowShell;
  /** Built the first time a Batata Quente shows the holder, so the calm game never allocates it. */
  red?: GlowShell;
}

function auraRing(inner: number, outer: number, color: string): AuraRing {
  return new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 24).rotateX(-Math.PI / 2).translate(0, 2, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }),
  );
}

/** One open-ended additive cylinder from the feet to the top of the head. Faint, so it reads as a haze from any angle. */
function glowShell(radius: number, color: string): GlowShell {
  return new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, GLOW_HEIGHT_UNITS, GLOW_SEGMENTS, 1, true).translate(0, GLOW_HEIGHT_UNITS / 2, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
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

/**
 * The dropped Carrapeta: a spinning golden top over the floor, one opaque mesh drawn on every tier.
 *
 * The holder's body haze is one shell per colour, drawn on every tier (cheap: one draw call, no pass), so other
 * players see who holds it. Only its breathing follows the tier (`carrapetaGlowPulse`). The floor ring and the dropped
 * beam follow `carrapetaAura`. One set of objects is shared by all possible holders.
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
   * `tier` supplies carrapetaAura (floor ring and beam) and carrapetaGlowPulse (whether the body haze breathes).
   * `frenzy` is Batata Quente: the holder then also gets the red ring and the red haze (see `carrapetaAuraLook`).
   * `holder` is the holder's avatar root, so the shells move, hide and die with the avatar.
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
    // A steady tier reads the look at time 0, the mid values, which never change.
    const look = wearer ? carrapetaAuraLook(frenzy, tier.carrapetaGlowPulse ? elapsed : 0) : null;
    this.wearGlow(wearer, look);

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

  private wearGlow(holder: THREE.Object3D | null, look: CarrapetaAuraLook | null): void {
    if (!holder || !look) {
      this.glow?.gold.removeFromParent();
      this.glow?.red?.removeFromParent();
      return;
    }
    const glow = (this.glow ??= { gold: glowShell(GLOW_RADIUS_UNITS, CARRAPETA_GOLD) });
    wear(glow.gold, holder, look.glow.gold, 1);
    if (look.glow.red === null) glow.red?.removeFromParent();
    else {
      glow.red ??= glowShell(GLOW_RADIUS_UNITS + BATATA_GLOW_EXTRA_UNITS, BATATA_RED);
      wear(glow.red, holder, look.glow.red, 1);
    }
  }

  dispose(): void {
    const parts = [this.top, this.fx?.beam, this.fx?.aura, this.fx?.redAura, this.glow?.gold, this.glow?.red];
    for (const part of parts) {
      if (!part) continue;
      part.removeFromParent();
      part.geometry.dispose();
      part.material.dispose();
    }
    this.fx = undefined;
    this.glow = undefined;
  }
}
