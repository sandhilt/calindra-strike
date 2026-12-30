import { BaseCryoView } from './base-cryo.ts';
import { DoorPanelLamps } from './base-door-lamps.ts';
import { DoorSignsView } from './base-door-signs.ts';
import { BaseFurnitureView } from './base-furniture.ts';
import { BaseDormView } from './base-dorm.ts';
import { BaseDesertView } from './base-desert.ts';
import { BaseDressingView } from './base-dressing.ts';
import { BaseYardView } from './base-yard.ts';
import { MineDressingView } from './base-mine-dressing.ts';
import { PowerStutter } from './base-power-stutter.ts';
import { TICK_RATE, type NitrogenState } from '@calindra-strike/shared';
import { createLavaPools } from './lava-pool-view.ts';
import { PLATFORM_TOP } from './lava-pool.ts';
import type { EruptionView } from '../eruption.ts';
import type { DrainClock } from './lava-drain-look.ts';
import { brandOfMat, HALO_REACH_UNITS, isBrandMat, lightBand, rainReach, type RainReach, type BarrierState, type Box, type CardItem, type LiftTrip, type MapDef, type Mat, type MoonPhase, type Vec3, type WeatherMix } from '@calindra-strike/shared';
import * as THREE from 'three';
import type { DayLook } from './day-look.ts';
import type { QualityProfile } from './quality.ts';
import { type NeonStrip, lightNeon, neonStrip } from './neon-light.ts';
import { withAccent } from './accent.ts';
import { glowMaterial } from './glow.ts';
import { isWalkIn } from './mat-sides.ts';
import { clipHaloToBand } from './halo-clip.ts';
import { flushLifts, liftOf } from './flush-faces.ts';
import { buildProps } from './props.ts';
import type { SightLine, Watched } from './security-cameras.ts';
import { SnowView } from './snow.ts';
import { DustDevilsView, WeatherView } from './weather-view.ts';
import { WetGround } from './wet-ground.ts';
import { BarrierView } from './barriers.ts';
import { SceneryView, type MineFailureView } from './base-scenery.ts';
import { VehiclesView } from './base-vehicles.ts';
import { BaseCardsView } from './base-cards.ts';
import { ambientLightShare, isEmergencyLight, lightShare } from '../base/blackout.ts';
import { GroundHitsView } from './ground-hits-view.ts';
import { needsRainReach } from './rain-wet.ts';
import { lavaMaterial, pixelScaleOf, setVolcanoFrame } from './volcano-lava.ts';
import { basaltMaterial, remakeVolcanoSurfaces, type VolcanoSurface } from './volcano-rock.ts';
import type { LavaDetail } from './volcano-lava.ts';
import { signMaterial } from './store-signs.ts';
import { TEX, TEX_SCALE } from './textures.ts';
import { isPhoneScreenLook, PHONE_LOOKS, pictureOf, type PhoneScreenLook } from './phone-screen-look.ts';
import { phoneScreenMaterial } from './phone-screen-art.ts';
import { CLOUD_EDGE, CLOUD_LIT_FULL_LUMA, CLOUD_SCALE, cloudThreshold } from './cloud-cover.ts';

interface Bucket {
  pos: number[];
  nrm: number[];
  uv: number[];
  col: number[];
  idx: number[];
}

const FACES: { n: [number, number, number]; v: (b: Box) => number[][] }[] = [
  // +X
  { n: [1, 0, 0], v: (b) => [[b.max.x, b.min.y, b.max.z], [b.max.x, b.min.y, b.min.z], [b.max.x, b.max.y, b.min.z], [b.max.x, b.max.y, b.max.z]] },
  // -X
  { n: [-1, 0, 0], v: (b) => [[b.min.x, b.min.y, b.min.z], [b.min.x, b.min.y, b.max.z], [b.min.x, b.max.y, b.max.z], [b.min.x, b.max.y, b.min.z]] },
  // +Y
  { n: [0, 1, 0], v: (b) => [[b.min.x, b.max.y, b.max.z], [b.max.x, b.max.y, b.max.z], [b.max.x, b.max.y, b.min.z], [b.min.x, b.max.y, b.min.z]] },
  // -Y
  { n: [0, -1, 0], v: (b) => [[b.min.x, b.min.y, b.min.z], [b.max.x, b.min.y, b.min.z], [b.max.x, b.min.y, b.max.z], [b.min.x, b.min.y, b.max.z]] },
  // +Z
  { n: [0, 0, 1], v: (b) => [[b.min.x, b.min.y, b.max.z], [b.max.x, b.min.y, b.max.z], [b.max.x, b.max.y, b.max.z], [b.min.x, b.max.y, b.max.z]] },
  // -Z
  { n: [0, 0, -1], v: (b) => [[b.max.x, b.min.y, b.min.z], [b.min.x, b.min.y, b.min.z], [b.min.x, b.max.y, b.min.z], [b.max.x, b.max.y, b.min.z]] },
];

function faceUV(n: [number, number, number], p: number[], scale: number, b: Box, corner: number): [number, number] {
  if (scale === 0) {
    const c = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ][corner];
    return [c[0], c[1]];
  }
  if (n[0] !== 0) return [(p[2] * -n[0]) / scale, p[1] / scale];
  if (n[1] !== 0) return [p[0] / scale, p[2] / scale];
  void b;
  return [(p[0] * n[2]) / scale, p[1] / scale];
}

/** The materials whose texture holds lime paint, so `MapTheme.accent` repaints it. */
const ACCENT_TEXTURES: ReadonlySet<Mat> = new Set(['container', 'crate', 'charcoal']);

