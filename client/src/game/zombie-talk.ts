import { talkTextOf, type ZombieTalkRow } from '@calindra-strike/shared';

/** The widest a caption line runs before it breaks in two, in canvas pixels (the preview's 490). */
export const TALK_ROW_MAX_PX = 490;

/**
 * The rows of a caption: one row, or two balanced halves when the text is wider than a row and a space can split it. The
 * split is the one that keeps the wider half narrowest. `width` measures a text in pixels.
 */
export function talkBubbleRows(text: string, width: (line: string) => number): string[] {
  if (width(text) <= TALK_ROW_MAX_PX || !text.includes(' ')) return [text];
  const words = text.split(' ');
  let best = 1;
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const widest = Math.max(width(words.slice(0, i).join(' ')), width(words.slice(i).join(' ')));
    if (widest < bestWidth) {
      bestWidth = widest;
      best = i;
    }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

/** A line that has just come on the air, as the client voices and captions it once. */
export interface TalkCue {
  readonly speaker: number;
  readonly text: string;
}

/**
 * Turns the snapshot's line (`zt`) into a cue once per line. The server counts its lines, so a snapshot that repeats the
 * line on the air plays nothing new, and the first line of a later talk is new even when its code repeats.
 */
export class ZombieTalkCues {
  private lastSeq = -1;

  /** The cue of a line that just came on the air, or null for no line and for a line already played. */
  next(row: ZombieTalkRow | null): TalkCue | null {
    if (!row) return null;
    const [speaker, code, seq] = row;
    if (seq === this.lastSeq) return null;
    this.lastSeq = seq;
    return { speaker, text: talkTextOf(code) };
  }
}
