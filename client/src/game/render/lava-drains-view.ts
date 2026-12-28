import * as THREE from 'three';
import type { LavaDrain } from '@calindra-strike/shared';
import type { QualityProfile } from './quality.ts';
import { softSpriteTexture } from './soft-sprite.ts';
import { drainLayout, type DrainBox } from './lava-drain-layout.ts';
import { drainLookInto, type DrainClock, type DrainLook } from './lava-drain-look.ts';

/**
 * The lava grates of the Vulcão, flush with the ground: a concrete collar, a worn iron frame and bars a unit high, and
 * the shaft below them. The ground is one solid box, so the shaft cannot be cut into it; its depth is drawn as a black
 * opening that the glow lights from within, a sprite that sinks (shrinks) as the lava runs off, and lava drops that
 * shrink into the gaps and vanish. Every part is instanced, one draw call per material, and nothing is allocated per frame.
 * Falling lava is built on high and low; the soot on the collar is always there; the soot over the grate (smoke) is
 * built on high only. Performance keeps the static grate and changes its colour and glow only.
 */
export interface LavaDrainsView {
  readonly object: THREE.Group;
  update(dt: number): void;
  setQuality(profile: QualityProfile): void;
  setVolcano(clock: DrainClock): void;
}

/** Tuning values, units and cycles per second. */
const OPENING_UNITS = 0.06;
const GLOW_LAYER_UNITS = 0.1;
const GLOW_SINK_SHRINK = 0.6;
const GLOW_OPACITY = 1;
const DROP_SIZE_UNITS = 2.6;
const DROP_HEIGHT_UNITS = 0.3;
const FALL_CYCLES_PER_SECOND = 0.9;
const IRON_HEAT_EMISSIVE = 1.4;
const SMOKE_HEIGHT_UNITS = 6;
const FALLBACK_LAVA = 0xff5a10;

interface Drop {
  readonly x: number;
  readonly z: number;
  /** Offset of this drop's fall in the cycle, 0 to 1, so the drops do not follow in step. */
  readonly stagger: number;
}

const dummy = new THREE.Object3D();