/** The looks the neon is made of: the perimeter baseboards (`glow`) and the lime accent. Their light takes the eruption's blink. */
const NEON_LOOKS: ReadonlySet<Look> = new Set<Look>(['glow', 'lime']);

/** What a box is drawn as: its map material, or the bright galvanised sheet of an air duct. */
type Look = Mat | 'duct' | PhoneScreenLook;

function materialFor(look: Look, christmas: boolean, accent: string | undefined, detail: LavaDetail): THREE.Material {
  if (isPhoneScreenLook(look)) return phoneScreenMaterial(look);
  // Ducts ring as metal but need a light, low-metalness sheet so they do not read as dark concrete indoors.
  if (look === 'duct') return new THREE.MeshStandardMaterial({ map: TEX.metal(), roughness: 0.35, metalness: 0.2, vertexColors: true });
  const mat = look;
  const brand = brandOfMat(mat);
  if (brand) return signMaterial(brand, christmas);
  switch (mat) {
    case 'glow':
      return glowMaterial();
    case 'lamp':
      return new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffe7b0', emissiveIntensity: 1.5, roughness: 0.5 });
    case 'lime':
      return new THREE.MeshStandardMaterial({ color: accent ?? '#a5fa00', emissive: accent ?? '#a5fa00', emissiveIntensity: 1.8, roughness: 0.4 });
    case 'glass':
      return new THREE.MeshStandardMaterial({
        color: '#cdeeff',
        transparent: true,
        opacity: 0.2,
        roughness: 0.05,
        metalness: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    case 'screen': {
      const t = TEX.screen();
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.9, roughness: 0.3 });
    }
    case 'eitri': {
      const t = withAccent(TEX.eitri(), accent);
      // painted mural: transparent mark with a soft shadow, no square behind it
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.45, transparent: true, alphaTest: 0.02, depthWrite: false, roughness: 0.6 });
    }
    case 'logo': {
      const t = withAccent(TEX.logo(), accent);
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: '#ffffff', emissiveIntensity: 0.7, roughness: 0.5 });
    }
    case 'water':
      return new THREE.MeshStandardMaterial({
        map: TEX.water(),
        color: '#8fd8f2',
        emissive: '#1d6a8a',
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.78,
        roughness: 0.05,
        metalness: 0.15,
        depthWrite: false,
      });
    case 'ice':
      // Frozen water: pale and frosted, and still, so nothing scrolls it.
      return new THREE.MeshStandardMaterial({ color: '#c9ecff', emissive: '#6fbfe6', emissiveIntensity: 0.22, transparent: true, opacity: 0.9, roughness: 0.3, metalness: 0.05, depthWrite: false });
    case 'lava':
      // Molten rock: self-lit orange-red; its emissive intensity scales at night with `emissives` in `applyLook`.
      return lavaMaterial(detail, 0.5);
    case 'basalt':
      return basaltMaterial(detail);
    case 'plant':
      return new THREE.MeshStandardMaterial({ map: TEX.plant(), roughness: 0.9, vertexColors: true, side: isWalkIn(mat) ? THREE.DoubleSide : THREE.FrontSide });
    default: {
      const raw = TEX[mat]?.();
      // the containers and crates carry lime paint and the Eitri mark; a map with an accent repaints it
      const tex = raw && ACCENT_TEXTURES.has(mat) ? withAccent(raw, accent) : raw;
      const rough: Partial<Record<Mat, number>> = { mirror: 0.08, metal: 0.45, container: 0.55, charcoal: 0.75, desk: 0.55, tile: 0.35 };
      const metal: Partial<Record<Mat, number>> = { mirror: 0.35, metal: 0.55, container: 0.3 };
      return new THREE.MeshStandardMaterial({
        map: tex,
        roughness: rough[mat] ?? 0.9,
        metalness: metal[mat] ?? 0,
        vertexColors: true,
      });
    }
  }
}

export interface WorldView {
  /** The clock of the lava grates (see `LavaDrainsView`). */
  setDrains(clock: DrainClock): void;
  group: THREE.Group;
  sky: THREE.Mesh;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fog: THREE.Fog;
  /** Where the sun's light comes from now; the day cycle moves it, `followShadow` reads it. */
  sunDir: THREE.Vector3;
  /** Paints the sky, lights, fog and glows with a look of the day cycle. Only writes values, nothing is allocated. */
  applyLook(look: DayLook): void;
  /** Draws the moon of the night and the depth (0..1) of a lunar or solar eclipse in the sky dome. Writes uniforms only. */
  setSky(moon: MoonPhase, lunarEclipse: number, solarEclipse: number, solarProgress: number): void;
  /** The cloud cover of the sky (0 a few scattered clouds, 1 overcast) and how far the clouds have drifted. Writes uniforms only; the clouds draw on the `skyClouds` tiers. */
  setClouds(cover: number, drift: number): void;
  /** Advances the moving scenery (fans, escalator steps, fountain water, vent smoke) by dt seconds. */
  /** `serverTick` is the server clock, which the lift cab runs on; `camera` is where the falling snow gathers. */
  update(dt: number, serverTick: number, camera?: Vec3, look?: { readonly x: number; readonly z: number; readonly seconds: number }): void;
  /** Poses the doors, shutters and grilles, in the order of `MapDef.barriers`; their lamps and the ceiling lamps follow the power. */
  setBarriers(states: readonly BarrierState[], serverTick: number, powered: boolean): void;
  /** The trips of the called lifts, in the order of `MapDef.lifts`: their cabs are drawn where those trips put them. */
  setLiftTrips(trips: readonly LiftTrip[]): void;
  startAlarm(seconds: number): void;
  /** Turns the alarm beacons for as long as the danger lasts. */
  setAlert(on: boolean): void;
  /** The cards lying on the floor, drawn where they lie; a kind that is not on the floor is hidden. */
  setLyingCards(items: readonly CardItem[]): void;
  /** Milliseconds of blackout left (0 with the power): ordinary lights and glows drop to a twentieth, emergency red stays. */
  setBlackout(ms: number, dt: number, seconds: number): void;
  /** A door refused somebody: its lamp blinks red. */
  refuseBarrier(index: number): void;
  /** The zombies forced a door open: its lamp stays amber until it shuts. */
  breakBarrier(index: number): void;
  /** The nitrogen leak the wall monitors of S2 read, or undefined at rest. */
  setNitrogen(nitrogen: NitrogenState | undefined, dt: number, seconds: number): void;
  /** The failure of the mine's lamps, or null while none runs. */
  setMineFailure(failure: MineFailureView | null): void;
  /** Tells the security cameras who stands where (feet) and whether a wall lies between two points; call before `update`. */
  watch(people: readonly Watched[], clear: SightLine): void;
  /** Whether any camera in this world can use `watch` now. */
  watching(): boolean;
  /** Takes a graphics tier chosen mid-match: starts or stops the ambient motion and builds or drops the vent smoke. */
  setQuality(profile: QualityProfile): void;
  /** The current weather levels and the cover on the ground. The levels are read each frame. */
  setWeather(mix: WeatherMix, snowCover: number, clockMs?: number): void;
  /** The volcano's frame: its clock, the flood and glow levels, the soot (the cover on the scenery), and the viewport's height. Writes uniforms only. */
  setVolcano(frame: VolcanoFrame, camera: THREE.PerspectiveCamera): void;
  dispose(): void;
}

