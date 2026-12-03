import type { SoundKit, Sounds, SoundPack } from './types.ts';

export function flagVoice(kit: SoundKit): Sounds['flag'] {
  const notes = { take: [440, 660], capture: [523, 659, 784, 1047], return: [784, 523, 392] };
  const NOTE_SECONDS = 0.12;
  return (action, ownTeam) => {
    notes[action].forEach((frequency, i) => kit.tone(kit.master, kit.ctx.currentTime + i * NOTE_SECONDS, 'triangle', frequency, frequency, NOTE_SECONDS, ownTeam ? 0.22 : 0.13));
  };
}

/** A short square-wave run up to a held chord: the first kill of a round. */
export function firstBloodVoice(kit: SoundKit): Sounds['firstBlood'] {
  const RUN_STEP_SECONDS = 0.09;
  const CHORD_AT_SECONDS = 0.27;
  return () => {
    const t = kit.ctx.currentTime;
    [392, 523, 659].forEach((frequency, i) => kit.tone(kit.master, t + i * RUN_STEP_SECONDS, 'square', frequency, frequency, 0.1, 0.12));
    for (const frequency of [784, 988]) kit.tone(kit.master, t + CHORD_AT_SECONDS, 'triangle', frequency, frequency, 0.5, 0.16, 0.01);
  };
}

export const classic = {
  id: 'classic',
  label: 'clássico',
  create: (kit) => ({ flag: flagVoice(kit), firstBlood: firstBloodVoice(kit) }),
} as const satisfies SoundPack;
