import * as THREE from 'three';
import type { LavaDrain } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { DRAIN_WELL_UNITS, drainLayout, type DrainBox } from './lava-drain-layout.ts';
import { drainLookInto, type DrainClock, type DrainLook } from './lava-drain-look.ts';
import {
  DRAIN_OPENING_UNITS,
  DRAIN_SHEET_REACH_UNITS,
  DRAIN_SHEET_UNITS,
  DRAIN_STREAM_TOP_UNITS,
  drainStreams,
  sheetReachUnits,
  streamShape,
  type DrainStream,
} from './lava-drain-streams.ts';

/**
 * The lava grates of the Vulcão, flush with the ground: a concrete collar, a worn iron frame and bars a unit high, and
 * the shaft below them. The ground is one solid box, so the shaft cannot be cut into it; its depth is drawn as a black
 * opening that the glow lights from within, a sprite that sinks (shrinks) as the lava runs off. While the lava drains, a
 * sheet of it is pulled in over the ground from up to 60 units out, and streams drop through the gaps and end one by one.
 * Every part is instanced or one mesh per drain, and nothing is allocated per frame. Falling lava (the sheet and the
 * streams) is built on high and low; the soot over the grate (smoke) is built on high only. Performance keeps the static
 * grate and changes its colour and glow only.
 */
export interface LavaDrainsView {
  readonly object: THREE.Group;
  update(dt: number): void;
  setQuality(profile: QualityProfile): void;
  setVolcano(clock: DrainClock): void;
}

/** Tuning values, units and cycles per second. */
const OPENING_UNITS = DRAIN_OPENING_UNITS;
const GLOW_LAYER_UNITS = 0.1;
const IRON_HEAT_EMISSIVE = 1.4;
const SMOKE_HEIGHT_UNITS = 6;
const FALLBACK_LAVA = 0xff5a10;

const dummy = new THREE.Object3D();

/** The falling lava's uniforms, shared by every sheet so one frame sets them all. */
interface FlowUniforms {
  readonly uTime: { value: number };
  readonly uFront: { value: number };
  readonly uReach: { value: number };
  readonly uFalling: { value: number };
}

interface Flow {
  readonly sheets: THREE.Mesh[];
  readonly streams: THREE.InstancedMesh;
  readonly streamList: readonly DrainStream[];
  readonly uniforms: FlowUniforms;
  readonly materials: THREE.Material[];
}

