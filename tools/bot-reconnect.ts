/**
 * Reconnect policy for the dev bots (node --run bots). Pure: no sockets and no timers. The bot
 * process owns the socket and the timer, and asks this module what to do after each close.
 */

/** First wait before a reconnect, in ms (tuning value). The wait doubles after each failed attempt. */
export const RECONNECT_BASE_MS = 1000;
/** Longest wait between attempts, in ms (tuning value). */
export const RECONNECT_CAP_MS = 5000;

/**
 * Server reject codes that retrying cannot fix. Every other reject retries, including 'full'
 * (the server is at capacity) and codes this list does not know yet.
 */
const FATAL_REJECTS: ReadonlyMap<string, string> = new Map([
  ['version', 'the server runs a newer protocol: restart the bots (node --run bots) to load its code'],
  ['code', 'the server asks for a join code, which the dev bots do not send'],
]);

export type Verdict = { retry: true; delayMs: number } | { retry: false; reason: string };

export interface ReconnectPolicy {
  /** The server welcomed the bot, so the next drop starts the backoff from the base delay again. */
  welcomed(): void;
  /** The socket closed. `rejectCode` is the code of the server's reject message, when it sent one. */
  closed(rejectCode: string | undefined): Verdict;
}

/** A switch like the server's: empty keeps the default (on), 1 and true are on, 0 and false are off. */
export function parseBotReconnect(raw: string | undefined): boolean {
  const value = (raw ?? '').trim().toLowerCase();
  if (value === '') return true;
  if (value === '0' || value === 'false') return false;
  if (value === '1' || value === 'true') return true;
  throw new Error(`Invalid BOT_RECONNECT: ${raw} (use 1 or 0)`);
}

/** The wait before attempt number `failures + 1`, after `failures` attempts in a row without a welcome. */
export function reconnectDelayMs(failures: number): number {
  return Math.min(RECONNECT_CAP_MS, RECONNECT_BASE_MS * 2 ** failures);
}

export function createReconnectPolicy(enabled: boolean): ReconnectPolicy {
  let failures = 0;
  return {
    welcomed() {
      failures = 0;
    },
    closed(rejectCode) {
      if (!enabled) return { retry: false, reason: 'BOT_RECONNECT=false' };
      const fatal = rejectCode === undefined ? undefined : FATAL_REJECTS.get(rejectCode);
      if (fatal !== undefined) return { retry: false, reason: fatal };
      const delayMs = reconnectDelayMs(failures);
      failures++;
      return { retry: true, delayMs };
    },
  };
}
