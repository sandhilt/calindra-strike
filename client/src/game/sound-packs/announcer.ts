import { createSpeaker, type Speak } from '../speech.ts';
import type { StreakSound } from './types.ts';

/**
 * Original lines the announcer voice speaks on top of any sound pack's kill sound. A single kill stays
 * silent, so the voice is kept for the moments worth announcing.
 */
export const ANNOUNCER_LINES: Readonly<Record<StreakSound, string | null>> = {
  kill: null,
  double: 'Dobradinha!',
  triple: 'Trinca na forja!',
  multi: 'Fornalha acesa!',
  rampage: 'Martelada geral!',
  unstoppable: 'Ninguém segura!',
  godlike: 'Deus da forja!',
  glowing: 'Ferro em brasa!',
  smith: 'Mestre ferreiro!',
  legend: 'Lenda da bigorna!',
  volcano: 'Vulcão em fúria!',
};

/** The line for a headshot that earns no streak title. A streak title is rarer, so it wins when both apply. */
export const HEADSHOT_LINE = 'Na cabeça!';

/** The line for the round's first kill, the same words as its banner. */
export const FIRST_BLOOD_LINE = 'Primeiro abatido!';

/** A deep, slow arena voice. */
const VOICE = { lang: 'pt-BR', pitch: 0.5, rate: 0.95 } as const;

/** Speaks through the browser's speech synthesis; silent where it is missing (tests, old browsers). */
export const browserSpeaker = (): Speak => createSpeaker(VOICE, 'announcer');

/** Speaks the line for this streak tier, or the headshot line when the tier has none and the kill was a headshot. */
export function announceStreak(sound: StreakSound, speak: Speak, volume: number, headshot = false): void {
  const line = ANNOUNCER_LINES[sound] ?? (headshot ? HEADSHOT_LINE : null);
  if (line) speak(line, volume);
}

export function announceFirstBlood(speak: Speak, volume: number): void {
  speak(FIRST_BLOOD_LINE, volume);
}

/** Speaks one fixed line, such as the gale call or the jam taunt. */
export function announceLine(speak: Speak, volume: number, line: string): void {
  speak(line, volume);
}