export interface VolcanoFrame {
  readonly eruption: EruptionView | null;
  readonly nowMs: number;
  readonly lastFloodEndMs: number;
  readonly time: number;
  readonly flood: number;
  readonly glow: number;
  readonly soot: number;
  /** The eruption's dense soot over the crater and the smokestacks, 0..1 (`eruptionSmoke`). */
  readonly smoke: number;
  /** The neon's light, 0..1 of its usual level (`neonLevel`): it blinks as the eruption warns and breathes in the flood. */
  readonly neon: number;
  readonly viewportHeightPx: number;
}

const WHITE = new THREE.Color(1, 1, 1);
const TINT = new THREE.Color();

type SkyUniforms = {
  top: { value: THREE.Color };
  horizon: { value: THREE.Color };
  bottom: { value: THREE.Color };
  sunColor: { value: THREE.Color };
  sunDir: { value: THREE.Vector3 };
  stars: { value: number };
  moonPhase: { value: number };
  lunarEclipse: { value: number };
  solarEclipse: { value: number };
  solarProgress: { value: number };
  cover: { value: number };
  drift: { value: number };
  cloudThresh: { value: number };
};

/**
 * Where each moon phase sits on the lunation, as a fraction of it (0 new, 0.5 full). The sky shader lights the disc
 * from this; the 2D pose stays a table instead of a branch on the phase.
 */
const MOON_LUNATION: Readonly<Record<MoonPhase, number>> = { new: 0, waxing: 0.25, full: 0.5, waning: 0.75 };
/**
 * -1 mirrors the lit side for the southern hemisphere: seen from Brazil the waxing moon is lit on the left (a "C")
 * and the waning one on the right. 1 would be the northern sky.
 */
const MOON_HEMISPHERE = -1;
/** Angular radius of the moon and of the sun's disc in the sky shader, radians (tuning value). */
const MOON_RADIUS_RAD = 0.035;

function skyDome(map: MapDef, clouds: boolean): { mesh: THREE.Mesh; uniforms: SkyUniforms } {
  const t = map.theme;
  const sd = new THREE.Vector3(t.sunDir.x, t.sunDir.y, t.sunDir.z).normalize();
  const uniforms: SkyUniforms = {
    top: { value: new THREE.Color(t.skyTop) },
    horizon: { value: new THREE.Color(t.skyHorizon) },
    bottom: { value: new THREE.Color(t.skyBottom) },
    sunColor: { value: new THREE.Color(t.sun) },
    sunDir: { value: sd },
    stars: { value: 0 },
    moonPhase: { value: MOON_LUNATION.full },
    lunarEclipse: { value: 0 },
    solarEclipse: { value: 0 },
    solarProgress: { value: 0 },
    cover: { value: 0 },
    drift: { value: 0 },
    cloudThresh: { value: cloudThreshold(0) },
  };
  const m = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), skyMaterial(uniforms, clouds));
  m.frustumCulled = false;
  m.renderOrder = -10;
  return { mesh: m, uniforms };
}

