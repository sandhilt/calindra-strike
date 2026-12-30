import type { AlarmEvent } from '@calindra-strike/shared';

/**
 * The server room alarm of zombie process: a siren synthesized at runtime (`Sfx.siren`), a spoken warning and the
 * caption on the big banner. The same words every time, so a player learns what the siren means.
 */
export const ALARM_CAPTION = 'Atenção! O cachorro que come branch está solto!';
/** What the speech synthesizer reads, spelled for a Portuguese voice. */
export const ALARM_SPEECH = ALARM_CAPTION;
/** How long the siren wails and how many times it rises and falls in that time (seconds, tuning values). */
export const ALARM_SECONDS = 4.5;
export const ALARM_WAILS = 5;

/** The name of the wave of extra zombies, on the banner and the status line. */
export const TSUNAMI_NAME = 'Tsunami de Zumbis';
/** What the announcer voice shouts when one is on its way. */
export const TSUNAMI_CALL = 'Tsunami de zumbis!';

/** The banner's headline: the round's alarm opens the hunt, the reboot one says the terminal has unlocked, or a wave is coming. */
export function alarmTitle(what: AlarmEvent['what']): string {
  if (what === 'tsunami') return TSUNAMI_NAME.toUpperCase();
  return what === 'round' ? 'Alarme: contenção falhou' : 'Alarme: terminal liberado';
}

/** The banner's second line: the siren's warning, or what each side does about a wave. */
export function alarmCaption(what: AlarmEvent['what'], zombie: boolean): string {
  if (what !== 'tsunami') return ALARM_CAPTION;
  return zombie ? 'Junte-se à onda' : 'Uma onda vem aí · corram para um lugar fechado';
}
