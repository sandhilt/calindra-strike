import { DEAL_EXIT_RADIUS_UNITS, DEAL_NO_LANDING_RADIUS_UNITS, CTF_DELIVERY_RADIUS_UNITS, type DeliverySpot } from '@calindra-strike/shared';
import * as THREE from 'three';
import { objectiveLabelTexture } from './lunch-target.ts';

const COLOR = 0x64f5a4;
const BEAM_HEIGHT_UNITS = 132;
const RING_BAND_UNITS = 6;
const LABEL_HEIGHT_UNITS = 118;

export class DeliveryTargetView {
  readonly group = new THREE.Group();
  private readonly beam = new THREE.Mesh(
    new THREE.CylinderGeometry(12, 22, BEAM_HEIGHT_UNITS, 14, 1, true),
    new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.23, depthWrite: false, side: THREE.DoubleSide }),
  );
  private readonly ring = new THREE.Mesh(
    new THREE.RingGeometry(CTF_DELIVERY_RADIUS_UNITS - RING_BAND_UNITS, CTF_DELIVERY_RADIUS_UNITS, 48),
    new THREE.MeshBasicMaterial({ color: COLOR, transparent: true, opacity: 0.7, depthWrite: false }),
  );
  private readonly label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  private name?: string;
  private readonly caption: string;
  private readonly boundary?: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;

  constructor(kind: 'delivery' | 'deal' = 'delivery') {
    this.caption = kind === 'deal' ? 'ASSINE AQUI' : 'ENTREGUE AQUI';
    if (kind === 'deal') {
      this.ring.scale.setScalar(DEAL_EXIT_RADIUS_UNITS / CTF_DELIVERY_RADIUS_UNITS);
      this.boundary = new THREE.Mesh(
        new THREE.RingGeometry(DEAL_NO_LANDING_RADIUS_UNITS - RING_BAND_UNITS, DEAL_NO_LANDING_RADIUS_UNITS, 64),
        new THREE.MeshBasicMaterial({ color: 0xff6848, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false }),
      );
      this.boundary.rotation.x = -Math.PI / 2;
      this.group.add(this.boundary);
    }
    this.beam.position.y = BEAM_HEIGHT_UNITS / 2;
    this.ring.rotation.x = -Math.PI / 2;
    this.label.position.y = LABEL_HEIGHT_UNITS;
    this.label.scale.set(200, 50, 1);
    this.label.renderOrder = 10;
    this.group.add(this.beam, this.ring, this.label);
    this.group.visible = false;
  }

  update(spot: DeliverySpot | null, gliding = false): void {
    if (this.boundary) this.boundary.visible = gliding;
    this.group.visible = spot !== null;
    if (!spot) return;
    this.group.position.set(spot.x, spot.y + 1, spot.z);
    if (this.name === spot.name) return;
    this.name = spot.name;
    const material = this.label.material;
    material.map?.dispose();
    material.map = objectiveLabelTexture(spot.name, this.caption, '#baffda');
    material.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.boundary?.geometry.dispose();
    this.boundary?.material.dispose();
    this.beam.geometry.dispose();
    this.beam.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.label.material.map?.dispose();
    this.label.material.dispose();
  }
}
