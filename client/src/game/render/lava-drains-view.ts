import * as THREE from 'three';
import type { LavaDrain } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { DRAIN_WELL_UNITS, drainLayout, type DrainBox } from './lava-drain-layout.ts';
import { drainLookInto, type ArrivalAt, type DrainClock, type DrainLook } from './lava-drain-look.ts';
import {
  DRAIN_OPENING_UNITS,
  DRAIN_STREAM_TOP_UNITS,
  drainStreams,
  streamShape,
  type DrainStream,
} from './lava-drain-streams.ts';

/**
 * The lava grates of the Vulcão, flush with the ground: a concrete collar, a worn iron frame and bars a unit high, and
 * the shaft below them. The ground is one solid box, so the shaft cannot be cut into it; its depth is drawn as a black
 * opening that the glow lights from within, a sprite that sinks (shrinks) as the lava runs off. While the yard's
 * lava runs off into the grates (`eruption-lava.ts`), streams drop through the gaps and end one by one.
 * Every part is instanced or one mesh per drain, and nothing is allocated per frame. Falling lava (the streams) is built on high and low; the soot over the grate (smoke) is built on high only. Performance keeps the static
 * grate and changes its colour and glow only.
 */
export interface LavaDrainsView {
  readonly object: THREE.Group;
  update(dt: number): void;
  setQuality(profile: QualityProfile): void;
  setDrains(clock: DrainClock, arrivalMsAt: ArrivalAt): void;
}

/** Tuning values, units and cycles per second. */
const OPENING_UNITS = DRAIN_OPENING_UNITS;
const GLOW_LAYER_UNITS = 0.1;
const IRON_HEAT_EMISSIVE = 1.4;
const SMOKE_HEIGHT_UNITS = 6;
const FALLBACK_LAVA = 0xff5a10;

const dummy = new THREE.Object3D();

interface Smoke {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.MeshBasicMaterial;
}

interface Flow {
  readonly streams: THREE.InstancedMesh;
  /** Each stream with the index of its grate. */
  readonly streamList: readonly { readonly stream: DrainStream; readonly drain: number }[];
  readonly material: THREE.Material;
}

// The shaft is seen as a box under the opening: each pixel's view ray goes down into it and shows the wall or the floor it
// reaches, lit by the glow at that depth. The glow sinks as the lava runs off, and stays faint and deep when quiet.
const WELL_VERTEX = `
// The grate's own glow and sink.
attribute vec2 aLook;
varying vec3 vWorld;
varying vec4 vBounds;
varying vec2 vLook;
void main() {
  vLook = aLook;
  vec4 centre = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 ax = (modelMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 1.0)).xyz - centre.xyz;
  vec3 az = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 1.0, 1.0)).xyz - centre.xyz;
  vBounds = vec4(centre.x - 0.5 * length(ax), centre.z - 0.5 * length(az), centre.x + 0.5 * length(ax), centre.z + 0.5 * length(az));
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const WELL_FRAGMENT = `
uniform float uDepth;
varying vec3 vWorld;
varying vec4 vBounds;
varying vec2 vLook;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float uGlow = vLook.x;
  float uSink = vLook.y;
  vec3 dir = normalize(vWorld - cameraPosition);
  vec3 safeDir = dir + vec3(equal(dir, vec3(0.0))) * 1e-5;
  vec3 lo = vec3(vBounds.x, -uDepth, vBounds.y);
  vec3 hi = vec3(vBounds.z, vWorld.y, vBounds.w);
  // The ray enters at the opening and leaves the shaft through a wall or the floor.
  vec3 far = max((lo - vWorld) / safeDir, (hi - vWorld) / safeDir);
  float t = min(min(far.x, far.y), far.z);
  vec3 p = vWorld + dir * t;
  bool floorHit = far.y <= t + 1e-4;
  float share = clamp(-p.y / uDepth, 0.0, 1.0);
  float centre = 0.9 * uSink;
  float width = 0.3 + 0.5 * (1.0 - uSink);
  // Squared by hand: GLSL's pow is undefined for a negative base.
  float off = (share - centre) / width;
  float glow = exp(-off * off);
  float grain = noise(p.xz * 0.9 + vec2(p.y * 0.4, 0.0));
  vec3 hot = vec3(1.0, 0.36, 0.08);
  vec3 col;
  if (floorHit) col = hot * uGlow * (0.7 + 0.6 * grain);
  else col = vec3(0.05, 0.035, 0.03) + hot * uGlow * glow * (0.5 + 0.7 * grain);
  gl_FragColor = vec4(col, 1.0);
}
`;

// A stream is lit yellow where it folds over the edge and red where it runs down into the shaft.
const STREAM_VERTEX = `
varying float vY;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vY = world.y;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const STREAM_FRAGMENT = `
uniform float uTop;
varying float vY;
void main() {
  float t = smoothstep(0.0, uTop, vY);
  gl_FragColor = vec4(mix(vec3(0.5, 0.05, 0.01), vec3(1.0, 0.86, 0.36), t), 1.0);
}
`;

