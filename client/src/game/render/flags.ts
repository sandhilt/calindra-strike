import { CTF_RETURN_TICKS, TICK_MS, type FlagBase, type TeamPair } from '@calindra-strike/shared';
import * as THREE from 'three';
import type { FlagView } from '../flags.ts';
import { AVATAR_TORSO_DEPTH } from './avatar-proportions.ts';
import { Parts, newPropMaterial } from './prop-parts.ts';
import { trackerLedOn } from './tracker-led.ts';

const BASE_RADIUS_UNITS = 55;
const BASE_LIFT_UNITS = 1;
/** Where the backpack rests on its stand, waist to chest of a standing player (tuning value, units). */
export const STAND_TOP_UNITS = 46;
const STAND_FOOT_RADIUS_UNITS = 14;
const STAND_POST_UNITS = 3;
const STAND_CRADLE_WIDTH_UNITS = 28;
const STAND_CRADLE_DEPTH_UNITS = 10;
const STAND_LIP_UNITS = 5;
// The avatar's back faces local +Z. Clear the vest and keep the bag above the hips.
const BACK_OFFSET_UNITS = 19;
const HIP_CLEARANCE_UNITS = 2;

const TRACKER_LED_OFF = 0x430911;
const TRACKER_LED_ON = 0xff2535;

function buildBackpack(color: string) {
  const fabric = 0x222b36;
  const webbing = 0x3a4653;
  const hardware = 0x8796a1;
  const tracker = { x: 7, y: 20.3, z: 7.1 };
  // Model dimensions and offsets are in local units.
  const shell = new Parts()
    .prism([[-9, 0], [9, 0], [11, 3], [11, 18], [8, 21], [-8, 21], [-11, 18], [-11, 3]], 12,
      0xffffff, { x: 0, y: 0, z: 0 })
    .prism([[-11.25, 0], [11.25, 0], [11.25, 2], [8, 5], [-8, 5], [-11.25, 2]], 13,
      0xffffff, { x: 0, y: 17, z: 0 });
  const details = new Parts()
    .box(17, 0.8, 0.6, fabric, { x: 0, y: 17.1, z: 6.7 }) // Lid zipper.
    .box(12, 1.6, 0.5, 0xd8e4e6, { x: 0, y: 4, z: 6.2 }) // Reflective strip.
    .box(7, 5, 0.5, 0xf4efe2, { x: -1, y: 11, z: 6.2 }) // Shipping label.
    .box(4.9, 0.45, 0.12, fabric, { x: -1.3, y: 12.5, z: 6.5 })
    .box(3.8, 4.6, 2.8, fabric, tracker)
    .box(2.7, 0.7, 0.25, hardware, { x: tracker.x, y: 21.4, z: 8.6 })
    .cylinder(0.42, 0.55, 2.4, 8, fabric, { x: 8, y: 23.5, z: 7 })
    // Things packed in the open lid: the laptop leans up out of it, the phone and the earbud case stand in front.
    .box(15, 8, 1.6, 0xadbcca, { x: -0.5, y: 25.5, z: 0.5, rot: [-0.16, 0, 0] }) // Laptop lid.
    .box(13, 1, 0.2, 0x344353, { x: -0.5, y: 28.4, z: 0.9 }) // Laptop hinge strip.
    .box(5, 6, 1.4, 0x101720, { x: 4, y: 24, z: 2.4, rot: [0, 0, -0.17] }) // Phone.
    .box(3.8, 4.4, 0.2, 0x72bbd0, { x: 4, y: 24, z: 3.12, rot: [0, 0, -0.17] }) // Phone screen.
    .box(4.5, 2.4, 3, 0xe1e9ed, { x: -4.5, y: 23, z: 3.2 }) // Earbud case.
    // The carry handle has an open grip and anchors on the body side.
    .box(6.5, 1.1, 2, fabric, { x: 0, y: 24.6, z: -4.8 });

  for (const side of [-1, 1]) {
    details
      .box(3.3, 12, 2.1, fabric, { x: side * 5.8, y: 14, z: -6.5, rot: [0, 0, side * 0.14] })
      .box(1.8, 6, 1.5, webbing, { x: side * 6.5, y: 6.5, z: -6.1 })
      .box(1.1, 3.2, 2, fabric, { x: side * 3.2, y: 23.3, z: -4.8 })
      .box(3.1, 9.6, 7, fabric, { x: side * 11, y: 8, z: 0 })
      .box(3.3, 0.85, 7.2, webbing, { x: side * 11, y: 12.8, z: 0 })
      .box(0.8, 14, 0.8, webbing, { x: side * 10.1, y: 10, z: 6 })
      .box(2.25, 14, 0.55, fabric, { x: side * 6.4, y: 10, z: 6.45 })
      .box(3.1, 2.75, 0.9, hardware, { x: side * 6.4, y: 10, z: 6.9 })
      .box(1.6, 0.95, 0.2, fabric, { x: side * 6.4, y: 10, z: 7.4 })
      .box(0.7, 2.2, 0.55, hardware, { x: side * 2.8, y: 16.15, z: 6.75, rot: [0, 0, side * 0.24] });
  }
  details
    .cylinder(2.1, 2.15, 6.8, 10, 0xa8bbbe, { x: -11, y: 13, z: 0 })
    .cylinder(1.1, 1.1, 1.3, 8, hardware, { x: -11, y: 16.8, z: 0 });
  for (const [x, width] of [[-3.6, 0.4], [-2.8, 0.28], [-2.1, 0.48], [-1.2, 0.25], [-0.6, 0.4], [0.18, 0.25], [0.9, 0.45], [1.7, 0.3]]) {
    details.box(width, 1.9, 0.12, fabric, { x, y: 10.1, z: 6.5 });
  }

  const backpack = new THREE.Group();
  const parts = [
    { geometry: shell.merge(), material: new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.2 }) },
    { geometry: details.merge(), material: newPropMaterial() },
  ];
  for (const { geometry, material } of parts) {
    if (geometry) backpack.add(new THREE.Mesh(geometry, material));
    else material.dispose();
  }
  // A single unlit lens runs on every graphics tier without lights or extra passes.
  const trackerLed = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.9, 0.35),
    new THREE.MeshBasicMaterial({ color: TRACKER_LED_OFF, toneMapped: false }));
  trackerLed.position.set(tracker.x, 19.8, 8.6);
  backpack.add(trackerLed);
  return { backpack, trackerLed };
}