/** The sky dome's shader. The `clouds` quality column (`skyClouds`) adds the cloud layer; the performance tier keeps the flat sky. */
function skyMaterial(uniforms: SkyUniforms, clouds: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    defines: clouds ? { CLOUDS: '' } : {},
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunColor; uniform vec3 sunDir; uniform float stars;
      uniform float moonPhase; uniform float lunarEclipse; uniform float solarEclipse; uniform float solarProgress;
      uniform float cover; uniform float drift; uniform float cloudThresh;
      const float MOON_R = ${MOON_RADIUS_RAD.toFixed(4)};
      const float HEMI = ${MOON_HEMISPHERE.toFixed(1)};
      const float CLOUD_SCALE = ${CLOUD_SCALE.toFixed(3)};
      const float CLOUD_EDGE = ${CLOUD_EDGE.toFixed(3)};
      const float CLOUD_LIT_FULL_LUMA = ${CLOUD_LIT_FULL_LUMA.toFixed(3)};
      varying vec3 vDir;
#ifdef CLOUDS
      // Cloud layer: value noise on the dome direction, three octaves. Looks the same from every tier that draws it.
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float cloudNoise(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        for (int i = 0; i < 3; i++) {
          s += a * valueNoise(p);
          p = p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return s;
      }
#endif
      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 c = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, bottom, pow(clamp(-h, 0.0, 1.0), 0.35));
        float s = max(dot(d, sunDir), 0.0);
        // Disc-local coordinates around the light: x to the viewer's right, y up, 1 at the rim.
        vec3 ref = abs(sunDir.y) > 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(sunDir, ref));
        vec3 up = cross(right, sunDir);
        vec2 q = vec2(dot(d, right), dot(d, up)) / MOON_R;
        float inDisc = s > 0.0 ? 1.0 - smoothstep(0.92, 1.0, length(q)) : 0.0;
        // Solar eclipse: a dark disc slides across the sun, a faint corona shows at totality.
        vec2 occ = q - vec2((1.0 - 2.0 * solarProgress) * 2.2, 0.0);
        float covered = solarEclipse > 0.0 && s > 0.0 ? 1.0 - smoothstep(0.92, 1.0, length(occ)) : 0.0;
        float core = pow(s, 900.0) * 6.0 * (1.0 - covered) * (1.0 - stars);
        float glow = (pow(s, 18.0) * 0.35 + pow(s, 3.0) * 0.08) * (1.0 - 0.8 * solarEclipse);
        // A lunar eclipse turns the moon's own halo copper too, so no white glow washes the red disc out.
        c += sunColor * mix(vec3(1.0), vec3(0.85, 0.22, 0.1), lunarEclipse) * (core + glow * (1.0 - 0.5 * lunarEclipse));
        c += sunColor * solarEclipse * solarEclipse * (1.0 - smoothstep(1.0, 1.6, length(q))) * step(0.0, dot(d, sunDir)) * (1.0 - covered) * 0.6;
        c = mix(c, c * 0.15, covered * solarEclipse);
        // The moon: the disc at the night light's direction, lit up to the terminator for its phase.
        if (stars > 0.0 && inDisc > 0.0) {
          float w = sqrt(max(1.0 - q.y * q.y, 0.0));
          float k = cos(6.2831853 * moonPhase) * w;
          float x = q.x * HEMI;
          float lit = moonPhase < 0.5 ? smoothstep(k - 0.06, k + 0.06, x) : 1.0 - smoothstep(-k - 0.06, -k + 0.06, x);
          // A blood moon is deep copper, lighter at the limb nearest the edge of the Earth's shadow.
          float limb = smoothstep(-0.9, 1.0, q.x * HEMI + 0.35 * q.y);
          vec3 bloodCol = mix(vec3(0.4, 0.04, 0.02), vec3(0.88, 0.2, 0.06), limb);
          vec3 moonCol = mix(vec3(0.95, 0.95, 0.88), bloodCol, lunarEclipse);
          float bright = mix(1.6, 1.0, lunarEclipse);
          vec3 earthshine = c * 0.55 + vec3(0.02, 0.025, 0.04);
          c = mix(c, mix(earthshine, moonCol * bright, lit), inDisc * stars);
        }
        if (stars > 0.0) c += mix(vec3(0.75, 0.8, 1.0), vec3(0.7, 0.14, 0.05), lunarEclipse) * pow(s, 400.0) * 0.6 * stars * (1.0 - step(moonPhase, 0.01)) * (1.0 - 0.6 * lunarEclipse);
        if (stars > 0.0 && h > 0.04) {
          vec3 p = d * 170.0;
          vec3 cell = floor(p);
          float r = hash31(cell);
          float twinkle = step(0.965, r) * smoothstep(0.42, 0.0, length(fract(p) - 0.5));
          c += vec3(0.85, 0.9, 1.0) * twinkle * (0.55 + 0.9 * fract(r * 91.7)) * stars * smoothstep(0.04, 0.3, h);
        }
#ifdef CLOUDS
        // Cover is 0 (a few scattered clouds) to 1 (overcast). The clouds hide the sun and stars under them, lit on the
        // sun's side and grey underneath, and never drop below a floor, so a storm cloud reads grey rather than black.
        if (cover > 0.0 && h > 0.0) {
          vec2 uv = d.xz / (h + 0.18) * CLOUD_SCALE + vec2(drift, drift * 0.35);
          float n = cloudNoise(uv);
          float dens = smoothstep(cloudThresh, cloudThresh + CLOUD_EDGE, n) * smoothstep(0.0, 0.16, h);
          float sunward = 0.5 + 0.5 * dot(d, sunDir);
          // The deck takes the sky between the top and the horizon, so a night deck stays dark; only a bright sky whitens its lit side.
          vec3 base = mix(top, horizon, 0.5);
          float bright = clamp(dot(horizon, vec3(0.3, 0.59, 0.11)) / CLOUD_LIT_FULL_LUMA, 0.0, 1.0);
          float white = 0.55 * smoothstep(0.4, 1.0, bright);
          vec3 lit = mix(base * 1.3, vec3(1.0), white) * (0.9 + 0.3 * sunward);
          vec3 shade = base * 0.6 + vec3(0.02);
          vec3 cloudCol = max(mix(shade, lit, clamp(0.3 + n * 0.9, 0.0, 1.0)), vec3(0.04));
          cloudCol += vec3(1.0, 0.93, 0.8) * pow(s, 6.0) * 0.25 * cover * (1.0 - stars);
          c = mix(c, cloudCol, dens);
        }
