import {
  BOON_KINDS, DOG_TICKS, readRewards, SPECIMEN_NAMES, TICK_RATE, type BaseRewards, type BoonKind, type RewardRows, type Vec3,
} from '@calindra-strike/shared';
import { RewardsView, type RewardPicture } from '../game/render/base-rewards.ts';
import type { QualityProfile } from '../game/render/quality.ts';
import type { FlyPose } from './fly-camera.ts';
import { STAND_IN_DISTANCE_UNITS } from './scenario-aura.ts';
import { STAND_IN_ID } from './scenario-spectate.ts';

export const REWARD_CHOICES = [
  { v: 'none', label: 'nenhuma' },
  { v: 'lockers', label: 'arsenal' },
  { v: 'barracks', label: 'alojamento' },
  { v: 'empty', label: 'armário vazio' },
  { v: 'ammo', label: 'munição' },
  { v: 'serum', label: 'soro' },
  { v: 'kit', label: 'colete e fuzil' },
  { v: 'closed', label: 'caixa fechada' },
  { v: 'find-ammo', label: 'munição escondida' },
  { v: 'find-serum', label: 'soro escondido' },
  { v: 'spring', label: 'nascente' },
  { v: 'crystal', label: 'cristal' },
  { v: 'dog', label: 'cachorro à espera' },
  { v: 'boron', label: 'boro' },
  { v: 'reagent', label: 'reagente' },
  { v: 'sample', label: 'amostra' },
  { v: 'tank', label: 'ser em repouso' },
  { v: 'tank-hot', label: 'ser agitado' },
  { v: 'core', label: 'reator estável' },
  { v: 'core-hot', label: 'reator quente' },
  { v: 'infirmary', label: 'enfermaria' },
  { v: 'morgue', label: 'necrotério' },
  { v: 'companion', label: 'cachorro amigo' },
] as const;
export type RewardPick = typeof REWARD_CHOICES[number]['v'];
export const parseReward = (tag: string | null): RewardPick | null => REWARD_CHOICES.find(({ v }) => v === tag)?.v ?? null;

const FINDS: Partial<Record<RewardPick, BoonKind>> = {
  'find-ammo': 'ammo', 'find-serum': 'serum', spring: 'spring', crystal: 'crystal', dog: 'dog',
};
const YARD = { x: -1100, y: 0, z: 1350 };
const sampleAt = (places: BaseRewards) => ({ ...places.tank, z: places.tank.z + 198 });

/** Frame the real places, including the side of each cabinet that opens into the room. */
export function rewardCamera(pick: RewardPick, places: BaseRewards): FlyPose | undefined {
  function face(at: Vec3, reach: number, height: number, target: number, yaw = 0): FlyPose {
    return { x: at.x + reach * Math.sin(yaw), z: at.z + reach * Math.cos(yaw), y: at.y + height,
      yaw, pitch: Math.atan2(target - height, reach) };
  }
  switch (pick) {
    case 'none': return;
    case 'lockers':
    case 'empty': return face(places.lockers[2].at, 135, 57, 41, Math.PI / 2);
    case 'barracks': return face(places.lockers[5].at, 148, 57, 41);
    case 'ammo':
    case 'closed': return face(places.caches[0].at, 70, 51, 16);
    case 'serum': return face(places.caches[1].at, 76, 53, 16, Math.PI);
    case 'kit': return face(places.caches[3].at, 99, 56, 33);
    case 'boron': return face(places.boron, 57, 42, 5, Math.PI);
    case 'reagent': return face(places.reagent, 55, 39, 10);
    case 'sample': return face(sampleAt(places), 64, 42, 12);
    case 'tank':
    case 'tank-hot': return face(places.tank, 263, 86, 86);
    case 'core':
    case 'core-hot': return face(places.core, 320, 96, 78);
    case 'infirmary': return face(places.beds[0].at, 98, 69, 16);
    case 'morgue': return face(places.beds[4].at, 98, 55, 3, Math.PI);
    case 'companion': return face(YARD, STAND_IN_DISTANCE_UNITS, 62, 34);
    default: return face(places.nooks[0], 76, 54, 19);
  }
}

/** Hold cooldowns and sample the companion at snapshot cadence even when the explorer draws faster. */
export function rewardPicture(pick: RewardPick, places: BaseRewards, seconds: number, friend: Vec3 = YARD, specimen = 0): RewardPicture {
  const rows: RewardRows = { a: 1, p: 0b00110011 };
  if (specimen) rows.s = specimen;
  if (pick === 'empty') rows.l = [[2, 1]];
  if (pick === 'closed') rows.c = places.caches.map((_, i) => [i, 1]);
  const kind = FINDS[pick];
  if (kind) rows.f = [BOON_KINDS.indexOf(kind), 0, Math.round(seconds * TICK_RATE)];
  if (pick === 'tank-hot' || pick === 'core-hot' || pick === 'boron' || pick === 'reagent' || pick === 'sample') {
    const { boron, reagent } = places;
    const sample = sampleAt(places);
    rows.h = [72 + 24 * Math.sin(seconds * 0.65), 0];
    rows.i = [[0, boron.x, boron.y, boron.z], pick === 'sample'
      ? [2, sample.x, sample.y, sample.z] : [1, reagent.x, reagent.y, reagent.z]];
  }
  if (pick === 'companion') {
    const t = Math.floor(seconds * 10) / 10;
    rows.d = [[STAND_IN_ID, friend.x + 42, friend.y, friend.z + 18 * Math.sin(t * 2), DOG_TICKS]];
  }
  return { ...readRewards(rows, places), seconds };
}

export class ScenarioRewards {
  private readonly view: RewardsView;
  private readonly places: BaseRewards;
  private seconds = 0;

  constructor(places: BaseRewards, profile: QualityProfile) {
    this.places = places;
    this.view = new RewardsView(places, profile);
  }

  get group() { return this.view.group; }

  update(pick: RewardPick, dt: number, eye: Vec3, friend?: Vec3, specimen = 0): void {
    this.seconds += dt;
    this.view.update(rewardPicture(pick, this.places, this.seconds, friend, specimen), dt, eye);
  }

  setQuality(profile: QualityProfile): void { this.view.setQuality(profile); }
  dispose(): void { this.view.dispose(); }
}
