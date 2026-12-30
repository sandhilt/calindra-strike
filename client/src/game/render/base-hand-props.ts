import type { CardId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { CARD_META } from '../base/texts.ts';
import { cardFaceTexture } from './base-card-face.ts';

/** The card passes the reader in this long (s), from left to right in front of the gun (view units, tuning values). */
export const SWIPE_SECONDS = 0.6;
const CARD_WIDTH_UNITS = 4.4;
const CARD_HEIGHT_UNITS = 2.75;
const SWIPE_FROM_X_UNITS = -3;
const SWIPE_TRAVEL_UNITS = 5;
const SWIPE_Y_UNITS = -1.6;
const SWIPE_DIP_UNITS = 0.6;
const SWIPE_Z_UNITS = -11;
const SWIPE_ROLL_RAD = 0.12;
const SWIPE_TURN_RAD = 0.25;

type CardMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;

/**
 * What the viewer's free hand shows at the base, under the first-person camera: the card swiped at a door. Built the
 * first time it is needed and drawn over the gun.
 */
export class BaseHandProps {
  readonly group = new THREE.Group();
  private readonly cards = new Map<CardId, CardMesh>();
  private swipe: { readonly card: CardMesh; seconds: number } | null = null;

  constructor() {
    this.group.name = 'base-hand-props';
  }

  /** Starts a swipe of `card`; one still running gives way to it. */
  swipeCard(card: CardId): void {
    this.endSwipe();
    const mesh = this.cards.get(card) ?? this.buildCard(card);
    mesh.visible = true;
    this.swipe = { card: mesh, seconds: 0 };
    this.poseSwipe();
  }

  update(dt: number): void {
    if (!this.swipe) return;
    this.swipe.seconds += dt;
    if (this.swipe.seconds >= SWIPE_SECONDS) this.endSwipe();
    else this.poseSwipe();
  }

  /** Puts everything away: the viewer died, or watches somebody else. */
  clear(): void {
    this.endSwipe();
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const { geometry, material } of this.cards.values()) {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    }
    this.cards.clear();
    this.group.clear();
    this.swipe = null;
  }

  private poseSwipe(): void {
    if (!this.swipe) return;
    const share = this.swipe.seconds / SWIPE_SECONDS;
    const { card } = this.swipe;
    card.position.set(SWIPE_FROM_X_UNITS + share * SWIPE_TRAVEL_UNITS, SWIPE_Y_UNITS - Math.sin(share * Math.PI) * SWIPE_DIP_UNITS, SWIPE_Z_UNITS);
    card.rotation.z = SWIPE_ROLL_RAD - share * SWIPE_TURN_RAD;
  }

  private endSwipe(): void {
    if (this.swipe) this.swipe.card.visible = false;
    this.swipe = null;
  }

  private buildCard(card: CardId): CardMesh {
    const map = cardFaceTexture(card);
    const mesh: CardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_WIDTH_UNITS, CARD_HEIGHT_UNITS),
      new THREE.MeshBasicMaterial({ ...(map ? { map } : { color: CARD_META[card].colour }), depthTest: false, transparent: true }),
    );
    mesh.name = `hand-card-${card}`;
    mesh.renderOrder = 12;
    this.cards.set(card, mesh);
    this.group.add(mesh);
    return mesh;
  }
}