#endif
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Distant silhouettes: mountains for Forja, a skyline for the office. */
function horizon(map: MapDef): THREE.Object3D {
  const g = new THREE.Group();
  const seedRand = (s: number) => () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const r = seedRand(map.id.length * 7919 + 13);
  if (map.id === 'escritorio') {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: '#8a9bb3', roughness: 1 });
    const count = 140;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.05;
      const rad = 3400 + r() * 2200;
      const w = 160 + r() * 380;
      const h = 300 + r() ** 2 * 2200;
      m4.compose(
        new THREE.Vector3(Math.cos(a) * rad, -40, Math.sin(a) * rad),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * Math.PI, 0)),
        new THREE.Vector3(w, h, 160 + r() * 300),
      );
      inst.setMatrixAt(i, m4);
    }
    g.add(inst);
    return g;
  }
  for (const [rad, col, amp] of [
    [5600, '#5a4560', 1300],
    [4300, '#3a2f3d', 800],
  ] as const) {
    const n = 160;
    const pos: number[] = [];
    const idx: number[] = [];
    let hPrev = 0.5;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      hPrev = Math.max(0.15, Math.min(1, hPrev + (r() - 0.5) * 0.5));
      const h = i === n ? pos[1 + 3 * 1] : hPrev * amp + 150;
      const x = Math.cos(a) * rad;
      const z = Math.sin(a) * rad;
      pos.push(x, -60, z, x, h, z);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide }));
    g.add(mesh);
  }
  return g;
}

/** Opacity of a map light's halo in daylight; the night look raises it. */
const GLOW_OPACITY = 0.55;

function glowSprite(color: string): THREE.SpriteMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.2, color);
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: GLOW_OPACITY });
}

