import {
  dialogueLineCode,
  reactionLineCode,
  talkLineMs,
  talkPairs,
  talkTextOf,
  ZOMBIE_TALK_COOLDOWN_MIN_MS,
  ZOMBIE_TALK_COOLDOWN_SPREAD_MS,
  ZOMBIE_TALK_DIALOGUES,
  ZOMBIE_TALK_GAP_MS,
  ZOMBIE_TALK_REACTIONS,
  ZOMBIE_TALK_RETRY_MS,
  type TalkBody,
  type ZombieTalkRow,
} from '@calindra-strike/shared';

export interface ZombieTalkOptions {
  /** A random number in [0, 1). Injected so tests and replays choose the same pair, dialogue and reaction. */
  readonly random: () => number;
}

/**
 * One conversation of zombie process at a time for the whole map. Idle, it waits out a cooldown and then looks for a
 * pair of zombies that a person can hear (`talkPairs`); speaking, it gives each line its time and a pause, and gives the
 * next line to the other zombie. A speaker who is cut down ends it, and the partner says one reaction, once. The server
 * only tells which line is on the air (`snapshot`); each client draws and voices it.
 */
export class ZombieTalkDirector {
  private readonly random: () => number;
  private phase: 'idle' | 'speaking' | 'pause' = 'idle';
  /** Milliseconds left in the idle wait, the line, or the pause before the next one. */
  private leftMs = 0;
  private pair: readonly [number, number] = [-1, -1];
  private dialogue = -1;
  private line = 0;
  private reacting = false;
  private speaker = -1;
  private code = -1;
  private seq = 0;
  private lastDialogue = -1;

  constructor(opts: ZombieTalkOptions) {
    this.random = opts.random;
    this.leftMs = this.cooldown();
  }

  /** Ends any conversation and starts the cooldown again, for a round that is not live. */
  reset(): void {
    this.phase = 'idle';
    this.leftMs = this.cooldown();
    this.reacting = false;
    this.speaker = -1;
    this.code = -1;
  }

  /**
   * Moves the conversation on by `dtMs`. `zombies` are the living zombies of the round, `listeners` the living people
   * who may hear them. The caller passes the bodies it already has, so nothing is searched here but the pairs.
   */
  step(dtMs: number, zombies: readonly TalkBody[], listeners: readonly TalkBody[]): void {
    const living = new Map(zombies.map((z) => [z.id, z] as const));
    if (this.phase === 'idle') {
      this.leftMs -= dtMs;
      if (this.leftMs > 0) return;
      if (!this.startConversation(zombies, listeners)) this.leftMs = ZOMBIE_TALK_RETRY_MS;
      return;
    }
    if (this.phase === 'pause') {
      this.leftMs -= dtMs;
      if (this.leftMs <= 0) this.nextLine(living);
      return;
    }
    if (!living.has(this.speaker)) {
      this.cutOff(living);
      return;
    }
    this.leftMs -= dtMs;
    if (this.leftMs > 0) return;
    this.phase = 'pause';
    this.leftMs = ZOMBIE_TALK_GAP_MS;
  }

  /** The line on the air now, or null while nobody speaks. */
  snapshot(): ZombieTalkRow | null {
    return this.phase === 'speaking' ? [this.speaker, this.code, this.seq] : null;
  }

  private cooldown(): number {
    return ZOMBIE_TALK_COOLDOWN_MIN_MS + this.random() * ZOMBIE_TALK_COOLDOWN_SPREAD_MS;
  }

  private startConversation(zombies: readonly TalkBody[], listeners: readonly TalkBody[]): boolean {
    const pairs = talkPairs(zombies, listeners);
    if (pairs.length === 0) return false;
    const [first, second] = pairs[Math.floor(this.random() * pairs.length)];
    const dialogue = this.nextDialogue();
    this.lastDialogue = dialogue;
    this.pair = [first.id, second.id];
    this.dialogue = dialogue;
    this.line = 0;
    this.reacting = false;
    this.say(first.id, dialogueLineCode(dialogue, 0));
    return true;
  }

  /** A dialogue other than the last one, drawn in one step so the choice never loops. */
  private nextDialogue(): number {
    const count = ZOMBIE_TALK_DIALOGUES.length;
    const pick = Math.floor(this.random() * (count - 1));
    return this.lastDialogue >= 0 && pick >= this.lastDialogue ? pick + 1 : pick;
  }

  /** The line after the pause: the other zombie of the pair, or the end of the dialogue. */
  private nextLine(living: ReadonlyMap<number, TalkBody>): void {
    this.line++;
    if (this.reacting || this.line >= ZOMBIE_TALK_DIALOGUES[this.dialogue].length) {
      this.end();
      return;
    }
    const next = this.pair[this.line % 2];
    if (!living.has(next)) {
      this.end();
      return;
    }
    this.say(next, dialogueLineCode(this.dialogue, this.line));
  }

  /** A speaker died mid-talk: the partner, if alive, says one reaction; otherwise the talk ends. */
  private cutOff(living: ReadonlyMap<number, TalkBody>): void {
    const partner = this.pair.find((id) => id !== this.speaker && living.has(id));
    if (this.reacting || partner === undefined) {
      this.end();
      return;
    }
    this.reacting = true;
    const reaction = Math.floor(this.random() * ZOMBIE_TALK_REACTIONS.length);
    this.say(partner, reactionLineCode(reaction));
  }

  private say(speaker: number, code: number): void {
    this.phase = 'speaking';
    this.speaker = speaker;
    this.code = code;
    this.seq++;
    this.leftMs = talkLineMs(talkTextOf(code));
  }

  private end(): void {
    this.phase = 'idle';
    this.leftMs = this.cooldown();
    this.reacting = false;
    this.speaker = -1;
    this.code = -1;
  }
}
