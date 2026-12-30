import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DOG_FLOOR_UNITS, DOG_RETURN_UNITS, type DogView as Companion, type Vec3 } from '@calindra-strike/shared';
import { DogView } from './base-dog.ts';

// One per server slot, plus a waiting find. Each limb pair shares one instanced draw.
const CAPACITY = 64 + 1;
const BLEND_SECONDS = 0.065;

interface Track {
  position: THREE.Vector3;
  yaw: number;
}

/** Keep the caramel coat, collar, tag and twig of DogView in a single vertex-coloured body.
 * Legs and tail keep their original pivots so a pack costs the same four draws as one dog. */
function dogParts() {
  const dog = new DogView();
  dog.group.updateMatrixWorld(true);
  const body: THREE.BufferGeometry[] = [];
  const limbs = new Map<string, THREE.BufferGeometry>();
  dog.group.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const geo: THREE.BufferGeometry = part.geometry.clone();
    geo.deleteAttribute('uv');
    if (part.name.startsWith('dog-leg-') || part.name === 'dog-tail-mesh') {
      limbs.set(part.name, geo);
      return;
    }
    if (!geo.hasAttribute('color')) {
      const colors = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) part.material.color.toArray(colors, i);
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    body.push(geo.applyMatrix4(part.matrixWorld));
  });
  dog.dispose();
  const torso = mergeGeometries(body);
  for (const piece of body) piece.dispose();
  const front = limbs.get('dog-leg-fl-mesh');
  const back = limbs.get('dog-leg-bl-mesh');
  const tail = limbs.get('dog-tail-mesh');
  limbs.get('dog-leg-fr-mesh')?.dispose();
  limbs.get('dog-leg-br-mesh')?.dispose();
  if (!torso || !front || !back || !tail) throw new Error('Incomplete reward dog');
  return { torso, front, back, tail };
}

export class RewardDogs {
  private readonly tracks = new Map<number, Track>();
  private readonly body: THREE.InstancedMesh;
  private readonly front: THREE.InstancedMesh;
  private readonly back: THREE.InstancedMesh;
  private readonly tail: THREE.InstancedMesh;
  private readonly root = new THREE.Object3D();
  private readonly pivot = new THREE.Object3D();
  private readonly world = new THREE.Matrix4();

  constructor(parent: THREE.Group, material: THREE.Material) {
    const parts = dogParts();
    const batch = (name: string, geo: THREE.BufferGeometry, capacity: number) => {
      const mesh = new THREE.InstancedMesh(geo, material, capacity);
      mesh.name = 'reward-dog-' + name;
      mesh.frustumCulled = false;
      mesh.visible = false;
      parent.add(mesh);
      return mesh;
    };
    this.body = batch('body', parts.torso, CAPACITY);
    this.front = batch('front', parts.front, CAPACITY * 2);
    this.back = batch('back', parts.back, CAPACITY * 2);
    this.tail = batch('tail', parts.tail, CAPACITY);
  }

  update(dogs: readonly Companion[], waiting: Vec3 | undefined, dt: number, time: number, eye: Vec3, range: number): void {
    for (const id of this.tracks.keys()) {
      if (!dogs.some((dog) => dog.owner === id && dog.left > 0)) this.tracks.delete(id);
    }
    let count = 0;
    if (waiting) {
      // Face down the aisle with enough room for the tail against the back wall.
      const side = waiting.z > 0 ? -1 : 1;
      this.root.position.copy(waiting);
      this.root.position.z += side * 14;
      this.place(count++, this.root.position, side > 0 ? Math.PI : 0, time, 0);
    }
    const blend = 1 - Math.exp(-dt / BLEND_SECONDS);
    for (const { owner, at, left } of dogs) {
      if (left <= 0) continue;
      let track = this.tracks.get(owner);
      if (!track) {
        track = { position: new THREE.Vector3().copy(at), yaw: 0 };
        this.tracks.set(owner, track);
      }
      const p = track.position;
      const dx = at.x - p.x;
      const dz = at.z - p.z;
      const gap = Math.hypot(dx, dz);
      // A recalled dog changes floors in one tick. Never run it through the slab.
      const recalled = gap >= DOG_RETURN_UNITS || Math.abs(at.y - p.y) >= DOG_FLOOR_UNITS;
      if (recalled) p.copy(at);
      else p.lerp(at, blend);
      if (gap > 0.5) {
        const turn = Math.atan2(-dx, -dz) - track.yaw;
        track.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
      }
      if (p.distanceToSquared(eye) > range ** 2 || Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) > range) continue;
      const stride = !recalled && gap > 1 ? Math.sin((time + owner) * 15) : 0;
      this.place(count++, p, track.yaw, time + owner, stride);
    }
    for (const mesh of [this.body, this.front, this.back, this.tail]) {
      mesh.visible = count > 0;
      mesh.count = mesh === this.front || mesh === this.back ? count * 2 : count;
      if (count) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private place(index: number, at: Vec3, yaw: number, time: number, stride: number): void {
    this.root.position.copy(at);
    this.root.position.y += Math.abs(stride) * 2.4;
    this.root.rotation.y = yaw;
    this.root.updateMatrix();
    this.body.setMatrixAt(index, this.root.matrix);
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1;
      this.pivot.position.set(side * 5.6, 21, -10.5);
      this.pivot.rotation.set(-side * stride * 0.7, 0, 0);
      this.limb(this.front, index * 2 + i);
      this.pivot.position.set(side * 5.8, 22, 13.2);
      this.pivot.rotation.x *= -1;
      this.limb(this.back, index * 2 + i);
    }
    this.pivot.position.set(0, 30.2, 19.5);
    this.pivot.rotation.set(0.08, Math.sin(time * 10) * 0.42, 0);
    this.limb(this.tail, index);
  }

  private limb(mesh: THREE.InstancedMesh, index: number): void {
    this.pivot.updateMatrix();
    mesh.setMatrixAt(index, this.world.multiplyMatrices(this.root.matrix, this.pivot.matrix));
  }
}
