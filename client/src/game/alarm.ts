import type { AlarmEvent } from '@calindra-strike/shared';

/**
 * The server room alarm of processo zumbi: a siren synthesized at runtime (`Sfx.siren`), a spoken warning and the
 * caption on the big banner. The same words every time, so a player learns what the siren means.
 */
export const ALARM_CAPTION = 'Atenção! O cachorro que come branch está solto!';
/** What the speech synthesizer reads, spelled for a Portuguese voice. */
export const ALARM_SPEECH = ALARM_CAPTION;
/** How long the siren wails and how many times it rises and falls in that time (seconds, tuning values). */
export const ALARM_SECONDS = 4.5;
export const ALARM_WAILS = 5;

/** The banner's headline: the round's alarm opens the hunt, the reboot one says the terminal has unlocked. */
export function alarmTitle(what: AlarmEvent['what']): string {
  return what === 'round' ? 'Alarme: contenção falhou' : 'Alarme: terminal liberado';
}
