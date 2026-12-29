import { AVATAR_HIP_Y } from './avatar-proportions.ts';
import { CORPSE_LIFE_SECONDS, CORPSE_SINK_AFTER_SECONDS, corpsePose, fallDirection, type FallSpec } from './corpse-fall.ts';
import type { AvatarCorpse } from './avatar.ts';
import { smoothBlend } from './movement-pose.ts';
import * as THREE from 'three';
import { SPRAY_SIZE } from '@calindra-strike/shared';
import { sparkPlan, type Surface } from '../surface.ts';
import { brandImage } from '../../brand.ts';
import { flashTexture } from './viewmodel.ts';
import type { GroundAt } from './debris-sim.ts';
import { GunFx } from './gun-fx.ts';
import { TRACER, type ProjectilePattern, type ProjectileStyle } from './fx-tuning.ts';
import { projectileRay } from './tracer-policy.ts';
import { QUALITY, type Quality } from './quality.ts';
import { WaterFx } from './water-fx.ts';
import { drawSprayShape, isRainbowPaint, paintRainbowSpray } from './spray-look.ts';

const CORPSE_RELEASE_POSE_SECONDS = 0.16;
const CORPSE_SINK_SPEED_UNITS_PER_SECOND = 30;

interface FallingCorpse extends AvatarCorpse {
  readonly origin: THREE.Vector3;
  readonly spec: FallSpec;
  readonly holdAtSeconds: number | undefined;
  readonly lifeSeconds: number;
  readonly startingRig: readonly {
    readonly joint: THREE.Object3D;
    readonly position: THREE.Vector3;
    readonly rotation: THREE.Quaternion;
    readonly scale: THREE.Vector3;
  }[];
  elapsed: number;
}

function applyCorpsePose(c: FallingCorpse, t: number): void {
  const p = corpsePose(c.spec, t);
  const { obj, rig, origin, yaw } = c;
  const direction = fallDirection(yaw, c.spec.side);
  obj.rotation.set(p.pitch, yaw + p.yawOffset, p.roll, 'YXZ');
  // Keep the hip over the slide path while the feet sweep up around it.
  obj.position.set(0, AVATAR_HIP_Y, 0).applyQuaternion(obj.quaternion);
  const sink = Math.max(0, t - CORPSE_SINK_AFTER_SECONDS) * CORPSE_SINK_SPEED_UNITS_PER_SECOND;
  obj.position.set(
    origin.x + direction.x * p.slide - obj.position.x,
    origin.y - p.drop - sink,
    origin.z + direction.z * p.slide - obj.position.z,
  );
  rig.upper.position.y = rig.legL.position.y = rig.legR.position.y = AVATAR_HIP_Y;
  rig.legL.scale.y = rig.legR.scale.y = 1;
  rig.mount.position.x = 0;
  rig.mount.rotation.set(0, 0, 0);
  rig.supportArm.position.set(c.supportShoulderX, 0, 0);
  rig.upper.rotation.set(p.upperX, 0, 0);
  rig.head.rotation.set(p.headX, 0, 0);
  rig.legL.rotation.set(p.legLX, 0, 0);
  rig.legR.rotation.set(p.legRX, 0, 0);
  rig.rightArm.rotation.set(p.rightArmX, 0, p.rightArmZ, 'ZXY');
  rig.supportArm.rotation.set(p.supportArmX, 0, p.supportArmZ, 'ZXY');

  if (t < CORPSE_RELEASE_POSE_SECONDS) {
    const weight = 1 - smoothBlend(t / CORPSE_RELEASE_POSE_SECONDS);
    for (const start of c.startingRig) {
      start.joint.position.lerp(start.position, weight);
      start.joint.quaternion.slerp(start.rotation, weight);
      start.joint.scale.lerp(start.scale, weight);
    }
  }
}

interface Tracer {
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  style: ProjectileStyle;
  from: THREE.Vector3;
  dir: THREE.Vector3;
  len: number;
  t: number;
  active: boolean;
}

interface Decal {
  mesh: THREE.Mesh;
  age: number;
}

interface Particle {
  p: THREE.Vector3;
  v: THREE.Vector3;
  life: number;
  max: number;
}

