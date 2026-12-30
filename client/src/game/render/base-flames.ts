import * as THREE from 'three';
import { FLAME_FRAGMENT } from './burning-view.ts';

/** How fast the noise of a flame climbs, and how it is drawn: half width and height as shares of its size (tuning values). */
const RISE_UNITS_PER_SECOND = 78;
const HALF_WIDTH_SHARE = 0.72;
const HEIGHT_SHARE = 2.1;
/** The height is split in strips so that the sheet has a middle to bend. */
const STRIPS = 3;

/** A sheet stands on its base and turns around the vertical to face the eye. The size and place are in `instanceMatrix`. */
const SHEET_VERTEX = `
#include <fog_pars_vertex>
uniform float uTime;
uniform float uHeat;
varying vec2 vUv;
varying vec2 vFace;
varying vec4 vFire;

void main() {
  vec4 base = modelMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  float width = instanceMatrix[0][0];
  float height = instanceMatrix[1][1];
  vec2 eye = cameraPosition.xz - base.xz;
  vec2 front = eye / max(0.001, length(eye));
  vec3 p = base.xyz;
  p.xz += vec2(front.y, -front.x) * position.x * width;
  p.y += position.y * height;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  vUv = position.xy;
  // No face to keep clear, unlike the flames on a player.
  vFace = vec2(1000.0);
  vFire = vec4(mod(base.x * 0.137 + base.z * 0.271, 61.0), height, uHeat, uTime);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

function sheetGeometry(): THREE.BufferGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= STRIPS; i++) {
    vertices.push(-1, i / STRIPS, 0, 1, i / STRIPS, 0);
    const j = 2 * i;
    if (i < STRIPS) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  return geometry;
}

/** The flames of a burning thing or room, one draw call: the look of a burning player (`burning-view.ts`) on standing sheets. */
export class FireSheets {
  readonly mesh: THREE.InstancedMesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly capacity: number;
  private used = 0;

  constructor(name: string, capacity: number) {
    this.capacity = capacity;
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
        uRise: { value: RISE_UNITS_PER_SECOND }, uClearance: { value: 0 }, uTime: { value: 0 }, uHeat: { value: 1 },
      },
      vertexShader: SHEET_VERTEX,
      fragmentShader: FLAME_FRAGMENT,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.InstancedMesh(sheetGeometry(), this.material, capacity);
    this.mesh.name = name;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.hide();
  }

  begin(): void {
    this.used = 0;
  }

  /** Adds one flame with its foot at `(x, y, z)`. A flame over the capacity is left out. */
  add(x: number, y: number, z: number, size: number): void {
    if (this.used >= this.capacity) return;
    this.matrix.makeScale(size * HALF_WIDTH_SHARE, size * HEIGHT_SHARE, 1).setPosition(x, y, z);
    this.mesh.setMatrixAt(this.used++, this.matrix);
  }

  /** Shows the flames added since `begin`. `heat`, 0 to 1, is how solid they look. */
  end(seconds: number, heat = 1): void {
    this.mesh.count = this.used;
    this.mesh.visible = this.used > 0;
    if (this.used === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.material.uniforms.uTime.value = seconds;
    this.material.uniforms.uHeat.value = heat;
  }

  hide(): void {
    this.mesh.count = 0;
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
