import * as THREE from 'three';
import type {
  AccidentState,
  BaseHazards,
  DuctState,
  FloodState,
  LavaState,
  LightningState,
  LightningTarget,
  MineState,
  NitrogenState,
  QuakeState,
  RoomSeal,
  ShockState,
  Vec3,
} from '@calindra-strike/shared';
import { addLightningFixtures, DuctLightningHazards } from './base-hazard-duct-lightning.ts';
import { addSprinklerFixtures, FireHazards } from './base-hazard-fire.ts';
import { addFloodFixtures, FloodQuakeHazards } from './base-hazard-flood-quake.ts';
import { addLavaFixtures, LavaHazards } from './base-hazard-lava.ts';
import { MinefieldHazards } from './base-hazard-mines.ts';
import { addAccidentFixtures, NitrogenAccidentHazards } from './base-hazard-nitrogen-accidents.ts';
import { RadiationHazards, type RadiationDrip } from './base-hazard-radiation.ts';
import {
  ColoredBuilder,
  FAR_EYE,
  ScorchPool,
  createPuffTexture,
  hazardQualityOf,
  type HazardQuality,
} from './base-hazard-shared.ts';
import { addShockFixtures, ShockHazards } from './base-hazard-shock.ts';
import { DEFAULT_QUALITY, QUALITY, type QualityProfile } from './quality.ts';

export type { RadiationDrip };

/**
 * Per-frame read-only states drawn by `HazardsView`. Every field is optional and uses the state type of its rule
 * module; any missing field leaves that hazard at rest (hidden and untouched).
 */
export interface HazardPictures {
  /** Electric fire in a sealed room (`fire-seal.ts`). */
  readonly fire?: RoomSeal;
  /** Radioactive spill in a sealed room (`radiation.ts`). */
  readonly spill?: RoomSeal;
  /** Underground & corridor flood level and valve state (`flood.ts`). */
  readonly flood?: FloodState;
  /** Storm-drain lava eruption on S1 (`lava.ts`). */
  readonly lava?: LavaState;
  /** Earthquake shaking and blocking passage rubble (`quake.ts`). */
  readonly quake?: QuakeState;
  /** Loose electrified ceiling cable (`shock.ts`). */
  readonly shock?: ShockState;
  /** Active hazard pulse inside a crawl duct (`duct-events.ts`). */
  readonly duct?: DuctState;
  /** Per-mine state aligned with `places.mines` (`minefield.ts`). */
  readonly mines?: readonly MineState[];
  /** Storm lightning warning ring and strike counter (`lightning.ts`). */
  readonly lightning?: LightningState;
  /** Optional explicit strike target when forwarding a `LightningEvent` (`kind: 'struck'`). */
  readonly lightningStrike?: LightningTarget | null;
  /** Liquid nitrogen leak in an S2 cooling room (`nitrogen.ts`). */
  readonly nitrogen?: NitrogenState;
  /** Fallen burning transformers and tipped radioactive casks (`accidents.ts`). */
  readonly accidents?: AccidentState;
  /** Falling or landed radioactive ceiling drips (`radiation.ts` `dripLevel`). */
  readonly drips?: readonly RadiationDrip[];
  /** Server tick driving wall seeps (`radiation.ts` `seepLevel`). Omitted leaves seeps at rest. */
  readonly tick?: number;
  /** Whether base power is on (gates shock pulses and duct shock arcs). Defaults to `true`. */
  readonly powered?: boolean;
}

const MAX_SCORCHES = 24;

/**
 * Base Militar hazard views. Draws all static hazard fixtures and every active hazard animation driven purely by
 * authoritative rule states (`HazardPictures`). Uses shared materials, instancing and pooled buffers with zero
 * lights, zero shadows, zero post effects and zero `Math.random`.
 */
export class HazardsView {
  readonly group = new THREE.Group();
  private readonly puffTex: THREE.DataTexture;
  private readonly staticMesh: THREE.Mesh | null = null;
  private readonly staticGeo: THREE.BufferGeometry | null = null;
  private readonly staticMat: THREE.MeshStandardMaterial | null = null;
  private readonly scorches: ScorchPool;
  private readonly fire: FireHazards;
  private readonly radiation: RadiationHazards;
  private readonly floodQuake: FloodQuakeHazards;
  private readonly lava: LavaHazards;
  private readonly shock: ShockHazards;
  private readonly ductLightning: DuctLightningHazards;
  private readonly mines: MinefieldHazards;
  private readonly nitrogenAccidents: NitrogenAccidentHazards;
  private quality: HazardQuality;
  private disposed = false;