/** The iron's heat is per instance, so each grate reddens when the lava is on it, in the one draw call they share. */
function heatPerInstance(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float aHeat;\nvarying float vHeat;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
    shader.fragmentShader = `varying float vHeat;\n${shader.fragmentShader}`.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vHeat;');
  };
  material.customProgramCacheKey = () => 'lava-drain-heat';
}

/** When the whole grate is under the lava: the front's arrival at its farthest corner. */
function coveredMs(drain: LavaDrain, arrivalMsAt: ArrivalAt): number {
  const [x, z] = [drain.width / 2, drain.depth / 2];
  return Math.max(
    arrivalMsAt(drain.x - x, drain.z - z), arrivalMsAt(drain.x + x, drain.z - z),
    arrivalMsAt(drain.x - x, drain.z + z), arrivalMsAt(drain.x + x, drain.z + z),
  );
}

function instanceAttribute(mesh: THREE.InstancedMesh, name: string, size: number): THREE.InstancedBufferAttribute {
  const attribute = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * size), size);
  attribute.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.setAttribute(name, attribute);
  return attribute;
}

export function buildLavaDrains(drains: readonly LavaDrain[], profile: QualityProfile, lava: THREE.Material | undefined): LavaDrainsView | null {
  if (drains.length === 0) return null;
  const layouts = drains.map(drainLayout);
  const floors: DrainBox[] = layouts.map((layout) => layout.floor);

  // Cold iron is grey with lighter edges, so the bars read apart from the black opening; the heat only adds to it.
  const ironMaterial = new THREE.MeshStandardMaterial({ color: 0x6a6a70, roughness: 0.45, metalness: 0.6, emissive: 0xff4a12, emissiveIntensity: IRON_HEAT_EMISSIVE });
  heatPerInstance(ironMaterial);
  const collarMaterial = new THREE.MeshStandardMaterial({ color: 0x7d786e, roughness: 1 });
  const openingMaterial = new THREE.ShaderMaterial({ uniforms: { uDepth: { value: DRAIN_WELL_UNITS } }, vertexShader: WELL_VERTEX, fragmentShader: WELL_FRAGMENT });

  const object = new THREE.Group();
  const iron = instanced('lavaDrainIron', layouts.reduce((n, l) => n + l.rim.length + l.bars.length, 0), ironMaterial);
  layouts.flatMap((l) => [...l.rim, ...l.bars]).forEach((box, i) => place(iron, i, box.x, GLOW_LAYER_UNITS / 2, box.z, box.sx, 1, box.sz));
  const collars = instanced('lavaDrainCollar', layouts.reduce((n, l) => n + l.collar.length, 0), collarMaterial);
  layouts.flatMap((l) => l.collar).forEach((box, i) => place(collars, i, box.x, 0.3, box.z, box.sx, 0.6, box.sz));
  const openings = instanced('lavaDrainOpening', drains.length, openingMaterial);
  floors.forEach((f, i) => place(openings, i, f.x, OPENING_UNITS / 2, f.z, f.sx, OPENING_UNITS, f.sz));

  object.add(iron, collars, openings);

  const heats = instanceAttribute(iron, 'aHeat', 1);
  const glows = instanceAttribute(openings, 'aLook', 2);
  const ironCounts = layouts.map((l) => l.rim.length + l.bars.length);
  const quiet: DrainClock = { floodMs: null, sinceFloodMs: Infinity, ranMs: 0, nowMs: 0 };
  const looks: DrainLook[] = drains.map(() => drainLookInto({ heat: 0, falling: 0, sink: 1, smoke: 0, glow: 0 }, quiet, 0));
  // The soot shares one material, so the first grate's look serves every grate.
  const look = looks[0];
  let moves = false;
  let flow: Flow | null = null;
  let smoke: Smoke | null = null;

  const makeFlow = (): Flow => {
    const streamList = layouts.flatMap((layout, drain) => drainStreams(layout).map((stream) => ({ stream, drain })));
    const streamMaterial = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: DRAIN_STREAM_TOP_UNITS } },
      vertexShader: STREAM_VERTEX,
      fragmentShader: STREAM_FRAGMENT,
    });
    const streams = instanced('lavaDrainStream', streamList.length, streamMaterial);
    streams.visible = false;
    object.add(streams);
    return { streams, streamList, material: streamMaterial };
  };

  const makeSmoke = (): Smoke => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ map: softSpriteTexture(), color: 0x6b6b6b, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.InstancedMesh(geometry, material, drains.length);
    mesh.name = 'lavaDrainSmoke';
    mesh.frustumCulled = false;
    floors.forEach((f, i) => place(mesh, i, f.x, SMOKE_HEIGHT_UNITS, f.z, f.sx * 1.2, 1, f.sz * 1.2));
    object.add(mesh);
    return { mesh, material };
  };

  const applyQuality = (next: QualityProfile): void => {
    moves = next.lavaDrainFlow;
    if (next.lavaDrainFlow && !flow) flow = makeFlow();
    if (!next.lavaDrainFlow && flow) flow = dropPart(object, flow.streams, flow.material);
    if (next.lavaDrainSmoke && !smoke) smoke = makeSmoke();
    if (!next.lavaDrainSmoke && smoke) smoke = dropPart(object, smoke.mesh, smoke.material);
  };

  // Each stream is written from the fall's share, so it breaks and ends at its own moment.
  const writeStreams = (flowing: Flow): void => {
    flowing.streamList.forEach(({ stream, drain }, i) => {
      // A grate the flood never reached has nothing to drain.
      const shape = looks[drain].falling > 0 ? streamShape(stream, looks[drain].sink) : null;
      if (!shape) place(flowing.streams, i, 0, 0, 0, 0, 0, 0);
      else place(flowing.streams, i, stream.x, (shape.bottom + DRAIN_STREAM_TOP_UNITS) / 2, stream.z, stream.sx * shape.scale, DRAIN_STREAM_TOP_UNITS - shape.bottom, stream.sz * shape.scale);
    });
    flowing.streams.instanceMatrix.needsUpdate = true;
  };

  // The grate is quiet until the volcano says otherwise: its glow sits deep down from the start, so the shaft reads as a well.
  const applyLook = (): void => {
    let bar = 0;
    looks.forEach((each, i) => {
      // Without the flow the glow stays deep, as on a quiet grate.
      const sink = moves ? each.sink : 1;
      // Quiet grates change nothing, so their buffers are not sent again. The arrays hold 32-bit floats.
      if (heats.getX(bar) !== Math.fround(each.heat)) {
        heats.array.fill(each.heat, bar, bar + ironCounts[i]);
        heats.needsUpdate = true;
      }
      bar += ironCounts[i];
      if (glows.getX(i) === Math.fround(each.glow) && glows.getY(i) === Math.fround(sink)) return;
      glows.setXY(i, each.glow, sink);
      glows.needsUpdate = true;
    });
    if (smoke) smoke.material.opacity = look.smoke;
  };
  applyQuality(profile);
  applyLook();

  return {
    object,
    update() {
      if (!flow) return;
      const falling = looks.some((each) => each.falling > 0);
      flow.streams.visible = falling;
      if (!falling) return;
      writeStreams(flow);
    },
    setQuality(next) {
      applyQuality(next);
      applyLook();
    },
    setDrains(clock, arrivalMsAt) {
      looks.forEach((each, i) => drainLookInto(each, clock, coveredMs(drains[i], arrivalMsAt)));
      applyLook();
    },
  };
}

function instanced(name: string, count: number, material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, count);
  mesh.name = name;
  mesh.frustumCulled = false;
  return mesh;
}

function place(mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number, sx: number, sy: number, sz: number): void {
  dummy.position.set(x, y, z);
  dummy.scale.set(sx, sy, sz);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
}

/** Takes a part off the group and frees its geometry, instance buffer and material. The smoke's sprite stays with its owner. */
function dropPart(object: THREE.Group, mesh: THREE.InstancedMesh, material: THREE.Material): null {
  object.remove(mesh);
  mesh.geometry.dispose();
  mesh.dispose();
  material.dispose();
  return null;
}
