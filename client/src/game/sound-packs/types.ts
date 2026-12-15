import type { WeaponId } from '@calindra-strike/shared';

export type Pos = { x: number; y: number; z: number } | null;

export interface SoundKit {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  out(pos: Pos, ref?: number): AudioNode;
  noiseBurst(dest: AudioNode, t: number, freq: number, q: number, attack: number, decay: number, gain: number, type?: BiquadFilterType): void;
  tone(dest: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: number, attack?: number): void;
  release(...nodes: AudioNode[]): void;
}

/** Kill stinger, one per streak tier (see the table in client.ts). */
export type StreakSound = 'kill' | 'double' | 'triple' | 'multi' | 'rampage' | 'unstoppable' | 'godlike' | 'glowing' | 'smith' | 'legend' | 'volcano';

export interface Sounds {
  flag(action: 'take' | 'capture' | 'return', ownTeam: boolean): void;
  shot(weapon: WeaponId, pos: Pos, heavy: boolean): void;
  kill(streak: number, sound: StreakSound): void;
  /** The round's first kill, heard by everyone in the match. Packs without one use the classic voice. */
  firstBlood(): void;
}

export interface SoundPack {
  readonly id: string;
  readonly label: string;
  create(kit: SoundKit): Partial<Sounds>;
}