// The sheet is lava on the ground outside the frame: its streaks run in toward the grate, bright at the lip and red further
// out, and it fades with the fall. Inside the frame it is discarded, so the bars and the streams are not covered.
const SHEET_VERTEX = `
varying vec2 vXZ;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vXZ = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const SHEET_FRAGMENT = `
uniform vec2 uCentre;
uniform vec2 uHalf;
uniform float uReach;
uniform float uFalling;
uniform float uTime;
varying vec2 vXZ;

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
  vec2 d = abs(vXZ - uCentre) - uHalf;
  float outside = max(d.x, d.y);
  if (outside <= 0.0) discard;
  // Along the rim: the coordinate that runs beside the side the point is out from.
  float along = d.x > d.y ? vXZ.y - uCentre.y : vXZ.x - uCentre.x;
  float reach = 1.0 - smoothstep(uReach - 8.0, uReach, outside);
  float streak = noise(vec2(along * 0.22, outside * 0.05 + uTime * 1.4));
  float fine = noise(vec2(along * 0.9, outside * 0.16 + uTime * 3.0));
  float lip = 1.0 - smoothstep(0.0, 4.0, outside);
  float heat = clamp(lip * 0.9 + streak * 0.5 + fine * 0.25 - outside * 0.008, 0.0, 1.0);
  vec3 col = mix(vec3(0.55, 0.06, 0.01), vec3(1.0, 0.84, 0.34), heat) * (0.7 + 0.5 * streak);
  gl_FragColor = vec4(col, reach * uFalling * 0.95);
}
`;

// The shaft is seen as a box under the opening: each pixel's view ray goes down into it and shows the wall or the floor it
// reaches, lit by the glow at that depth. The glow sinks as the lava runs off, and stays faint and deep when quiet.
const WELL_VERTEX = `
varying vec3 vWorld;
varying vec4 vBounds;
void main() {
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
uniform float uGlow;
uniform float uSink;
varying vec3 vWorld;
varying vec4 vBounds;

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
  float glow = exp(-pow((share - centre) / width, 2.0));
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

export function buildLavaDrains(drains: readonly LavaDrain[], profile: QualityProfile, lava: THREE.Material | undefined): LavaDrainsView | null {
  if (drains.length === 0) return null;
  const layouts = drains.map(drainLayout);
  const floors: DrainBox[] = layouts.map((layout) => layout.floor);

  // Cold iron is grey with lighter edges, so the bars read apart from the black opening; the heat only adds to it.
  const ironMaterial = new THREE.MeshStandardMaterial({ color: 0x6a6a70, roughness: 0.45, metalness: 0.6, emissive: 0xff4a12, emissiveIntensity: 0 });
  const collarMaterial = new THREE.MeshStandardMaterial({ color: 0x7d786e, roughness: 1 });
  const wellUniforms = { uDepth: { value: DRAIN_WELL_UNITS }, uGlow: { value: 0 }, uSink: { value: 1 } };
  const openingMaterial = new THREE.ShaderMaterial({ uniforms: wellUniforms, vertexShader: WELL_VERTEX, fragmentShader: WELL_FRAGMENT });
  const smokeMaterial = new THREE.MeshBasicMaterial({ map: softSpriteTexture(), color: 0x6b6b6b, transparent: true, opacity: 0, depthWrite: false });

  const object = new THREE.Group();
  const iron = instanced('lavaDrainIron', layouts.reduce((n, l) => n + l.rim.length + l.bars.length, 0), ironMaterial);
  layouts.flatMap((l) => [...l.rim, ...l.bars]).forEach((box, i) => place(iron, i, box.x, GLOW_LAYER_UNITS / 2, box.z, box.sx, 1, box.sz));
  const collars = instanced('lavaDrainCollar', layouts.reduce((n, l) => n + l.collar.length, 0), collarMaterial);
  layouts.flatMap((l) => l.collar).forEach((box, i) => place(collars, i, box.x, 0.3, box.z, box.sx, 0.6, box.sz));
  const openings = instanced('lavaDrainOpening', drains.length, openingMaterial);
  floors.forEach((f, i) => place(openings, i, f.x, OPENING_UNITS / 2, f.z, f.sx, OPENING_UNITS, f.sz));

  object.add(iron, collars, openings);

  const look: DrainLook = drainLookInto({ heat: 0, falling: 0, sink: 1, smoke: 0, glow: 0, front: 0 }, { phase: 'quiet', sinceFloodMs: Infinity, nowMs: 0 });
  let moves = false;
  let flow: Flow | null = null;
  let smoke: THREE.InstancedMesh | null = null;

  const makeFlow = (): Flow => {
    const uniforms: FlowUniforms = { uTime: { value: 0 }, uFront: { value: 0 }, uReach: { value: sheetReachUnits(0) }, uFalling: { value: 0 } };
    const sheets = layouts.map((layout, i) => {
      const drain = drains[i];
      const material = new THREE.ShaderMaterial({
        uniforms: {
          ...uniforms,
          uCentre: { value: new THREE.Vector2(drain.x, drain.z) },
          uHalf: { value: new THREE.Vector2(drain.width / 2, drain.depth / 2) },
        },
        vertexShader: SHEET_VERTEX,
        fragmentShader: SHEET_FRAGMENT,
        transparent: true,
        depthWrite: false,
      });
      const geometry = new THREE.PlaneGeometry(drain.width + 2 * DRAIN_SHEET_REACH_UNITS, drain.depth + 2 * DRAIN_SHEET_REACH_UNITS);
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(drain.x, DRAIN_SHEET_UNITS, drain.z);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = 'lavaDrainSheet';
      mesh.frustumCulled = false;
      mesh.visible = false;
      object.add(mesh);
      return mesh;
    });
    const streamList = layouts.flatMap((layout) => drainStreams(layout));
    const streamMaterial = new THREE.ShaderMaterial({
      uniforms: { uTop: { value: DRAIN_STREAM_TOP_UNITS } },
      vertexShader: STREAM_VERTEX,
      fragmentShader: STREAM_FRAGMENT,
    });
    const streams = instanced('lavaDrainStream', streamList.length, streamMaterial);
    streams.visible = false;
    object.add(streams);
    return { sheets, streams, streamList, uniforms, materials: [...sheets.map((s) => s.material as THREE.Material), streamMaterial] };
  };

  const makeSmoke = (): THREE.InstancedMesh => {
    const geometry = new THREE.PlaneGeometry(1, 1);
    geometry.rotateX(-Math.PI / 2);
    const mesh = new THREE.InstancedMesh(geometry, smokeMaterial, drains.length);
    mesh.name = 'lavaDrainSmoke';
    mesh.frustumCulled = false;
    floors.forEach((f, i) => place(mesh, i, f.x, SMOKE_HEIGHT_UNITS, f.z, f.sx * 1.2, 1, f.sz * 1.2));
    object.add(mesh);
    return mesh;
  };

  const applyQuality = (next: QualityProfile): void => {
    moves = next.lavaDrainFlow;
    if (next.lavaDrainFlow && !flow) flow = makeFlow();
    if (!next.lavaDrainFlow && flow) flow = dropFlow(object, flow);
    if (next.lavaDrainSmoke && !smoke) smoke = makeSmoke();
    if (!next.lavaDrainSmoke && smoke) smoke = dropMesh(object, smoke);
  };

  // Each stream is written from the fall's share, so it breaks and ends at its own moment.
  const writeStreams = (flowing: Flow, sink: number): void => {
    flowing.streamList.forEach((stream, i) => {
      const shape = streamShape(stream, sink);
      if (!shape) place(flowing.streams, i, 0, 0, 0, 0, 0, 0);
      else place(flowing.streams, i, stream.x, (shape.bottom + DRAIN_STREAM_TOP_UNITS) / 2, stream.z, stream.sx * shape.scale, DRAIN_STREAM_TOP_UNITS - shape.bottom, stream.sz * shape.scale);
    });
    flowing.streams.instanceMatrix.needsUpdate = true;
  };

  // The grate is quiet until the volcano says otherwise: its glow sits deep down from the start, so the shaft reads as a well.
  const applyLook = (): void => {
    ironMaterial.emissiveIntensity = look.heat * IRON_HEAT_EMISSIVE;
    wellUniforms.uGlow.value = look.glow;
    wellUniforms.uSink.value = look.sink;
    smokeMaterial.opacity = look.smoke;
  };
  applyQuality(profile);
  applyLook();

  return {
    object,
    update(dt) {
      if (flow) flow.uniforms.uTime.value += dt;
      if (!flow) return;
      const falling = look.falling > 0;
      flow.streams.visible = falling;
      flow.sheets.forEach((sheet) => {
        sheet.visible = falling;
      });
      if (!falling) return;
      flow.uniforms.uFront.value = look.front;
      flow.uniforms.uReach.value = sheetReachUnits(look.front);
      flow.uniforms.uFalling.value = look.falling;
      writeStreams(flow, look.sink);
    },
    setQuality(next) {
      applyQuality(next);
    },
    setVolcano(clock) {
      drainLookInto(look, clock);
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

/** Takes a part off the group and frees its own geometry; a shared material is left to its owner. */
function dropMesh(object: THREE.Group, mesh: THREE.InstancedMesh): null {
  object.remove(mesh);
  mesh.geometry.dispose();
  return null;
}

/** Takes the falling lava off the group and frees its geometry and materials. */
function dropFlow(object: THREE.Group, flow: Flow): null {
  for (const sheet of flow.sheets) {
    object.remove(sheet);
    sheet.geometry.dispose();
  }
  object.remove(flow.streams);
  flow.streams.geometry.dispose();
  for (const material of flow.materials) material.dispose();
  return null;
}
