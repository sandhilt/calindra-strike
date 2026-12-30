import * as THREE from 'three';
import { SPECIMEN_NAMES, specimenIndex, type Vec3 } from '@calindra-strike/shared';
import { canvasTexture } from '../textures.ts';
import { disposeMeshes } from '../dispose-meshes.ts';
import { GLASS_MIDDLE } from '../base-reward-models.ts';
import { SPECIMENS, type Specimen } from './index.ts';
import { NEON, neonLevel, scare } from './neon.ts';
import { Builder, LOOP, type Built, type Pose } from './rig.ts';

/** Agitation of a calm specimen. Hot starts at 0.55 and rises with the reactor heat to 1. */
const HOT_START = 0.55;
/** Rate of the ease toward the target, per second: about 1 s to settle. */
const EASE_PER_SECOND = 2.5;
/** Drift and turn of the whole body in the tank, in units: kept small so no part reaches the glass. */
const DRIFT_UNITS = 1.5;
const BOB_UNITS = 2;
const TURN_RAD = 0.12;
/** Plate of the tank base, drawn on a canvas of PLATE_PX (aspect 6.4, the plane below). */
const PLATE_PX = { w: 1024, h: 160 };
const PLATE_UNITS = { w: 132, h: 20 };
/** Centre height: the plate stands on the base and rises above its kerb, never under the floor. */
const PLATE_Y_UNITS = 10;
/** Just outside the yellow kerb's front and back faces (z = 96), so the plate never sits coplanar with it. */
const PLATE_Z_UNITS = 96.6;
const PLATE_FONT = '"Consolas", "ui-monospace", monospace';
const MINT = '#9dffe4';
const MINT_EDGE = '#4fd6b4';
const PLATE_DARK = '#0b1514';

/** Target agitation for the reactor's state: 0 when calm, otherwise 0.55 to 1 with the heat (0..1). */
export function agitation(hot: boolean, heat: number): number {
  if (!hot) return 0;
  return HOT_START + (1 - HOT_START) * Math.min(1, Math.max(0, heat));
}

/** Pure ease of the agitation toward its target: a frame of dt seconds moves a share of the gap. */
export function easeAgitation(current: number, target: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, dt) * EASE_PER_SECOND));
}

/** What the paint reads every frame: how strong the neon is (0..1) and the phase of the wave that runs down the lights. */
interface NeonUniforms {
  readonly uNeon: { value: number };
  readonly uBeat: { value: number };
}

const NOISE_GLSL = `
#ifdef SPECIMEN_SKIN
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float rot(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
#endif`;

/** Faint blotches on the skin, and veins that rise only with the neon, from noise on the rest position: a calm creature shows its own colours. The lit pieces (neon over 0.5) stay clean. */
const SKIN_GLSL = `
float vein = 0.0;
float lamp = step(0.5, max(vNeon.r, max(vNeon.g, vNeon.b)));
// The room's light and the tone mapping wash a bright lamp out to white, so its paint is deeper than its colour (tuning).
diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(1.9)) * 0.62, lamp);
#ifdef SPECIMEN_SKIN
  float skin = 1.0 - lamp;
  float blotch = 0.6 * rot(vRest * 0.24) + 0.4 * rot(vRest * 0.8);
  vein = skin * (1.0 - smoothstep(0.0, 0.045, abs(rot(vRest * 0.3 + 7.0) - 0.5)));
  diffuseColor.rgb *= mix(1.0, mix(0.86, 1.12, smoothstep(0.32, 0.62, blotch)), skin);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.006, 0.008), 0.65 * vein * uNeon);
#endif`;

/** The paint glows a little by itself (0.34 of its colour); the neon adds the light of the pieces and of the veins near them. Its gain makes up for the tinted glass in front (tuning). */
const GLOW_GLSL = `
float wave = 0.5 + 0.5 * sin(uBeat - vRest.y * 0.11);
// A lamp keeps to its hue (a deeper colour, a low gain): any brighter and the tone mapping turns it white.
vec3 light = mix(vNeon * 2.4, pow(vNeon, vec3(2.6)) * 2.1, lamp);
totalEmissiveRadiance += diffuseColor.rgb * 0.34 + light * uNeon * (0.7 + 0.9 * wave * wave) * (1.0 + 2.5 * vein);`;

function specimenPaint(uniforms: NeonUniforms): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
  const after = (source: string, chunk: string, code: string) => source.replace(`#include <${chunk}>`, () => `#include <${chunk}>\n${code}`);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = after(shader.vertexShader, 'common', 'attribute vec3 neon;\nvarying vec3 vNeon;\nvarying vec3 vRest;');
    shader.vertexShader = after(shader.vertexShader, 'begin_vertex', 'vNeon = neon;\nvRest = position;');
    shader.fragmentShader = after(shader.fragmentShader, 'common', `uniform float uNeon;\nuniform float uBeat;\nvarying vec3 vNeon;\nvarying vec3 vRest;\n${NOISE_GLSL}`);
    shader.fragmentShader = after(shader.fragmentShader, 'color_fragment', SKIN_GLSL);
    shader.fragmentShader = after(shader.fragmentShader, 'emissivemap_fragment', GLOW_GLSL);
  };
  return material;
}