class BackpackHarness extends THREE.Mesh {
  override copy(source: THREE.Object3D, recursive?: boolean): this {
    super.copy(source, recursive);
    // Avatar.corpse clones the torso before the flag snapshot drops the bag.
    this.visible = false;
    return this;
  }
}

function buildHarness(color: string): BackpackHarness {
  // The straps are the bag's own colour, so from the front they read as the backpack worn, not as part of the vest.
  const fabric = new THREE.Color(color).getHex();
  const trim = 0xd9e2e8;
  // These coordinates are in avatar torso units. The vest trim sticks out 2.5 units past the torso.
  const chestZ = -AVATAR_TORSO_DEPTH / 2 - 2.5;
  const shoulderX = 6.4;
  const buckleY = 12;
  const shoulderProfile = [
    [chestZ - 1.7, 7], [chestZ - 1.7, 21.5], [chestZ + 1.5, 25.8],
    [4, 25.8], [BACK_OFFSET_UNITS - 5, 22], [BACK_OFFSET_UNITS - 5, 20],
    [3.6, 24.3], [chestZ + 2.2, 24.3], [chestZ, 21], [chestZ, 7],
  ] as const;
  const parts = new Parts()
    .box(2 * shoulderX, 1.05, 0.8, fabric, { x: 0, y: buckleY, z: chestZ - 1.9 })
    .box(3.3, 1.9, 1.1, 0x8796a1, { x: 0, y: buckleY, z: chestZ - 2.5 })
    .box(1.3, 0.65, 0.3, fabric, { x: 0, y: buckleY, z: chestZ - 3.1 });
  for (const side of [-1, 1]) {
    const x = side * shoulderX;
    parts
      .prism(shoulderProfile, 3.2, fabric, { x, y: 0, z: 0, rot: [0, -Math.PI / 2, 0] })
      .box(1.1, 12.5, 0.35, trim, { x, y: 14.25, z: chestZ - 1.75 })
      .box(1.1, 11.8, 0.35, trim, { x, y: 25.85, z: -2.2 });
  }
  const harness = new BackpackHarness(parts.merge() ?? new THREE.BufferGeometry(), newPropMaterial());
  harness.name = 'backpack-harness';
  return harness;
}

