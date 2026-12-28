import type { WeatherMix } from '@calindra-strike/shared';
import * as THREE from 'three';
import { BLIZZARD_SNOW, CROWN_SECONDS, HitPool, hitPoolSize, hitRandom, hitSpot, isPuddle, PUDDLE_HIT_SECONDS, PUFF_SECONDS, RAIN_HIT_SECONDS, RAIN_HITS_PER_SECOND, RAIN_POOL, ringFade, ringOpen, SNOW_POOL, SNOW_REST_SECONDS, SNOW_RESTS_PER_SECOND } from './ground-hits.ts';
import { surfaceHeight, type RainReach } from './rain-wet.ts';

// Tuning values of the look: units across a full ring and a rest, and the peak light of each (kept far below a muzzle flash).
// A ring is drawn at up to 420 units, so it stays wide enough to read at 100 to 250 units.
const RING_UNITS = 3.2;
const REST_UNITS = 0.6;
const CROWN_SCALE = 0.6;
const PUDDLE_SCALE = 1.5;
const RAIN_PEAK = 0.5;
const SNOW_PEAK = 0.35;
/** How much a ring stretches along the wind at full wind. */
const LEAN = 0.35;
/** A frame never spawns more than this many seconds of hits, so a long pause does not burst. */
const MAX_STEP_SECONDS = 0.1;
/** Lifted off the surface so the depth buffer keeps a ring above the floor it sits on at a distance. */
const LIFT = 0.2;

const VERTEX = /* glsl */ `
attribute float alpha;
varying float vAlpha;
void main() {
  vAlpha = alpha;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
uniform vec3 tint;
varying float vAlpha;
void main() {
  gl_FragColor = vec4(tint, vAlpha);
}
`;

/** One instanced draw call of flat discs or rings, each with its own alpha, over a fixed pool. */
function layer(geometry: THREE.BufferGeometry, pool: HitPool, tint: THREE.ColorRepresentation, blending: THREE.Blending): { mesh: THREE.InstancedMesh; alpha: THREE.InstancedBufferAttribute } {
  const instanced = new THREE.InstancedBufferGeometry();
  instanced.setIndex(geometry.getIndex());
  instanced.setAttribute('position', geometry.getAttribute('position'));
  const alpha = new THREE.InstancedBufferAttribute(new Float32Array(pool.size), 1).setUsage(THREE.DynamicDrawUsage);
  instanced.setAttribute('alpha', alpha);
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(tint) } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthWrite: false, blending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  });
  const mesh = new THREE.InstancedMesh(instanced, material, pool.size);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return { mesh, alpha };
}

/**
 * Rain splashes where it lands and snow comes to rest on the surface the sky sees: a thin ring and a crown of drops
 * (a puddle rings wider and longer), and a flake's soft disc with a puff in a nevasca. Each kind is one instanced draw call
 * over a fixed pool in front of the camera, and nothing allocates per frame. A layer with no hit alive and no weather
 * falling is hidden and costs nothing. Built on the tiers with `groundHits`; low has half the pool.
 */
export class GroundHitsView {
  readonly root = new THREE.Group();
  private readonly rainHits: HitPool;
  private readonly snowRests: HitPool;
  private readonly rain: { mesh: THREE.InstancedMesh; alpha: THREE.InstancedBufferAttribute };
  private readonly snow: { mesh: THREE.InstancedMesh; alpha: THREE.InstancedBufferAttribute };
  private readonly random = hitRandom();
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  private readonly upright = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly spotAt = { x: 0, z: 0 };
  /** The crown's life as the pool stores it (32 bit), which tells a crown from a ring. */
  private readonly crownLife = Math.fround(CROWN_SECONDS);
  private rainCarry = 0;
  private snowCarry = 0;
  private rainBusy = false;
  private snowBusy = false;

  constructor(private readonly reach: RainReach, private readonly share: number) {
    this.rainHits = new HitPool(hitPoolSize(RAIN_POOL, share));
    this.snowRests = new HitPool(hitPoolSize(SNOW_POOL, share));
    this.rain = layer(new THREE.RingGeometry(0.8, 1, 28), this.rainHits, '#b8c8e0', THREE.AdditiveBlending);
    this.snow = layer(new THREE.CircleGeometry(1, 16), this.snowRests, '#ffffff', THREE.NormalBlending);
    this.root.add(this.rain.mesh, this.snow.mesh);
  }