/** The name on a dark plate with mint letters, the showcase label; a long name shrinks to fit. */
function plateTexture(name: string): THREE.CanvasTexture {
  const { w, h } = PLATE_PX;
  return canvasTexture(w, (g) => {
    g.fillStyle = PLATE_DARK;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = MINT_EDGE;
    g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = MINT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 34px ${PLATE_FONT}`;
    g.fillText('SPECIMEN', w / 2, 40);
    let px = 96;
    g.font = `700 ${px}px ${PLATE_FONT}`;
    while (g.measureText(name).width > w * 0.9 && px > 24) {
      px -= 4;
      g.font = `700 ${px}px ${PLATE_FONT}`;
    }
    g.fillText(name, w / 2, 102);
  }, false, w, h);
}

/**
 * The creature of the round in the specimen tank: one SkinnedMesh built the first time it is drawn and disposed when the
 * round draws another, plus its name plate on the base, facing front and back. The group sits on the tank's floor.
 */
export class SpecimenView {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly neon: NeonUniforms = { uNeon: { value: 0 }, uBeat: { value: 0 } };
  private readonly paint = specimenPaint(this.neon);
  private readonly plateGeometry = new THREE.PlaneGeometry(PLATE_UNITS.w, PLATE_UNITS.h);
  private readonly plates: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[];
  private index = -1;
  private built: Built | null = null;
  private specimen: Specimen | null = null;
  private texture: THREE.CanvasTexture | null = null;
  private hot = 0;
  private disposed = false;

  constructor(tank: Vec3) {
    this.group.position.set(tank.x, tank.y, tank.z);
    this.group.name = 'reward-specimen';
    this.body.name = 'reward-specimen-body';
    this.group.add(this.body);
    this.plates = [1, -1].map((side) => {
      const material = new THREE.MeshBasicMaterial({ toneMapped: false });
      const plate = new THREE.Mesh(this.plateGeometry, material);
      plate.name = 'reward-specimen-plate';
      plate.position.set(0, PLATE_Y_UNITS, side * PLATE_Z_UNITS);
      plate.rotation.y = side < 0 ? Math.PI : 0;
      this.group.add(plate);
      return plate;
    });
    this.group.visible = false;
  }

  /** Draws the creature `index` (wire index; unknown shows the first). Builds and disposes only when it changes. */
  show(index: number): void {
    const next = specimenIndex(index);
    if (this.disposed || next === this.index) return;
    this.release();
    const builder = new Builder();
    const specimen = SPECIMENS[next];
    specimen.build(builder);
    const built = builder.finish(this.paint, NEON[specimen.name]);
    built.mesh.name = 'reward-creature';
    this.body.add(built.mesh);
    this.built = built;
    this.specimen = specimen;
    this.index = next;
    this.texture = plateTexture(SPECIMEN_NAMES[next]);
    for (const plate of this.plates) {
      plate.material.map = this.texture;
      plate.material.needsUpdate = true;
    }
  }

  /** The rot and veins of the skin cost three noise reads per pixel, so the tier decides (`neonWash`: high and low). */
  setSkin(on: boolean): void {
    if (this.disposed || on === ('SPECIMEN_SKIN' in (this.paint.defines ?? {}))) return;
    const { SPECIMEN_SKIN: _, ...rest } = this.paint.defines ?? {};
    this.paint.defines = on ? { ...rest, SPECIMEN_SKIN: '' } : rest;
    this.paint.needsUpdate = true;
  }

  /** Strength of the neon drawn now, 0 calm to 1 lit. */
  get glow(): number {
    return this.neon.uNeon.value;
  }

  /** Wire index of the creature drawn now, -1 before the first draw. */
  get shown(): number {
    return this.index;
  }

  /** Moves the creature for `seconds` of scene time, easing its agitation toward `target` (0 calm, 1 agitated). */
  update(seconds: number, dt: number, target: number): void {
    const { built, specimen } = this;
    if (this.disposed || !built || !specimen) return;
    this.hot = easeAgitation(this.hot, target, dt);
    const w = 2 * Math.PI * seconds / LOOP;
    const jolt = scare(seconds, this.hot);
    this.body.position.set(Math.sin(w) * DRIFT_UNITS + jolt.x, GLASS_MIDDLE + Math.sin(w) * BOB_UNITS, jolt.z);
    this.body.rotation.set(jolt.pitch, TURN_RAD * Math.sin(w) + jolt.yaw, jolt.roll);
    this.neon.uNeon.value = neonLevel(this.hot, seconds);
    // One wave per second, so the light closes its loop with the motion.
    this.neon.uBeat.value = 2 * Math.PI * (seconds % LOOP);
    const pose: Pose = built.pose;
    pose.reset();
    specimen.animate(pose, seconds, this.hot);
  }

  /** Removes the current creature and its GPU buffers; the paint and the plate geometry stay for the next one. */
  private release(): void {
    if (!this.built) return;
    this.body.remove(this.built.mesh);
    disposeMeshes([this.built.mesh], new Set([this.paint]));
    this.built = null;
    this.specimen = null;
    this.index = -1;
    this.texture?.dispose();
    this.texture = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.release();
    this.disposed = true;
    this.group.removeFromParent();
    this.plateGeometry.dispose();
    for (const plate of this.plates) plate.material.dispose();
    this.paint.dispose();
  }
}
