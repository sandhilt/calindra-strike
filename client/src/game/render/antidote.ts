import { ANTIDOTE_CABINET, type AntidotePoint } from '@calindra-strike/shared';
import * as THREE from 'three';

/** Colours of a cabinet: steel body, white door, the green cross and the lamp that says a dose is in. */
const BODY_COLOR = 0x39434f;
const DOOR_COLOR = 0xe8efe9;
const CROSS_COLOR = 0x2fd16a;
const EMPTY_COLOR = 0x5e3a3a;
/** The lamp's glow, bright while a dose waits and dull while the next one is mixed. */
const READY_GLOW = 1.1;
const EMPTY_GLOW = 0.12;
/** Thickness of the door and the depth the cross stands off it, so no two faces share a plane (units). */
const DOOR_UNITS = 2;
const RELIEF_UNITS = 0.6;

interface Cabinet {
  readonly door: THREE.MeshStandardMaterial;
  readonly cross: THREE.MeshStandardMaterial;
  readonly lamp: THREE.MeshStandardMaterial;
  ready: boolean;
}

function box(w: number, h: number, d: number, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/**
 * The antidote cabinets of zombie process: a wall box with a green cross whose lamp burns while it holds a dose and
 * goes dull while it mixes the next. A handful of boxes per cabinet, so every graphics tier draws them.
 */
export class AntidoteView {
  readonly group = new THREE.Group();
  private readonly cabinets: Cabinet[];
  private readonly bodyMaterial = new THREE.MeshStandardMaterial({ color: BODY_COLOR, roughness: 0.6, metalness: 0.3 });

  constructor(points: readonly (AntidotePoint & { yaw: number })[]) {
    const { width, height, depth, bottom } = ANTIDOTE_CABINET;
    this.cabinets = points.map((point) => {
      const door = new THREE.MeshStandardMaterial({ color: DOOR_COLOR, roughness: 0.45 });
      const cross = new THREE.MeshStandardMaterial({ color: CROSS_COLOR, emissive: CROSS_COLOR, emissiveIntensity: 0.3, roughness: 0.4 });
      const lamp = new THREE.MeshStandardMaterial({ color: CROSS_COLOR, emissive: CROSS_COLOR, emissiveIntensity: READY_GLOW, roughness: 0.3 });
      const pivot = new THREE.Group();
      pivot.position.set(point.x, point.y, point.z);
      pivot.rotation.y = point.yaw;
      // Local -z is the way the doors face, so the body hangs behind them, against the wall.
      const mid = bottom + height / 2;
      pivot.add(
        box(width, height, depth - DOOR_UNITS, this.bodyMaterial, 0, mid, DOOR_UNITS / 2),
        box(width - 4, height - 4, DOOR_UNITS, door, 0, mid, -depth / 2 + DOOR_UNITS / 2),
        box(width * 0.44, 5, RELIEF_UNITS, cross, 0, mid, -depth / 2 - RELIEF_UNITS / 2),
        box(5, height * 0.3, RELIEF_UNITS, cross, 0, mid, -depth / 2 - RELIEF_UNITS / 2),
        box(width - 10, 3, RELIEF_UNITS, lamp, 0, bottom + height - 7, -depth / 2 - RELIEF_UNITS / 2),
      );
      this.group.add(pivot);
      return { door, cross, lamp, ready: true };
    });
  }

  /** `ready[i]` says whether cabinet `i` holds a dose now. */
  update(ready: readonly boolean[]): void {
    this.cabinets.forEach((cabinet, i) => {
      const has = ready[i] ?? true;
      if (has === cabinet.ready) return;
      cabinet.ready = has;
      cabinet.lamp.color.setHex(has ? CROSS_COLOR : EMPTY_COLOR);
      cabinet.lamp.emissive.setHex(has ? CROSS_COLOR : EMPTY_COLOR);
      cabinet.lamp.emissiveIntensity = has ? READY_GLOW : EMPTY_GLOW;
      cabinet.cross.emissiveIntensity = has ? 0.3 : 0.05;
    });
  }

  dispose(): void {
    this.group.removeFromParent();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.bodyMaterial.dispose();
    for (const cabinet of this.cabinets) {
      cabinet.door.dispose();
      cabinet.cross.dispose();
      cabinet.lamp.dispose();
    }
  }
}