  /**
   * `soaked` (0..1) is how wet the open ground is: soaked ground holds puddles that hits ring in. `forward` is the camera's
   * horizontal look direction, which the hits fall in front of.
   */
  update(dt: number, camera: { x: number; z: number }, weather: Pick<WeatherMix, 'rain' | 'snow'>, wind: number, soaked: number, forward: { x: number; z: number } = { x: 0, z: -1 }): void {
    const step = Math.min(dt, MAX_STEP_SECONDS);
    this.rainCarry += RAIN_HITS_PER_SECOND * this.share * Math.min(1, Math.max(0, weather.rain)) * step;
    while (this.rainCarry >= 1) {
      this.rainCarry -= 1;
      this.dropRain(camera, forward, soaked);
    }
    this.snowCarry += SNOW_RESTS_PER_SECOND * this.share * Math.min(1, Math.max(0, weather.snow)) * step;
    while (this.snowCarry >= 1) {
      this.snowCarry -= 1;
      this.restSnow(camera, forward, weather.snow >= BLIZZARD_SNOW);
    }
    // The crown stands up and faces the camera: the floor hides its lower half, so an arc of water jumps where the drop lands.
    this.upright.setFromAxisAngle(this.up, Math.atan2(forward.x, forward.z));
    const rainBusy = this.rainHits.step(step) > 0 || weather.rain > 0;
    this.draw(this.rain, this.rainHits, RAIN_PEAK, wind, true, rainBusy, this.rainBusy);
    this.rainBusy = rainBusy;
    const snowBusy = this.snowRests.step(step) > 0 || weather.snow > 0;
    this.draw(this.snow, this.snowRests, SNOW_PEAK, 0, false, snowBusy, this.snowBusy);
    this.snowBusy = snowBusy;
  }

  /** A busy layer writes its hits; one that has just gone quiet writes once more to clear its last hits, then stops drawing. */
  private draw(layer: { mesh: THREE.InstancedMesh; alpha: THREE.InstancedBufferAttribute }, pool: HitPool, peak: number, wind: number, isRain: boolean, busy: boolean, wasBusy: boolean): void {
    if (busy || wasBusy) this.write(layer, pool, peak, wind, isRain);
    layer.mesh.visible = busy;
  }

  private dropRain(camera: { x: number; z: number }, forward: { x: number; z: number }, soaked: number): void {
    hitSpot(camera, forward, this.random(), this.random(), this.spotAt);
    const { x, z } = this.spotAt;
    const y = surfaceHeight(this.reach, x, z);
    const puddle = isPuddle(soaked, y);
    this.rainHits.emit(x, y, z, puddle ? PUDDLE_HIT_SECONDS : RAIN_HIT_SECONDS, puddle ? PUDDLE_SCALE : 1);
    this.rainHits.emit(x, y, z, CROWN_SECONDS, CROWN_SCALE);
  }

  private restSnow(camera: { x: number; z: number }, forward: { x: number; z: number }, blizzard: boolean): void {
    hitSpot(camera, forward, this.random(), this.random(), this.spotAt);
    const { x, z } = this.spotAt;
    const y = surfaceHeight(this.reach, x, z);
    this.snowRests.emit(x, y, z, SNOW_REST_SECONDS, 1);
    if (blizzard) this.snowRests.emit(x, y, z, PUFF_SECONDS, 2.2);
  }

  private write(layer: { mesh: THREE.InstancedMesh; alpha: THREE.InstancedBufferAttribute }, pool: HitPool, peak: number, wind: number, isRain: boolean): void {
    const base = isRain ? RING_UNITS : REST_UNITS;
    for (let i = 0; i < pool.size; i++) {
      const live = pool.life[i] > 0;
      const open = live ? ringOpen(pool.age[i], pool.life[i]) : 0;
      const fade = live ? ringFade(pool.age[i], pool.life[i]) : 0;
      const size = base * pool.scale[i] * open;
      this.position.set(pool.x[i], pool.y[i] + LIFT, pool.z[i]);
      // Wind stretches a splash along its lean and lifts the crown's drops with it.
      this.scale.set(size * (1 + LEAN * wind), size, size * (1 - LEAN * wind * 0.5));
      this.matrix.compose(this.position, isRain && pool.life[i] === this.crownLife ? this.upright : this.flat, this.scale);
      layer.mesh.setMatrixAt(i, this.matrix);
      layer.alpha.setX(i, peak * fade);
    }
    layer.mesh.instanceMatrix.needsUpdate = true;
    layer.alpha.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const { mesh } of [this.rain, this.snow]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
