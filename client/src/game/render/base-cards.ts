import * as THREE from 'three';
import type { CardId, CardItem, Vec3 } from '@calindra-strike/shared';
import { CARD_META } from '../base/texts.ts';

/** A card lying on the floor: small, flat, lifted a hair off the ground so it never z-fights the floor (units). */
const CARD_WIDTH_UNITS = 18;
const CARD_DEPTH_UNITS = 11;
/** The pale stripe across the card, which makes it read as an access card and not as a floor tile. */
const STRIPE_DEPTH_UNITS = 2.5;
const STRIPE_COLOUR = '#eef2f4';
const CARD_LIFT_UNITS = 1;
/** The glow is a second, larger flat card under the first, faintly lit: a plane, not a light. */
const GLOW_SCALE = 1.6;
const GLOW_OPACITY = 0.25;
/** A beam of the card's colour stands over it, so a card is seen from across a dark room (units, tuning values). */
const BEAM_HEIGHT_UNITS = 96;
const BEAM_WIDTH_UNITS = 9;
const BEAM_OPACITY = 0.3;

type Plane = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

interface CardMesh {
  readonly root: THREE.Group;
  readonly planes: readonly Plane[];
}

/**
 * The cards lying on the base's floor. A few flat planes per card kind, built the first time that kind lies on the
 * floor and then only moved or hidden. The beam is two crossed planes. No light and no shadow, so it costs the same on every tier.
 */
export class BaseCardsView {
  readonly group = new THREE.Group();
  private readonly cards = new Map<CardId, CardMesh>();

  /** Shows each card on the floor where it lies, and hides the kinds that are in someone's hand or not dealt. */
  sync(items: readonly CardItem[]): void {
    const lying = new Map<CardId, Vec3>();
    for (const item of items) {
      if (item.at) lying.set(item.card, item.at);
    }
    for (const [card, mesh] of this.cards) {
      if (!lying.has(card)) mesh.root.visible = false;
    }
    for (const [card, at] of lying) {
      const mesh = this.cards.get(card) ?? this.build(card);
      mesh.root.visible = true;
      mesh.root.position.set(at.x, at.y + CARD_LIFT_UNITS, at.z);
    }
  }

  dispose(): void {
    for (const { planes } of this.cards.values()) {
      for (const plane of planes) {
        plane.geometry.dispose();
        plane.material.dispose();
      }
    }
    this.cards.clear();
    this.group.clear();
  }

  private build(card: CardId): CardMesh {
    const colour = new THREE.Color(CARD_META[card].colour);
    const face: Plane = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_WIDTH_UNITS, CARD_DEPTH_UNITS),
      new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide }),
    );
    const glow: Plane = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_WIDTH_UNITS * GLOW_SCALE, CARD_DEPTH_UNITS * GLOW_SCALE),
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: GLOW_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    const stripe: Plane = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_WIDTH_UNITS, STRIPE_DEPTH_UNITS),
      new THREE.MeshBasicMaterial({ color: STRIPE_COLOUR, side: THREE.DoubleSide }),
    );
    const beams = [0, Math.PI / 2].map((turn): Plane => {
      const beam: Plane = new THREE.Mesh(
        new THREE.PlaneGeometry(BEAM_WIDTH_UNITS, BEAM_HEIGHT_UNITS),
        new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: BEAM_OPACITY, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
      );
      // The card's group lies on its back, so its z is the world's up.
      beam.rotation.set(Math.PI / 2, turn, 0);
      beam.position.z = BEAM_HEIGHT_UNITS / 2;
      return beam;
    });
    // Lying flat: the planes face up, the glow just below the card's face and the stripe just above it.
    const root = new THREE.Group();
    root.rotation.x = -Math.PI / 2;
    root.add(face, glow, stripe, ...beams);
    glow.position.z = -0.3;
    stripe.position.set(0, CARD_DEPTH_UNITS / 4, 0.3);
    this.group.add(root);
    const mesh: CardMesh = { root, planes: [face, glow, stripe, ...beams] };
    this.cards.set(card, mesh);
    return mesh;
  }
}