  constructor(places: BaseHazards, profile: QualityProfile = QUALITY[DEFAULT_QUALITY]) {
    this.group.name = 'base-hazards';
    this.quality = hazardQualityOf(profile);
    this.puffTex = createPuffTexture();

    // Merge all stationary metal/wood/concrete hazard fixtures into a single draw call.
    const staticBuilder = new ColoredBuilder();
    addSprinklerFixtures(staticBuilder, places.rooms);
    addFloodFixtures(staticBuilder, places);
    addLavaFixtures(staticBuilder, places);
    addShockFixtures(staticBuilder, places);
    addLightningFixtures(staticBuilder, places);
    addAccidentFixtures(staticBuilder, places);
    const mergedStatic = staticBuilder.merge();
    if (mergedStatic) {
      const staticMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.65,
        metalness: 0.35,
      });
      const staticMesh = new THREE.Mesh(mergedStatic, staticMat);
      staticMesh.name = 'hazards-static-fixtures';
      staticMesh.frustumCulled = false;
      this.staticGeo = mergedStatic;
      this.staticMat = staticMat;
      this.staticMesh = staticMesh;
      this.group.add(staticMesh);
    }

    this.scorches = new ScorchPool(this.group, this.puffTex, MAX_SCORCHES, this.quality);
    this.fire = new FireHazards(this.group, places, this.puffTex, this.quality);
    this.radiation = new RadiationHazards(this.group, places, this.puffTex, this.quality);
    this.floodQuake = new FloodQuakeHazards(this.group, places, this.puffTex, this.quality);
    this.lava = new LavaHazards(this.group, places, this.puffTex, this.quality);
    this.shock = new ShockHazards(this.group, places, this.puffTex, this.quality);
    this.ductLightning = new DuctLightningHazards(this.group, places, this.puffTex, this.quality);
    this.mines = new MinefieldHazards(this.group, places, this.puffTex, this.scorches, this.quality);
    this.nitrogenAccidents = new NitrogenAccidentHazards(this.group, places, this.puffTex, this.scorches, this.quality);
  }

  /** Switches particle budgets, shader detail and decorative meshes from `QualityProfile`. */
  setQuality(profile: QualityProfile): void {
    if (this.disposed) return;
    this.quality = hazardQualityOf(profile);
    this.scorches.setQuality(this.quality);
    this.fire.setQuality(this.quality);
    this.radiation.setQuality(this.quality);
    this.floodQuake.setQuality(this.quality);
    this.lava.setQuality(this.quality);
    this.shock.setQuality(this.quality);
    this.ductLightning.setQuality(this.quality);
    this.mines.setQuality(this.quality);
    this.nitrogenAccidents.setQuality(this.quality);
  }

  /** Updates only active hazards from `state`; resting or omitted fields incur no scene updates. */
  update(state: HazardPictures, dt: number, eye: Vec3 = FAR_EYE): void {
    if (this.disposed) return;
    const step = Math.max(0, dt);
    const powered = state.powered ?? true;

    this.scorches.beginFrame();
    this.fire.update(state.fire, state.spill, step, eye);
    this.radiation.update(state.spill, state.accidents, state.drips, state.tick, step, eye);
    this.floodQuake.update(state.flood, state.quake, step, eye);
    this.lava.update(state.lava, step);
    this.shock.update(state.shock, state.flood, powered, step);
    this.ductLightning.update(state.duct, state.lightning, state.lightningStrike, powered, step, eye);
    this.mines.update(state.mines, step);
    this.nitrogenAccidents.update(state.nitrogen, state.accidents, step, eye);
    this.scorches.endFrame();
  }

  /** Detaches the root group and disposes every owned geometry, material, texture and instanced buffer once. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.group.removeFromParent();
    this.fire.dispose();
    this.radiation.dispose();
    this.floodQuake.dispose();
    this.lava.dispose();
    this.shock.dispose();
    this.ductLightning.dispose();
    this.mines.dispose();
    this.nitrogenAccidents.dispose();
    this.scorches.dispose();
    if (this.staticMesh) this.staticMesh.removeFromParent();
    this.staticGeo?.dispose();
    this.staticMat?.dispose();
    this.puffTex.dispose();
  }
}
