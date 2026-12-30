import {
  DRIP_PUDDLE_SECONDS, LAVA_HOLD_TICKS, LAVA_RISE_TICKS, LIGHTNING_GLOW_TICKS, MINE_REARM_TICKS, RESTING_MINE, SHOCK_WARN_TICKS, TICK_RATE,
  dripCeiling, landingAge, nearestFloor, type BaseHazards, type Drip, type DuctKind, type Vec3,
} from '@calindra-strike/shared';
import type * as THREE from 'three';
import { HazardsView, type HazardPictures } from '../game/render/base-hazards.ts';
import { dripPictures } from '../game/render/base-hazard-radiation.ts';
import type { QualityProfile } from '../game/render/quality.ts';

/** The **perigos** row: one hazard of the base held at its height, at the place nearest to the camera. */
export type HazardPick = 'none' | 'fire' | 'spill' | 'flood' | 'lava' | 'quake' | 'shock' | 'duct' | 'nitrogen' | 'accidents' | 'mines' | 'lightning' | 'drips';

export const HAZARD_CHOICES: readonly { readonly v: HazardPick; readonly label: string }[] = [
  { v: 'none', label: 'nenhum' },
  { v: 'drips', label: 'gotas' },
  { v: 'fire', label: 'incêndio' },
  { v: 'spill', label: 'vazamento' },
  { v: 'flood', label: 'enchente' },
  { v: 'lava', label: 'lava' },
  { v: 'quake', label: 'terremoto' },
  { v: 'shock', label: 'choque' },
  { v: 'duct', label: 'duto' },
  { v: 'nitrogen', label: 'nitrogênio' },
  { v: 'accidents', label: 'acidentes' },
  { v: 'mines', label: 'minas' },
  { v: 'lightning', label: 'raio' },
];

export const parseHazard = (tag: string | null): HazardPick | null => HAZARD_CHOICES.find((c) => c.v === tag)?.v ?? null;

/** How long the explorer replays an event before it starts over, in seconds (tuning value). */
const LOOP_SECONDS = 30;
/** Where a choice starts, so that a paused still already shows the hazard at work, in seconds (tuning value). */
const START_SECONDS = 6;
/** How long one kind of duct event stays before the next, in seconds: past its warning and two pulses (tuning value). */
const DUCT_LOOK_SECONDS = 9;
/** Puts the first still a quarter of a second into a mine's blast, in ticks. */
const BLAST_LEAD_TICKS = 75;
const DUCT_LOOKS: readonly DuctKind[] = ['fire', 'steam', 'shock', 'cold', 'rad'];

const middleOf = (box: { minX: number; maxX: number; minY: number; minZ: number; maxZ: number }): Vec3 =>
  ({ x: (box.minX + box.maxX) / 2, y: box.minY, z: (box.minZ + box.maxZ) / 2 });

/** The index of the place nearest to the camera. */
export function nearestPlace(places: readonly Vec3[], eye: Vec3): number {
  const reach = places.map((p) => Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z));
  return reach.indexOf(Math.min(...reach));
}

/** Drops in the explorer: three, a third of a life apart, falling around the eye on the nearest floor (the same life as a puddle). */
const DRIP_LOOK_RADIUS_UNITS = 120;
const DRIP_LOOK_COUNT = 3;

function explorerDrips(places: BaseHazards, eye: Vec3, tick: number): Drip[] {
  const floor = nearestFloor(places.drips, eye.y) ?? eye.y;
  const fromY = floor + dripCeiling(floor, eye.x, eye.z);
  const life = landingAge(fromY, floor) + DRIP_PUDDLE_SECONDS * TICK_RATE;
  return Array.from({ length: DRIP_LOOK_COUNT }, (_, k) => {
    const bearing = (k * 2 * Math.PI) / DRIP_LOOK_COUNT;
    return {
      x: eye.x + Math.cos(bearing) * DRIP_LOOK_RADIUS_UNITS,
      z: eye.z + Math.sin(bearing) * DRIP_LOOK_RADIUS_UNITS,
      floor,
      fromY,
      age: (tick + Math.round((k * life) / DRIP_LOOK_COUNT)) % life,
    };
  });
}