interface Spark extends Particle {
  color: THREE.Color;
  /** Only the high tier's sparks dim as they die; the other tiers keep the plain look. */
  fades: boolean;
}

/** Glints fly slower and last longer than sparks, so they hang in the air like embers. */
const GLINT_SPEED_UNITS = 70;
const GLINT_LIFE_SECONDS = 0.45;

const MAX_SPARKS = 500;
const MAX_CUBES = 240;
/** Sparks of a lava splash on the performance tier, and their colours: hot yellow to orange and red. */
const MOLTEN_SPARKS = 6;
const MOLTEN_COLOURS = ['#fff3b0', '#ffc233', '#ff6a1a', '#c2290f'] as const;
const MOLTEN_UP = new THREE.Vector3(0, 1, 0);

function holeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(10,10,10,0.95)');
  grd.addColorStop(0.35, 'rgba(20,20,18,0.8)');
  grd.addColorStop(0.6, 'rgba(40,38,34,0.35)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Spray textures are square; the paint and glow are drawn into this many px. */
const SPRAY_TEXTURE_PX = 256;

/** Pooled combat effects: tracers, bullet holes, sparks, hit bursts, flashes, corpses. */
export class Effects {
  private readonly tracers: Tracer[] = [];
  private readonly decals: Decal[] = [];
  private decalIdx = 0;
  private readonly sprays: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private readonly sprayTextures = new Map<string, THREE.CanvasTexture>();
  private sprayIdx = 0;
  private readonly sparks: Spark[] = [];
  private sparkle = false;
  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkPts: THREE.Points;
  private readonly cubes: (Particle & { r: THREE.Euler; w: THREE.Vector3; color: THREE.Color })[] = [];
  private readonly cubeMesh: THREE.InstancedMesh;
  private readonly flashes: { s: THREE.Sprite; t: number }[] = [];
  private readonly corpses: FallingCorpse[] = [];
  private readonly tmpM = new THREE.Matrix4();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpS = new THREE.Vector3();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private tracerCap: number = QUALITY.high.fx.tracers;
  /** Spent magazines, casings, barrel smoke and the tracer pattern. */
  readonly gun: GunFx;
  /** Ripples where feet meet water. */
  readonly water: WaterFx;

  constructor(private readonly scene: THREE.Scene, now?: () => number) {
    const tgeo = new THREE.BoxGeometry(0.6, 0.6, 1);
    tgeo.translate(0, 0, -0.5);
    this.gun = new GunFx(scene, Math.random, now);
    this.water = new WaterFx(scene);
    // Each pooled tracer owns its material, so a shot seen through the fog can fade its own tracer (`projectile`'s fade).
    const tracerMaterial = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    for (let i = 0; i < QUALITY.high.fx.tracers; i++) {
      const mesh = new THREE.Mesh(tgeo, tracerMaterial.clone());
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracers.push({ mesh, style: TRACER, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, t: 0, active: false });
    }
    const dgeo = new THREE.PlaneGeometry(5, 5);
    const dmat = new THREE.MeshBasicMaterial({ map: holeTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let i = 0; i < 120; i++) {
      const mesh = new THREE.Mesh(dgeo, dmat);
      mesh.visible = false;
      scene.add(mesh);
      this.decals.push({ mesh, age: 0 });
    }
    const sprayGeo = new THREE.PlaneGeometry(SPRAY_SIZE, SPRAY_SIZE);
    for (let i = 0; i < 32; i++) {
      const mesh = new THREE.Mesh(sprayGeo, new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
      }));
      mesh.visible = false;
      scene.add(mesh);
      this.sprays.push(mesh);
    }
    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_SPARKS * 3), 3));
    this.sparkGeo.setDrawRange(0, 0);
    this.sparkPts = new THREE.Points(
      this.sparkGeo,
      new THREE.PointsMaterial({ vertexColors: true, size: 2.6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.sparkPts.frustumCulled = false;
    scene.add(this.sparkPts);
    this.cubeMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 2.4, 2.4), new THREE.MeshStandardMaterial({ roughness: 0.5 }), MAX_CUBES);
    this.cubeMesh.count = 0;
    this.cubeMesh.frustumCulled = false;
    scene.add(this.cubeMesh);
    const fmat = new THREE.SpriteMaterial({ map: flashTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(fmat);
      s.visible = false;
      scene.add(s);
      this.flashes.push({ s, t: 0 });
    }
  }

  /** `color` is a player's hex colour, or RAINBOW_PAINT for a rainbow spray (one cached texture for all of them). */
  spray(pos: THREE.Vector3, normal: THREE.Vector3, yaw: number, color: string): void {
    let texture = this.sprayTextures.get(color);
    if (!texture) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SPRAY_TEXTURE_PX;
      const g = canvas.getContext('2d');
      if (!g) return;
      const image = brandImage('eitri');
      if (isRainbowPaint(color)) paintRainbowSpray(g, image, SPRAY_TEXTURE_PX);
      else drawSprayShape(g, image, SPRAY_TEXTURE_PX, color);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.sprayTextures.set(color, texture);
    }
    const mesh = this.sprays[this.sprayIdx];
    this.sprayIdx = (this.sprayIdx + 1) % this.sprays.length;
    mesh.material.map = texture;
    // The neon texture is drawn bright on purpose: it skips tone mapping, so the day and night look leaves it as painted.
    mesh.material.toneMapped = !isRainbowPaint(color);
    mesh.material.needsUpdate = true;
    mesh.position.copy(pos).addScaledVector(normal, 0.4);
    mesh.up.set(0, 1, 0);
    if (Math.abs(normal.y) > 0.99) mesh.up.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    mesh.lookAt(this.tmpS.copy(mesh.position).add(normal));
    mesh.visible = true;
  }

  /** Fewer particles on the lighter tiers. */
  setQuality(quality: Quality): void {
    this.tracerCap = QUALITY[quality].fx.tracers;
    this.sparkle = QUALITY[quality].fx.sparkle;
    this.gun.setQuality(quality);
    this.water.setEnabled(QUALITY[quality].waterRipples);
  }

  /** `fade` (0 to 1) is how much of the shot the fog lets through; a shot lost in the air draws no tracer. */
  projectile(muzzle: THREE.Vector3, end: THREE.Vector3, shotOrigin: THREE.Vector3, pattern: ProjectilePattern, fade = 1): void {
    const rayOrigin = pattern.aim === 'shot' ? shotOrigin : muzzle;
    if (this.tracer(muzzle, end, rayOrigin, pattern.style, fade) && pattern.trail) {
      this.tracer(muzzle, end, rayOrigin, pattern.trail, fade);
    }
  }

  private tracer(from: THREE.Vector3, to: THREE.Vector3, rayOrigin: THREE.Vector3, style: ProjectileStyle, fade: number): boolean {
    let tr: Tracer | null = null;
    for (let i = 0; i < this.tracerCap; i++) {
      if (!this.tracers[i].active) {
        tr = this.tracers[i];
        break;
      }
    }
    if (!tr || fade <= 0) return false;
    tr.len = projectileRay(tr.dir, from, to, rayOrigin);
    if (tr.len < style.minDistanceUnits) return false;
    tr.from.copy(from);
    tr.style = style;
    const material = tr.mesh.material as THREE.MeshBasicMaterial;
    material.color.set(style.color);
    material.opacity = style.opacity * fade;
    tr.mesh.scale.set(style.widthScale, style.widthScale, 0);
    tr.t = 0;
    tr.active = true;
    tr.mesh.visible = true;
    return true;
  }

  muzzleFlash(pos: THREE.Vector3, scale = 1): void {
    const f = this.flashes.find((x) => x.t <= 0) ?? this.flashes[0];
    f.s.position.copy(pos);
    f.s.scale.set(16 * scale, 16 * scale, 1);
    f.s.material.rotation = Math.random() * 3;
    f.s.visible = true;
    f.t = 0.05;
  }

  impact(pos: THREE.Vector3, normal: THREE.Vector3 | null, surface: Surface = 'concrete'): void {
    if (normal) {
      const d = this.decals[this.decalIdx];
      this.decalIdx = (this.decalIdx + 1) % this.decals.length;
      d.mesh.position.copy(pos).addScaledVector(normal, 0.3);
      d.mesh.lookAt(this.tmpS.copy(d.mesh.position).add(normal));
      d.mesh.rotateZ(Math.random() * Math.PI);
      d.mesh.visible = true;
      d.age = 0;
    }
    const n = normal ?? new THREE.Vector3(0, 1, 0);
    this.gun.dust(pos, n);
    this.sparkOff(pos, n, surface);
  }

  /** The performance tier's lava splash: a few sparks off the lava in molten colours, rising, with no decal or dust. */
  moltenSparks(pos: THREE.Vector3): void {
    for (let i = 0; i < MOLTEN_SPARKS; i++) {
      this.addSpark(pos, MOLTEN_UP, MOLTEN_COLOURS[i % MOLTEN_COLOURS.length], 120 + Math.random() * 220, 0.18 + Math.random() * 0.2, true);
    }
  }

  /** Sparks off a hard surface, with no decal or dust: what a round stopped by a shield leaves. */
  sparkOff(pos: THREE.Vector3, normal: THREE.Vector3, surface: Surface): void {
    const plan = sparkPlan(surface, this.sparkle);
    for (let i = 0; i < plan.sparks; i++) this.addSpark(pos, normal, plan.color, 120 + Math.random() * 220, 0.18 + Math.random() * 0.2, plan.fades);
    for (let i = 0; i < plan.glints; i++) this.addSpark(pos, normal, '#fff1a8', GLINT_SPEED_UNITS * (0.5 + Math.random()), GLINT_LIFE_SECONDS * (0.7 + Math.random() * 0.6), true);
  }

  private addSpark(pos: THREE.Vector3, normal: THREE.Vector3, color: string, speed: number, life: number, fades: boolean): void {
    if (this.sparks.length >= MAX_SPARKS) this.sparks.shift();
    const v = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random(), (Math.random() - 0.5) * 2).normalize().add(normal).multiplyScalar(speed);
    this.sparks.push({ p: pos.clone(), v, life: 0, max: life, color: new THREE.Color(color), fades });
  }

  burst(pos: THREE.Vector3, color: string, n = 14): void {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      if (this.cubes.length >= MAX_CUBES) this.cubes.shift();
      this.cubes.push({
        p: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10)),
        v: new THREE.Vector3((Math.random() - 0.5) * 260, 80 + Math.random() * 220, (Math.random() - 0.5) * 260),
        life: 0,
        max: 0.7 + Math.random() * 0.6,
        r: new THREE.Euler(Math.random() * 3, Math.random() * 3, 0),
        w: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        color: Math.random() > 0.3 ? c : new THREE.Color('#a5fa00'),
      });
    }
  }

  corpse(corpse: AvatarCorpse, spec: FallSpec, holdAtSeconds?: number, lifeSeconds = CORPSE_LIFE_SECONDS): void {
    const startingRig = Object.values(corpse.rig).map((joint) => ({
      joint, position: joint.position.clone(), rotation: joint.quaternion.clone(), scale: joint.scale.clone(),
    }));
    const c: FallingCorpse = { ...corpse, origin: corpse.obj.position.clone(), spec, holdAtSeconds, lifeSeconds, startingRig, elapsed: 0 };
    applyCorpsePose(c, holdAtSeconds ?? 0);
    this.scene.add(c.obj);
    this.corpses.push(c);
  }

  update(dt: number, groundAt: GroundAt): void {
    this.gun.update(dt, groundAt);
    this.water.update(dt);
    for (const tr of this.tracers) {
      if (!tr.active) continue;
      tr.t += dt;
      const { lengthUnits, speedUnitsPerS, maxAgeSeconds, headLagUnits } = tr.style;
      const flown = Math.max(0, tr.t * speedUnitsPerS - headLagUnits);
      const head = Math.min(tr.len, flown);
      const seg = Math.min(lengthUnits, head);
      if (tr.t >= maxAgeSeconds || (head >= tr.len && flown - tr.len > lengthUnits)) {
        tr.active = false;
        tr.mesh.visible = false;
        continue;
      }
      const tail = Math.max(0, flown - lengthUnits);
      const start = this.tmpA.copy(tr.from).addScaledVector(tr.dir, Math.min(tail, tr.len));
      tr.mesh.position.copy(start);
      tr.mesh.lookAt(this.tmpB.copy(start).sub(tr.dir));
      tr.mesh.scale.z = Math.max(1, Math.min(seg, tr.len - Math.min(tail, tr.len)));
    }

    for (const d of this.decals) {
      if (!d.mesh.visible) continue;
      d.age += dt;
      if (d.age > 14) d.mesh.visible = false;
    }

    const arr = this.sparkGeo.attributes.position.array as Float32Array;
    const rgb = this.sparkGeo.attributes.color.array as Float32Array;
    let n = 0;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life += dt;
      if (s.life > s.max) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.v.y -= 800 * dt;
      s.p.addScaledVector(s.v, dt);
      arr[n * 3] = s.p.x;
      arr[n * 3 + 1] = s.p.y;
      arr[n * 3 + 2] = s.p.z;
      const fade = s.fades ? 1 - s.life / s.max : 1;
      rgb[n * 3] = s.color.r * fade;
      rgb[n * 3 + 1] = s.color.g * fade;
      rgb[n * 3 + 2] = s.color.b * fade;
      n++;
    }
    this.sparkGeo.setDrawRange(0, n);
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;

    let k = 0;
    for (let i = this.cubes.length - 1; i >= 0; i--) {
      const c = this.cubes[i];
      c.life += dt;
      if (c.life > c.max) {
        this.cubes.splice(i, 1);
        continue;
      }
      c.v.y -= 800 * dt;
      c.p.addScaledVector(c.v, dt);
      if (c.p.y < 0.6) {
        c.p.y = 0.6;
        c.v.multiplyScalar(0.4);
        c.v.y = Math.abs(c.v.y) * 0.3;
      }
      c.r.x += c.w.x * dt;
      c.r.y += c.w.y * dt;
      const sc = 1 - Math.max(0, (c.life - c.max * 0.6) / (c.max * 0.4));
      this.tmpQ.setFromEuler(c.r);
      this.tmpS.set(sc, sc, sc);
      this.tmpM.compose(c.p, this.tmpQ, this.tmpS);
      this.cubeMesh.setMatrixAt(k, this.tmpM);
      this.cubeMesh.setColorAt(k, c.color);
      k++;
    }
    this.cubeMesh.count = k;
    this.cubeMesh.instanceMatrix.needsUpdate = true;
    if (this.cubeMesh.instanceColor) this.cubeMesh.instanceColor.needsUpdate = true;

    for (const f of this.flashes) {
      if (f.t <= 0) continue;
      f.t -= dt;
      if (f.t <= 0) f.s.visible = false;
    }

    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      if (c.holdAtSeconds !== undefined) continue;
      c.elapsed += dt;
      applyCorpsePose(c, c.elapsed);
      if (c.elapsed >= c.lifeSeconds) {
        this.scene.remove(c.obj);
        c.releaseWeapon();
        this.corpses.splice(i, 1);
      }
    }
  }

  clear(): void {
    this.clearCombat();
    this.clearSprays();
  }

  /** A replay changes the combat timeline but leaves the map's painted sprays in place. */
  clearCombat(): void {
    this.gun.clear();
    this.water.clear();
    for (const f of this.flashes) {
      f.t = 0;
      f.s.visible = false;
    }
    for (const tr of this.tracers) {
      tr.active = false;
      tr.mesh.visible = false;
    }
    for (const c of this.corpses) {
      this.scene.remove(c.obj);
      c.releaseWeapon();
    }
    this.corpses.length = 0;
    for (const d of this.decals) d.mesh.visible = false;
    this.sparks.length = 0;
    this.cubes.length = 0;
  }

  /** Hides every placed spray. The explorer's **limpar sprays** uses it alone, leaving tracers and decals up. */
  clearSprays(): void {
    for (const mesh of this.sprays) mesh.visible = false;
    this.sprayIdx = 0;
  }
}