/** A code-drawn backpack stand in the team colour: a foot, a post and a cradle the backpack rests on. Local origin is the ground. */
export function buildStand(color: string): THREE.BufferGeometry | null {
  const trim = new THREE.Color(color).getHex();
  const metal = 0x2b3440;
  const cradleY = STAND_TOP_UNITS - 1.5;
  const lipY = STAND_TOP_UNITS + STAND_LIP_UNITS / 2 - 1.5;
  const geometry = new Parts()
    .cylinder(STAND_FOOT_RADIUS_UNITS, STAND_FOOT_RADIUS_UNITS, 3, 16, metal, { x: 0, y: 1.5, z: 0 })
    .box(STAND_POST_UNITS, STAND_TOP_UNITS - 4, STAND_POST_UNITS, metal, { x: 0, y: (STAND_TOP_UNITS + 3) / 2, z: 0 })
    .box(STAND_CRADLE_WIDTH_UNITS, 3, STAND_CRADLE_DEPTH_UNITS, trim, { x: 0, y: cradleY, z: 0 })
    .box(2, STAND_LIP_UNITS, STAND_CRADLE_DEPTH_UNITS, trim, { x: -STAND_CRADLE_WIDTH_UNITS / 2, y: lipY, z: 0 })
    .box(2, STAND_LIP_UNITS, STAND_CRADLE_DEPTH_UNITS, trim, { x: STAND_CRADLE_WIDTH_UNITS / 2, y: lipY, z: 0 })
    .merge();
  return geometry;
}

/** Whether backpacks painted with `colors` still show the match's sides: a new pair of realms repaints them. */
export function paintsSides(colors: readonly string[], teams: TeamPair): boolean {
  return teams.every((side, team) => colors[team] === side.color);
}

export class FlagsView {
  readonly group = new THREE.Group();
  private readonly items;
  private readonly worldPosition = new THREE.Vector3();

  /** Each side's paint, as the match's realms give it (team 0 first). A new pair of realms needs a new view. */
  readonly colors: readonly [string, string];

  constructor(bases: readonly FlagBase[], teams: TeamPair) {
    this.colors = [teams[0].color, teams[1].color];
    this.items = bases.map((base, team) => {
      const color = this.colors[team];
      const { backpack, trackerLed } = buildBackpack(color);
      const harness = buildHarness(color);
      const stand = new THREE.Mesh(buildStand(color) ?? new THREE.BufferGeometry(), newPropMaterial());
      stand.position.set(base.x, base.y, base.z);
      const marker = new THREE.Mesh(new THREE.RingGeometry(BASE_RADIUS_UNITS - 5, BASE_RADIUS_UNITS, 40), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.7, depthWrite: false }));
      marker.rotation.x = -Math.PI / 2;
      marker.position.set(base.x, base.y + BASE_LIFT_UNITS, base.z);
      const countdown = marker.clone();
      countdown.geometry = marker.geometry.clone();
      countdown.material = marker.material.clone();
      this.group.add(backpack, marker, countdown, stand);
      return { backpack, trackerLed, harness, marker, countdown };
    });
    this.group.visible = false;
  }

  update(flags: readonly FlagView[], now: number, carrierBack: (id: number) => THREE.Object3D | undefined, express = false): void {
    this.group.visible = flags.length > 0;
    const ledColor = trackerLedOn(now, express) ? TRACKER_LED_ON : TRACKER_LED_OFF;
    this.items.forEach((item, team) => {
      const view = flags.find(f => f.team === team);
      const back = view?.state === 'carried' ? carrierBack(view.carrier) : undefined;
      const parent = back ?? this.group;
      if (item.backpack.parent !== parent) parent.add(item.backpack);
      if (item.harness.parent !== (back ?? null)) {
        if (back) back.add(item.harness);
        else item.harness.removeFromParent();
      }
      item.backpack.visible = !!view && (view.state !== 'carried' || !!back);
      item.marker.visible = !!view;
      item.countdown.visible = view?.state === 'dropped';
      if (!view) return;
      item.trackerLed.material.color.setHex(ledColor);
      if (back) item.backpack.position.set(0, HIP_CLEARANCE_UNITS, BACK_OFFSET_UNITS);
      else if (view.state === 'home') item.backpack.position.set(view.x, view.y + STAND_TOP_UNITS, view.z);
      else item.backpack.position.set(view.x, view.y, view.z);
      if (view.state === 'dropped') {
        const remaining = THREE.MathUtils.clamp((view.returnAt - now) / (CTF_RETURN_TICKS * TICK_MS), 0, 1);
        item.countdown.position.set(view.x, view.y + BASE_LIFT_UNITS, view.z);
        item.countdown.scale.setScalar(remaining);
        item.countdown.material.opacity = remaining;
      }
    });
  }

  position(team: number): THREE.Vector3 | undefined {
    return this.items[team]?.backpack.getWorldPosition(this.worldPosition);
  }

  dispose(): void {
    for (const { backpack, harness } of this.items) this.group.add(backpack, harness);
    this.group.removeFromParent();
    this.group.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        if (object.material instanceof THREE.Material) object.material.dispose();
      }
    });
  }
}