/** What the view draws for a choice, `seconds` after it was picked. */
export function hazardPictures(pick: HazardPick, places: BaseHazards, eye: Vec3, seconds: number): HazardPictures {
  const tick = Math.round(seconds * TICK_RATE);
  const loop = Math.round((seconds % LOOP_SECONDS) * TICK_RATE);
  const next = 0;
  const room = nearestPlace(places.rooms.map(middleOf), eye);
  switch (pick) {
    case 'none':
      return {};
    case 'fire':
      return { fire: { phase: 'sealed', next, room, age: loop } };
    case 'spill':
      return { spill: { phase: 'sealed', next, room, age: loop }, tick };
    case 'flood':
      return { flood: { level: Math.min(1, seconds / LOOP_SECONDS), filling: true } };
    case 'lava':
      return { lava: { next, clock: LAVA_RISE_TICKS + (tick % (LAVA_HOLD_TICKS - LAVA_RISE_TICKS)), cooled: false } };
    case 'quake': {
      const site = nearestPlace(places.rubble.map(middleOf), eye);
      return { quake: { next, shake: loop, side: site, rubble: { site, fallAge: loop, solid: loop > TICK_RATE, digs: 0 } } };
    }
    case 'shock':
      return { shock: { phase: 'loose', next, spot: nearestPlace(places.cables.map((c) => c.at), eye), age: SHOCK_WARN_TICKS + loop, cut: false } };
    case 'duct':
      return { duct: { phase: 'running', next, spot: nearestPlace(places.ducts, eye), kind: DUCT_LOOKS[Math.floor(seconds / DUCT_LOOK_SECONDS) % DUCT_LOOKS.length], age: Math.round((seconds % DUCT_LOOK_SECONDS) * TICK_RATE) } };
    case 'nitrogen':
      return { nitrogen: { next, leak: { room: nearestPlace(places.nitrogenRooms.map(middleOf), eye), age: loop } } };
    case 'accidents':
      return {
        accidents: {
          next,
          running: [{ kind: 'wreck', spot: nearestPlace(places.wrecks.map((wreck) => wreck.at), eye), age: loop }, { kind: 'tip', spot: nearestPlace(places.casks, eye), age: loop }],
        },
      };
    case 'mines': {
      const spot = nearestPlace(places.mines, eye);
      const cycle = (tick + BLAST_LEAD_TICKS) % (3 * TICK_RATE);
      const state = cycle < TICK_RATE ? { phase: 'fuse' as const, left: TICK_RATE - cycle } : { phase: 'hidden' as const, left: MINE_REARM_TICKS - (cycle - TICK_RATE) };
      return { mines: places.mines.map((_, i) => (i === spot ? state : RESTING_MINE)) };
    }
    case 'drips':
      return { drips: dripPictures(explorerDrips(places, eye, tick)) };
    case 'lightning': {
      const cycle = 2 * TICK_RATE;
      const strikes = Math.floor(tick / cycle);
      const rod = nearestPlace(places.rods, eye);
      const target = { kind: 'rod' as const, rod, at: places.rods[rod] };
      const age = tick % cycle;
      return age < LIGHTNING_GLOW_TICKS
        ? { lightning: { phase: 'glow', age, target, strikes } }
        : { lightning: { phase: 'quiet', next: cycle, strikes: strikes + 1 }, lightningStrike: target };
    }
  }
}

export class ScenarioHazards {
  private readonly view: HazardsView;
  private readonly places: BaseHazards;
  private readonly pick: HazardPick;
  private seconds = 0;

  constructor(places: BaseHazards, pick: HazardPick, profile: QualityProfile) {
    this.places = places;
    this.pick = pick;
    this.view = new HazardsView(places, profile);
  }

  get group(): THREE.Group {
    return this.view.group;
  }

  update(dt: number, eye: Vec3): void {
    const step = this.seconds === 0 ? START_SECONDS + dt : dt;
    this.seconds += step;
    this.view.update(hazardPictures(this.pick, this.places, eye, this.seconds), step, eye);
  }

  setQuality(profile: QualityProfile): void {
    this.view.setQuality(profile);
  }

  dispose(): void {
    this.view.dispose();
  }
}
