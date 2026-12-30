import * as THREE from 'three';
import type { BodyHazard } from '@calindra-strike/shared';

/**
 * The look a hazard leaves on a figure: an ice block round a frozen zombie, and a tremble while a shock holds a zombie or a
 * soldier. The server decides who is frozen, stunned or slowed. This only draws it, on the figure's own root.
 */

/** A shocked figure's tilt: how fast it swings (radians per second) and how far (radians), from the preview (tuning values). */
const SHOCK_SWING_RATE = 70;
const SHOCK_SWING_RAD = 0.09;

/** The ice block's size and centre above the floor, in units: a block that holds a standing zombie (preview 40 by 82). */
const ICE_WIDTH = 40;
const ICE_HEIGHT = 82;
const ICE_CENTRE_Y = 41;

/** One figure's hazard look. The ice block is built the first time the figure is frozen and kept after that, hidden. */
export class HazardBodyLook {
  private ice: THREE.Mesh | null = null;
  private readonly root: THREE.Object3D;

  constructor(root: THREE.Object3D) {
    this.root = root;
  }

  /** One frame: `body` is the figure's hazard row, or undefined when no hazard holds it; `seconds` and `phase` time the tremble. */
  update(body: BodyHazard | undefined, seconds: number, phase: number): void {
    const frozen = body !== undefined && body.ice > 0;
    const shocked = body !== undefined && (body.stun > 0 || body.slow > 0);
    this.root.rotation.z = shocked ? Math.sin(seconds * SHOCK_SWING_RATE + phase) * SHOCK_SWING_RAD : 0;
    if (frozen) this.showIce();
    if (this.ice) this.ice.visible = frozen;
  }

  dispose(): void {
    if (!this.ice) return;
    this.root.remove(this.ice);
    this.ice.geometry.dispose();
    (this.ice.material as THREE.Material).dispose();
    this.ice = null;
  }

  private showIce(): void {
    if (this.ice) return;
    const material = new THREE.MeshStandardMaterial({ color: '#bfeaff', roughness: 0.1, transparent: true, opacity: 0.45 });
    this.ice = new THREE.Mesh(new THREE.BoxGeometry(ICE_WIDTH, ICE_HEIGHT, ICE_WIDTH), material);
    this.ice.position.set(0, ICE_CENTRE_Y, 0);
    this.root.add(this.ice);
  }
}