export function buildLavaDrains(drains: readonly LavaDrain[], profile: QualityProfile, lava: THREE.Material | undefined): LavaDrainsView | null {
  if (drains.length === 0) return null;
  const layouts = drains.map(drainLayout);
  const drops: Drop[] = layouts.flatMap((layout) => layout.gaps.map((gap, i) => ({ x: gap.x, z: gap.z, stagger: (i * 0.37) % 1 })));
  const floors: DrainBox[] = layouts.map((layout) => layout.floor);

  // Cold iron is grey with lighter edges, so the bars read apart from the black opening; the heat only adds to it.
  const ironMaterial = new THREE.MeshStandardMaterial({ color: 0x6a6a70, roughness: 0.45, metalness: 0.6, emissive: 0xff4a12, emissiveIntensity: 0 });
  const collarMaterial = new THREE.MeshStandardMaterial({ color: 0x7d786e, roughness: 1 });
  const openingMaterial = new THREE.MeshStandardMaterial({ color: 0x040302, roughness: 1 });
  const glowMaterial = new THREE.MeshBasicMaterial({ map: softSpriteTexture(), color: 0xff3300, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const smokeMaterial = new THREE.MeshBasicMaterial({ map: softSpriteTexture(), color: 0x6b6b6b, transparent: true, opacity: 0, depthWrite: false });
  const dropFallback = new THREE.MeshBasicMaterial({ color: FALLBACK_LAVA });

  const object = new THREE.Group();
  const iron = instanced('lavaDrainIron', layouts.reduce((n, l) => n + l.rim.length + l.bars.length, 0), ironMaterial);
  layouts.flatMap((l) => [...l.rim, ...l.bars]).forEach((box, i) => place(iron, i, box.x, GLOW_LAYER_UNITS / 2, box.z, box.sx, 1, box.sz));
  const collars = instanced('lavaDrainCollar', layouts.reduce((n, l) => n + l.collar.length, 0), collarMaterial);
  layouts.flatMap((l) => l.collar).forEach((box, i) => place(collars, i, box.x, 0.3, box.z, box.sx, 0.6, box.sz));
  const openings = instanced('lavaDrainOpening', drains.length, openingMaterial);
  floors.forEach((f, i) => place(openings, i, f.x, OPENING_UNITS / 2, f.z, f.sx, OPENING_UNITS, f.sz));

  // A flat plane lying on the opening: the glow lights the well from within and shrinks as it sinks.
  const glowGeometry = new THREE.PlaneGeometry(1, 1);
  glowGeometry.rotateX(-Math.PI / 2);
  const glow = new THREE.InstancedMesh(glowGeometry, glowMaterial, drains.length);
  glow.name = 'lavaDrainGlow';
  glow.frustumCulled = false;
  object.add(iron, collars, openings, glow);

  const placeGlow = (sink: number): void => {
    const shrink = 1 - GLOW_SINK_SHRINK * sink;
    floors.forEach((f, i) => place(glow, i, f.x, GLOW_LAYER_UNITS, f.z, f.sx * shrink, 1, f.sz * shrink));
    glow.instanceMatrix.needsUpdate = true;
  };

  const look: DrainLook = drainLookInto({ heat: 0, falling: 0, sink: 1, smoke: 0, glow: 0 }, { phase: 'quiet', sinceFloodMs: Infinity, nowMs: 0 });
  let moves = false;
  let sinkDrawn = -1;
  let flow: THREE.InstancedMesh | null = null;
  let smoke: THREE.InstancedMesh | null = null;
  let flowShown = false;
  let flowClock = 0;

  const makeFlow = (): THREE.InstancedMesh => {
    const mesh = instanced('lavaDrainFlow', drops.length, lava ?? dropFallback);
    object.add(mesh);
    return mesh;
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
    if (!next.lavaDrainFlow && flow) flow = dropMesh(object, flow);
    if (next.lavaDrainSmoke && !smoke) smoke = makeSmoke();
    if (!next.lavaDrainSmoke && smoke) smoke = dropMesh(object, smoke);
    // Performance keeps the glow at rest, deep down, and only changes its brightness.
    sinkDrawn = -1;
    if (!moves) placeGlow(1);
  };

  const hideFlow = (): void => {
    if (!flow) return;
    for (let i = 0; i < drops.length; i++) place(flow, i, 0, 0, 0, 0, 0, 0);
    flow.instanceMatrix.needsUpdate = true;
  };

  // Each drop lands in its gap and shrinks into it, so the lava vanishes at the opening.
  const writeFlow = (mesh: THREE.InstancedMesh, falling: number): void => {
    drops.forEach((drop, i) => {
      const phase = (flowClock * FALL_CYCLES_PER_SECOND + drop.stagger) % 1;
      const size = DROP_SIZE_UNITS * falling * (1 - phase);
      if (size < 0.02) place(mesh, i, 0, 0, 0, 0, 0, 0);
      else place(mesh, i, drop.x, DROP_HEIGHT_UNITS, drop.z, size, 0.2, size);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  // The grate is quiet until the volcano says otherwise: its glow sits deep down from the start, so the shaft reads as a well.
  const applyLook = (): void => {
    ironMaterial.emissiveIntensity = look.heat * IRON_HEAT_EMISSIVE;
    glowMaterial.opacity = look.glow * GLOW_OPACITY;
    smokeMaterial.opacity = look.smoke;
    if (moves && look.sink !== sinkDrawn) {
      sinkDrawn = look.sink;
      placeGlow(look.sink);
    }
  };
  applyQuality(profile);
  applyLook();

  return {
    object,
    update(dt) {
      if (!flow) return;
      if (look.falling <= 0) {
        if (flowShown) hideFlow();
        flowShown = false;
        return;
      }
      flowClock += dt;
      flowShown = true;
      writeFlow(flow, look.falling);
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