export function buildWorld(map: MapDef, scene: THREE.Scene, profile: QualityProfile): WorldView {
  const group = new THREE.Group();
  const buckets = new Map<Look, Bucket>();
  const materials = new Map<Look, THREE.Material>();

  const pools = map.erupts ? createLavaPools(map, profile.lavaDetail) : undefined;
  if (pools) group.add(pools.mesh);
  const lifts = flushLifts(map.boxes);
  // With a storey below the ground, the ground is also somebody's ceiling.
  const hasBasement = map.floors.some((floor) => floor.y < 0);
  for (const b of map.boxes) {
    if (pools && b.mat === 'lava' && b.min.y === PLATFORM_TOP) continue;
    if (!b.visible || b.mat === 'clip') continue;
    const look: Look = b.duct ? 'duct' : b.mat === 'phoneScreen' ? PHONE_LOOKS[pictureOf(b.min)] : b.mat;
    let bk = buckets.get(look);
    if (!bk) {
      bk = { pos: [], nrm: [], uv: [], col: [], idx: [] };
      buckets.set(look, bk);
    }
    const scale = look === 'duct' ? TEX_SCALE.metal ?? 128 : isBrandMat(look) || isPhoneScreenLook(look) ? 0 : TEX_SCALE[look] ?? 128;
    const tint = b.tint === undefined ? WHITE : TINT.set(b.tint);
    const h = b.max.y - b.min.y;
    for (const f of FACES) {
      if (f.n[1] === -1 && b.min.y <= 0.01 && !hasBasement) continue; // never visible
      const base = bk.pos.length / 3;
      const verts = f.v(b);
      const lift = liftOf(lifts, b, f.n);
      verts.forEach((p, ci) => {
        bk.pos.push(p[0] + f.n[0] * lift, p[1] + f.n[1] * lift, p[2] + f.n[2] * lift);
        bk.nrm.push(f.n[0], f.n[1], f.n[2]);
        const [u, v] = faceUV(f.n, p, scale, b, ci);
        bk.uv.push(u, v);
        // cheap ambient occlusion: darken the bottom of vertical faces
        let ao = 1;
        if (f.n[1] === 0 && b.mat !== 'ground' && b.mat !== 'sand' && b.mat !== 'carpet') ao = p[1] <= b.min.y + 0.01 ? (h > 120 ? 0.62 : 0.72) : 1;
        if (f.n[1] === -1) ao = 0.55;
        bk.col.push(ao * tint.r, ao * tint.g, ao * tint.b);
      });
      bk.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  const volcanoSurfaces: VolcanoSurface[] = [];
  for (const [mat, bk] of buckets) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(bk.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(bk.nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(bk.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(bk.col, 3));
    geo.setIndex(bk.idx);
    geo.computeBoundingSphere();
    const material = materialFor(mat, map.id === 'shopping-natal', map.theme.accent, profile.lavaDetail);
    materials.set(mat, material);
    const mesh = new THREE.Mesh(geo, material);
    const caster = !isBrandMat(mat) && !isPhoneScreenLook(mat) && !['glass', 'water', 'ice', 'lava', 'lime', 'lamp', 'glow', 'screen', 'carpet', 'eitri', 'logo'].includes(mat) && (mat !== 'ground' || hasBasement);
    mesh.castShadow = caster;
    mesh.receiveShadow = mat !== 'lime' && mat !== 'glass' && mat !== 'water' && mat !== 'ice' && mat !== 'lava';
    if (mat === 'glass' || mat === 'water' || mat === 'ice') mesh.renderOrder = 5;
    if (mat === 'lava' || mat === 'basalt') volcanoSurfaces.push({ look: mat, mesh });
    group.add(mesh);
  }

  const props = buildProps(map.props, (mat) => materials.get(mat), profile, map.lifts);
  group.add(props.group);
  const barriers = map.barriers ? new BarrierView(map.barriers) : undefined;
  const baseCards = map.access ? new BaseCardsView() : undefined;
  if (baseCards) group.add(baseCards.group);
  if (barriers) group.add(barriers.group);
  const vehicles = map.scenery ? new VehiclesView(map.scenery.vehicles, profile) : undefined;
  let mineFailure: MineFailureView | null = null;
  const doorLamps = map.barriers && barriers ? new DoorPanelLamps(map.barriers, barriers.group) : undefined;
  const stutter = map.access ? new PowerStutter() : undefined;
  /** While the lamps stutter, whether the power reads as on; null leaves it to the snapshot. */
  let stutterPowered: boolean | null = null;
  let doorSeconds = 0;
  const dorm = map.id === 'base' ? new BaseDormView() : undefined;
  if (dorm) group.add(dorm.group);
  const furniture = map.id === 'base' ? new BaseFurnitureView(profile.furnitureDetail) : undefined;
  if (furniture) group.add(furniture.group);
  const dressing = map.id === 'base' ? new BaseDressingView() : undefined;
  if (dressing) group.add(dressing.group);
  const yard = map.id === 'base' ? new BaseYardView(map.boxes, profile) : undefined;
  if (yard) group.add(yard.group);
  const mineDressing = map.id === 'base' ? new MineDressingView() : undefined;
  if (mineDressing) group.add(mineDressing.group);
  const desert = map.id === 'base' ? new BaseDesertView(profile) : undefined;
  if (desert) group.add(desert.group);
  let desertPowered = true;
  const doorSigns = map.barriers?.some((door) => door.card) ? new DoorSignsView(map.barriers) : undefined;
  if (doorSigns) group.add(doorSigns.mesh);
  let cryo: BaseCryoView | undefined;
  function setCryoQuality(quality: QualityProfile): void {
    if (!map.hazards || quality.cryoDetail === (cryo !== undefined)) {
      cryo?.setQuality(quality);
      return;
    }
    if (cryo) group.remove(cryo.group);
    cryo?.dispose();
    cryo = quality.cryoDetail ? new BaseCryoView(map.hazards, quality) : undefined;
    if (cryo) group.add(cryo.group);
  }
  setCryoQuality(profile);
  const signsAndLamps = map.scenery ? new SceneryView(map.scenery, profile) : undefined;
  if (vehicles) group.add(vehicles.group);
  if (signsAndLamps) group.add(signsAndLamps.group);

  // The night look scales every emissive; the neon ones also take the eruption's blink (`setVolcano`), on top of the night.
  const emissives: { mat: THREE.MeshStandardMaterial; base: number }[] = [];
  const neonStrips: NeonStrip[] = [];
  for (const [look, material] of materials) {
    if (material instanceof THREE.MeshStandardMaterial && material.emissiveIntensity > 0 && material.emissive.getHex() !== 0) {
      if (NEON_LOOKS.has(look)) neonStrips.push(neonStrip(material));
      else emissives.push({ mat: material, base: material.emissiveIntensity });
    }
  }
  let glowLook = 1;
  /** The share of the ordinary glows that is on: 1 with the power, a twentieth in a blackout (`lightShare`). */
  let blackoutShare = 1;
  /** The share of the ambient light that is on, lower in a blackout so that closed rooms go dark (`ambientLightShare`). */
  let ambientShare = 1;
  let lastLook: DayLook | undefined;
  let neonScale = 1;

  // glow at map light points
  const halos: THREE.SpriteMaterial[] = [];
  for (const l of map.lights) {
    const halo = glowSprite(l.color);
    clipHaloToBand(halo, lightBand(map.boxes, l));
    halos.push(halo);
    const s = new THREE.Sprite(halo);
    s.position.set(l.x, l.y, l.z);
    s.scale.set(HALO_REACH_UNITS * 2, HALO_REACH_UNITS * 2, 1);
    group.add(s);
  }

  const haloIsEmergency = map.lights.map((light) => isEmergencyLight(light.color));
  /** Writes the glows of a look, dimmed by the blackout: the emergency lamps keep their level. */
  function writeGlows(look: DayLook): void {
    hemi.intensity = look.hemiIntensity * ambientShare;
    for (const e of emissives) e.mat.emissiveIntensity = e.base * look.glow * blackoutShare;
    for (const strip of neonStrips) lightNeon(strip, look.glow * blackoutShare, neonScale);
    halos.forEach((halo, i) => {
      halo.opacity = Math.min(1, GLOW_OPACITY * look.glow * look.halo * (haloIsEmergency[i] ? 1 : blackoutShare));
    });
  }

  const t = map.theme;
  let snow: SnowView | undefined;
  function setSnowQuality(quality: QualityProfile): void {
    if (t.snow && quality.fallingSnow) {
      if (snow) return;
      snow = new SnowView(t.snow);
      group.add(snow.mesh);
    } else {
      snow?.dispose();
      snow = undefined;
    }
  }
  setSnowQuality(profile);
  let weather: WeatherView | undefined;
  let dustDevils = map.weather === 'desert' ? new DustDevilsView(map, profile.dustDevilDust) : undefined;
  if (dustDevils) group.add(dustDevils.root);
  let weatherClockMs = 0;
  let weatherShare = 0;
  let weatherLevels: WeatherMix | null = null;
  // Reuse the reach grid across the graphics tiers that draw rain or snow.
  let reachGrid: RainReach | undefined;
  /** The grid is built the first time a tier that shows rain or snow on surfaces asks, so performance never builds it. */
  function reachFor(quality: QualityProfile): RainReach | undefined {
    if (!map.weather || !needsRainReach(quality)) return undefined;
    reachGrid ??= rainReach(map.boxes, map.bounds);
    return reachGrid;
  }
  function setWeatherQuality(quality: QualityProfile): void {
    const reach = reachFor(quality);
    const share = reach ? quality.weatherParticles : 0;
    if (share === weatherShare) return;
    weather?.dispose();
    weather = (share > 0 || quality.hailParticles > 0) && reach ? new WeatherView(share, map.bounds, reach, quality.hailParticles) : undefined;
    if (weather) group.add(weather.root);
    weatherShare = share;
  }
  setWeatherQuality(profile);
  let wet: WetGround | undefined;
  let wetPuddles = false;
  function setWetQuality(quality: QualityProfile): void {
    const reach = reachFor(quality);
    const wanted = reach !== undefined && quality.wetGround;
    if (wanted && wet && wetPuddles === quality.wetPuddles) return;
    wet?.dispose();
    wet = reach && wanted ? new WetGround(reach, materials.values(), quality.wetPuddles) : undefined;
    wetPuddles = quality.wetPuddles;
  }
  setWetQuality(profile);
  let lavaDetail = profile.lavaDetail;
  function setLavaQuality(quality: QualityProfile): void {
    if (quality.lavaDetail === lavaDetail) return;
    lavaDetail = quality.lavaDetail;
    if (pools) {
      pools.mesh.material.defines.LAVA_DETAIL = lavaDetail;
      pools.mesh.material.needsUpdate = true;
    }
    // The wet ground hooks the materials it was built with: it lets go here and `setWetQuality` hooks the new ones.
    wet?.dispose();
    wet = undefined;
    remakeVolcanoSurfaces(volcanoSurfaces, materials, lavaDetail);
  }
  let groundHits: GroundHitsView | undefined;
  let hitsShare = 0;
  function setHitsQuality(quality: QualityProfile): void {
    const reach = reachFor(quality);
    const share = reach ? quality.groundHits : 0;
    if (share === hitsShare) return;
    groundHits?.dispose();
    groundHits = share > 0 && reach ? new GroundHitsView(reach, share) : undefined;
    if (groundHits) group.add(groundHits.root);
    hitsShare = share;
  }
  setHitsQuality(profile);
  const dome = skyDome(map, profile.skyClouds);
  let skyClouds = profile.skyClouds;
  function setSkyQuality(quality: QualityProfile): void {
    if (quality.skyClouds === skyClouds) return;
    skyClouds = quality.skyClouds;
    const previous = dome.mesh.material as THREE.Material;
    dome.mesh.material = skyMaterial(dome.uniforms, skyClouds);
    previous.dispose();
  }
  const sky = dome.mesh;
  group.add(sky);
  const scenery = horizon(map);
  group.add(scenery);
  const silhouettes: { mat: THREE.MeshBasicMaterial; base: THREE.Color }[] = [];
  scenery.traverse((o) => {
    const mat = (o as THREE.Mesh).material;
    if (mat instanceof THREE.MeshBasicMaterial) silhouettes.push({ mat, base: mat.color.clone() });
  });

  const hemi = new THREE.HemisphereLight(t.hemiSky, t.hemiGround, t.hemiIntensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(t.sun, t.sunIntensity);
  const sd = new THREE.Vector3(t.sunDir.x, t.sunDir.y, t.sunDir.z).normalize();
  sun.position.copy(sd).multiplyScalar(2500);
  const cam = sun.shadow.camera;
  cam.left = -1100;
  cam.right = 1100;
  cam.top = 1100;
  cam.bottom = -1100;
  cam.near = 100;
  cam.far = 6000;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 1.2;
  applyShadowQuality(sun, profile);
  group.add(sun);
  group.add(sun.target);

  const fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
  scene.fog = fog;
  scene.add(group);

  return {
    group,
    sky,
    sun,
    hemi,
    fog,
    sunDir: sd,
    applyLook(look) {
      const u = dome.uniforms;
      u.top.value.copy(look.skyTop);
      u.horizon.value.copy(look.skyHorizon);
      u.bottom.value.copy(look.skyBottom);
      u.sunColor.value.copy(look.sun);
      u.sunDir.value.copy(look.sunDir);
      u.stars.value = look.stars;
      hemi.color.copy(look.hemiSky);
      hemi.groundColor.copy(look.hemiGround);
      sun.color.copy(look.sun);
      sun.intensity = look.sunIntensity;
      sd.copy(look.sunDir);
      fog.color.copy(look.fog);
      fog.near = look.fogNear;
      fog.far = look.fogFar;
      glowLook = look.glow;
      lastLook = look;
      writeGlows(look);
      props.setLight(look.halo);
      desert?.setDarkness(Math.min(1, look.stars));
      for (const s of silhouettes) s.mat.color.copy(s.base).multiplyScalar(look.scenery);
    },
    setClouds(cover, drift) {
      dome.uniforms.cover.value = cover;
      dome.uniforms.drift.value = drift;
      dome.uniforms.cloudThresh.value = cloudThreshold(cover);
    },
    setSky(moon, lunarEclipse, solarEclipse, solarProgress) {
      const u = dome.uniforms;
      u.moonPhase.value = MOON_LUNATION[moon];
      u.lunarEclipse.value = lunarEclipse;
      u.solarEclipse.value = solarEclipse;
      u.solarProgress.value = solarProgress;
    },
    setVolcano(frame, camera) {
      pools?.update(frame.eruption, frame.nowMs, frame.lastFloodEndMs);
      setVolcanoFrame({ time: frame.time, flood: frame.flood, glow: frame.glow, pixelScale: pixelScaleOf(camera, frame.viewportHeightPx) });
      neonScale = frame.neon;
      for (const strip of neonStrips) lightNeon(strip, glowLook, neonScale);
      props.setNeon(frame.neon);
      const vent = map.props.find((prop) => prop.kind === 'volcanoSmoke');
      wet?.setSoot(frame.soot, vent?.kind === 'volcanoSmoke' ? { x: vent.x, y: vent.y, z: vent.z } : undefined);
      props.setEruptionSmoke(frame.smoke, camera.position);
    },
    setDrains: (clock) => props.setDrains(clock),
    startAlarm: (seconds) => props.startAlarm(seconds),
    setAlert: (on) => props.setAlert(on),
    setLiftTrips(trips) {
      props.setLiftTrips(trips);
    },
    setLyingCards(items) {
      baseCards?.sync(items);
    },
    setMineFailure(failure) {
      mineFailure = failure;
    },
    setBlackout(ms, dt, seconds) {
      const frame = stutter?.update(ms, dt, seconds);
      stutterPowered = frame?.stuttering ? frame.powered : null;
      const share = frame?.lightShare ?? lightShare(ms);
      const lit = stutterPowered ?? ms <= 0;
      furniture?.update(lit, share);
      desertPowered = lit;
      desert?.setPowered(lit);
      if (share === blackoutShare) return;
      blackoutShare = share;
      ambientShare = frame?.ambientShare ?? ambientLightShare(ms);
      dorm?.update(ms <= 0, share);
      if (lastLook) writeGlows(lastLook);
    },
    setBarriers(states, serverTick, powered) {
      const lit = stutterPowered ?? powered;
      doorSeconds = serverTick / TICK_RATE;
      barriers?.update(states, serverTick, lit);
      doorLamps?.update(states, doorSeconds, lit);
      vehicles?.update(serverTick, lit);
      signsAndLamps?.update(serverTick, lit, mineFailure);
      desertPowered = lit;
      desert?.update(serverTick, lit);
    },
    refuseBarrier(index) {
      doorLamps?.refuse(index, doorSeconds);
    },
    breakBarrier(index) {
      doorLamps?.markBroken(index);
    },
    setNitrogen(nitrogen, dt, seconds) {
      cryo?.update(nitrogen, dt, seconds);
    },
    watching: () => props.watching(),
    watch(people, clear) {
      props.watch(people, clear);
    },
    update(dt, serverTick, camera, look) {
      props.update(dt, serverTick);
      desert?.update(serverTick, desertPowered);
      if (camera) snow?.update(dt, camera);
      yard?.update(dt);
      if (camera && weatherLevels) {
        weather?.update(dt, camera, weatherLevels);
        dustDevils?.update(weatherClockMs, weatherLevels.dustDevil);
      }
      if (weatherLevels) wet?.update(look?.seconds ?? dt, weatherLevels.rain);
      if (camera && weatherLevels) groundHits?.update(dt, camera, weatherLevels, weatherLevels.wind, wet?.soaked ?? 0, look);
    },
    setQuality(next) {
      props.setQuality(next);
      vehicles?.setQuality(next);
      signsAndLamps?.setQuality(next);
      desert?.setQuality(next);
      yard?.setQuality(next);
      setCryoQuality(next);
      furniture?.setQuality(next.furnitureDetail);
      setSnowQuality(next);
      setWeatherQuality(next);
      if (map.weather === 'desert' && dustDevils?.detail !== next.dustDevilDust) {
        dustDevils?.dispose();
        dustDevils = new DustDevilsView(map, next.dustDevilDust);
        group.add(dustDevils.root);
      }
      setLavaQuality(next);
      setWetQuality(next);
      setHitsQuality(next);
      setSkyQuality(next);
    },
    setWeather(mix, snowCover, clockMs = weatherClockMs) {
      weatherClockMs = clockMs;
      weatherLevels = mix;
      wet?.setSnow(snowCover);
    },
    dispose() {
      barriers?.dispose();
      vehicles?.dispose();
      doorLamps?.dispose();
      dorm?.dispose();
      furniture?.dispose();
      dressing?.dispose();
      yard?.dispose();
      mineDressing?.dispose();
      desert?.dispose();
      doorSigns?.dispose();
      cryo?.dispose();
      signsAndLamps?.dispose();
      baseCards?.dispose();
      snow?.dispose();
      snow = undefined;
      weather?.dispose();
      weather = undefined;
      dustDevils?.dispose();
      dustDevils = undefined;
      wet?.dispose();
      wet = undefined;
      groundHits?.dispose();
      groundHits = undefined;
      scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (mat) {
          for (const mm of Array.isArray(mat) ? mat : [mat]) {
            for (const v of Object.values(mm)) if (v instanceof THREE.Texture) v.dispose();
            mm.dispose();
          }
        }
      });
    },
  };
}

/**
 * Turns the sun's shadows on or off and resizes their map. Safe to call while
 * playing: three recompiles lit materials when the number of shadow casters changes.
 */
export function applyShadowQuality(sun: THREE.DirectionalLight, profile: QualityProfile): void {
  sun.castShadow = profile.shadows;
  if (sun.shadow.mapSize.x === profile.shadowMapPx) return;
  sun.shadow.mapSize.set(profile.shadowMapPx, profile.shadowMapPx);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
}

/** Keeps a crisp shadow frustum centred on the player, snapped to texels to avoid shimmering. */
export function followShadow(sun: THREE.DirectionalLight, x: number, z: number, dir: THREE.Vector3): void {
  const texel = 2200 / sun.shadow.mapSize.x;
  const sx = Math.round(x / texel) * texel;
  const sz = Math.round(z / texel) * texel;
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx + dir.x * 2500, dir.y * 2500, sz + dir.z * 2500);
}
