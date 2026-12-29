import { LOOT_BAG_CAP, type LootSpot, type WeaponId } from '@calindra-strike/shared';
import * as THREE from 'three';
import { disposeMeshes } from './dispose-meshes.ts';
import { lootBobUnits, lootRingPulse, lootYaw } from './loot-motion.ts';
import { buildWeapon, SHARED_WEAPON_RESOURCES } from './weapons3d.ts';

const GUN_LENGTH_UNITS = 30; // tuning value, the dropped gun's length along its barrel
const POUCH_UNITS = { x: 12, y: 6, z: 26 }; // tuning value, the dark pouch the gun lies on
const STRAP_EXTRA_UNITS = 0.4; // the lime strap wraps the pouch with this much to spare
const RING_UNITS = { inner: 28, outer: 32 }; // tuning value, the floor ring marking a bag
const RING_LIFT_UNITS = 0.6; // keeps the ring above the floor so it never flickers
const LIME = '#a5fa00';

interface Slot {
  /** At the bag's floor point, turned by its yaw. */
  readonly root: THREE.Group;
  /** The pouch, strap and gun: the part that bobs. */
  readonly lift: THREE.Group;
  readonly ring: THREE.Mesh;
  /** The gun clone in the slot, and which weapon it is. */
  gun: THREE.Object3D | null;
  weapon: WeaponId | null;
  /** The bag this slot shows; its turn and its bob are fixed by it. */
  id: number;
}

/**
 * The loot bags of LMS and Gincana: a dark pouch on the floor with the dropped gun lying on it, and a soft lime ring (the map's accent on the Vulcão) that
 * reads in the dark. A pool of slots filled from each snapshot's `lb` rows (at most LOOT_BAG_CAP shown) and hidden when a
 * bag is gone. Shared geometry and materials are built once here; each gun is one cached model, cloned per slot so the
 * clones share its geometry. A few meshes per bag, so every graphics tier draws it: no QualityProfile column.
 */
export class LootView {
  readonly group = new THREE.Group();
  private readonly pouchGeometry = new THREE.BoxGeometry(POUCH_UNITS.x, POUCH_UNITS.y, POUCH_UNITS.z);
  private readonly strapGeometry = new THREE.BoxGeometry(POUCH_UNITS.x + STRAP_EXTRA_UNITS, 1.2, POUCH_UNITS.z + STRAP_EXTRA_UNITS);
  private readonly ringGeometry = new THREE.RingGeometry(RING_UNITS.inner, RING_UNITS.outer, 32);
  private readonly pouchMaterial = new THREE.MeshStandardMaterial({ color: '#262722', roughness: 0.85, metalness: 0.1 });
  private readonly strapMaterial: THREE.MeshStandardMaterial;
  private readonly ringMaterial: THREE.MeshBasicMaterial;
  /** One model per weapon, scaled and set on the floor, never in the scene itself. */
  private readonly guns = new Map<WeaponId, THREE.Group>();
  private readonly idle: Slot[] = [];
  private active = new Map<number, Slot>();

  /** `accent` is the map's `MapTheme.accent`: the strap and the ring take it, else the lime of the base maps. */
  constructor(accent?: string) {
    const paint = accent ?? LIME;
    this.strapMaterial = new THREE.MeshStandardMaterial({ color: paint, emissive: paint, emissiveIntensity: 0.4, roughness: 0.5 });
    this.ringMaterial = new THREE.MeshBasicMaterial({ color: paint, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
  }

  /** Shows exactly the bags in `spots`, at most LOOT_BAG_CAP of them; the rest are not drawn. */
  sync(spots: readonly LootSpot[]): void {
    const next = new Map<number, Slot>();
    for (const spot of spots) {
      if (next.size >= LOOT_BAG_CAP) break;
      const slot = this.active.get(spot.id) ?? this.acquire();
      next.set(spot.id, slot);
      this.place(slot, spot);
    }
    for (const [id, slot] of this.active) {
      if (next.has(id)) continue;
      slot.root.visible = false;
      this.idle.push(slot);
    }
    this.active = next;
  }

  /** Bobs the bags and pulses their rings. `elapsedS` is the client clock in seconds. */
  update(elapsedS: number): void {
    const pulse = lootRingPulse(elapsedS);
    this.ringMaterial.opacity = 0.2 + 0.3 * pulse;
    for (const slot of this.active.values()) {
      slot.lift.position.y = lootBobUnits(elapsedS, slot.id);
      slot.ring.scale.setScalar(1 + 0.08 * pulse);
    }
  }

  /** Removes every bag and frees what the view built. The view is not used after this. */
  dispose(): void {
    this.group.removeFromParent();
    disposeMeshes([...this.guns.values()], SHARED_WEAPON_RESOURCES);
    this.guns.clear();
    this.pouchGeometry.dispose();
    this.strapGeometry.dispose();
    this.ringGeometry.dispose();
    this.pouchMaterial.dispose();
    this.strapMaterial.dispose();
    this.ringMaterial.dispose();
    this.idle.length = 0;
    this.active.clear();
  }

  private acquire(): Slot {
    const reused = this.idle.pop();
    if (!reused) return this.createSlot();
    reused.root.visible = true;
    return reused;
  }

  private createSlot(): Slot {
    const root = new THREE.Group();
    const lift = new THREE.Group();
    const pouch = new THREE.Mesh(this.pouchGeometry, this.pouchMaterial);
    pouch.position.y = POUCH_UNITS.y / 2;
    const strap = new THREE.Mesh(this.strapGeometry, this.strapMaterial);
    strap.position.y = POUCH_UNITS.y / 2;
    lift.add(pouch, strap);
    const ring = new THREE.Mesh(this.ringGeometry, this.ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = RING_LIFT_UNITS;
    root.add(lift, ring);
    this.group.add(root);
    return { root, lift, ring, gun: null, weapon: null, id: 0 };
  }

  private place(slot: Slot, spot: LootSpot): void {
    slot.id = spot.id;
    slot.root.position.set(spot.x, spot.y, spot.z);
    slot.root.rotation.y = lootYaw(spot.id);
    if (slot.weapon === spot.w) return;
    if (slot.gun) slot.lift.remove(slot.gun);
    slot.gun = this.gunModel(spot.w).clone(true);
    slot.lift.add(slot.gun);
    slot.weapon = spot.w;
  }

  /** The gun as a bag shows it: scaled to GUN_LENGTH_UNITS, centred on the pouch, resting on its top. Built once per weapon. */
  private gunModel(w: WeaponId): THREE.Group {
    const cached = this.guns.get(w);
    if (cached) return cached;
    const holder = new THREE.Group();
    const model = buildWeapon(w).group;
    holder.add(model);
    const size = new THREE.Box3().setFromObject(holder).getSize(new THREE.Vector3());
    model.scale.setScalar(GUN_LENGTH_UNITS / Math.max(size.x, size.z, 1e-6));
    const fitted = new THREE.Box3().setFromObject(holder);
    const centre = fitted.getCenter(new THREE.Vector3());
    holder.position.set(-centre.x, POUCH_UNITS.y - fitted.min.y, -centre.z);
    this.guns.set(w, holder);
    return holder;
  }
}
