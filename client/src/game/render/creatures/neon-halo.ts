import * as THREE from 'three';

/** How far the glow reaches from a light (units), and how strong it is at the light (tuning). */
const REACH_UNITS = 4;
const CORE_SHARE = 0.75;

/** Shells of light round a lamp, fading out with the distance, so they read as one soft glow. More shells, softer steps. */
const shellsOf = (count: number): { off: number; share: number }[] => Array.from({ length: count }, (_, k) => ({
  off: REACH_UNITS * ((k + 1) / count) ** 1.4,
  share: CORE_SHARE * (1 - k / count) ** 2,
}));

type Halo = THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

const cornerKey = (position: THREE.BufferAttribute, i: number): string =>
  [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(3)).join();

/** Directions out of each corner, averaged over the faces that meet there, so a shell of a box grows on every side. */
function outward(position: THREE.BufferAttribute, normal: THREE.BufferAttribute, corners: readonly number[]): Map<string, THREE.Vector3> {
  const out = new Map<string, THREE.Vector3>();
  for (const i of corners) {
    const key = cornerKey(position, i);
    out.set(key, (out.get(key) ?? new THREE.Vector3()).add(new THREE.Vector3().fromBufferAttribute(normal, i)));
  }
  for (const direction of out.values()) direction.normalize();
  return out;
}

/**
 * A glow round every light of a creature: shells on the same skeleton, one draw. A pixel takes the strongest shell over
 * it instead of their sum (MaxEquation), so lights packed together never burn out to white.
 */
function buildHalo(mesh: THREE.SkinnedMesh, shells: number): Halo {
  const source = mesh.geometry;
  const read = (name: string): THREE.BufferAttribute => {
    const attribute = source.getAttribute(name);
    if (!(attribute instanceof THREE.BufferAttribute)) throw new Error(`the halo needs a plain ${name} attribute`);
    return attribute;
  };
  const [position, normal, light, bones, weights] = ['position', 'normal', 'neon', 'skinIndex', 'skinWeight'].map(read);
  const index = source.getIndex();
  const isLit = (i: number): boolean => light.getX(i) + light.getY(i) + light.getZ(i) > 0;
  const corners = Array.from({ length: index ? index.count : position.count }, (_, k) => (index ? index.getX(k) : k)).filter(isLit);
  const directions = outward(position, normal, corners);
  const lit = [...new Set(corners)];
  const slot = new Map(lit.map((i, k) => [i, k]));
  const faces: number[] = [];
  const at: number[] = [], colour: number[] = [], bone: number[] = [], weight: number[] = [];
  for (const { off, share } of shellsOf(shells)) {
    const first = at.length / 3;
    for (const i of corners) faces.push(first + (slot.get(i) ?? 0));
    for (const i of lit) {
      const direction = directions.get(cornerKey(position, i)) ?? new THREE.Vector3();
      at.push(position.getX(i) + direction.x * off, position.getY(i) + direction.y * off, position.getZ(i) + direction.z * off);
      colour.push(light.getX(i) * share, light.getY(i) * share, light.getZ(i) * share);
      bone.push(bones.getX(i), bones.getY(i), bones.getZ(i), bones.getW(i));
      weight.push(weights.getX(i), weights.getY(i), weights.getZ(i), weights.getW(i));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bone, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  const halo: Halo = new THREE.SkinnedMesh(geometry, material);
  halo.name = 'creature-halo';
  halo.bind(mesh.skeleton, mesh.bindMatrix);
  halo.frustumCulled = false;
  halo.visible = false;
  return halo;
}

/** The glow of one creature: built only on the tiers that ask for shells. */
export class CreatureHalo {
  private readonly mesh: THREE.SkinnedMesh;
  private halo: Halo | null = null;
  private shells = 0;

  constructor(mesh: THREE.SkinnedMesh) {
    this.mesh = mesh;
  }

  /** Draws it with `shells` shells; 0 draws nothing and frees the buffers. */
  setShells(shells: number): void {
    if (shells === this.shells) return;
    this.shells = shells;
    if (this.halo) {
      this.halo.removeFromParent();
      this.halo.geometry.dispose();
      this.halo.material.dispose();
      this.halo = null;
    }
    if (shells === 0) return;
    this.halo = buildHalo(this.mesh, shells);
    this.mesh.parent?.add(this.halo);
  }

  /** Strength for a neon level (0 to 1): it breathes with the wave of the lights, one beat a second. */
  update(neon: number, beat: number): void {
    if (!this.halo) return;
    this.halo.visible = neon > 0;
    this.halo.material.color.setScalar(neon * (0.85 + 0.15 * Math.sin(beat)));
  }
}
