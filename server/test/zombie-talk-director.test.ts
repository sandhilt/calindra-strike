import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ZOMBIE_TALK_COOLDOWN_MIN_MS,
  ZOMBIE_TALK_LINE_COUNT,
  ZOMBIE_TALK_RETRY_MS,
  dialogueLineCode,
  reactionLineCode,
  type TalkBody,
  type ZombieTalkRow,
} from '@calindra-strike/shared';
import { ZombieTalkDirector } from '../src/zombie-talk-director.ts';

const STEP_MS = 50;
const body = (id: number, x = 0, y = 0, z = 0): TalkBody => ({ id, x, y, z });
/** A random source that always returns 0: the first pair, the first dialogue, the first reaction. */
const first = () => 0;
/** A person a little way off, on the storey, who hears every pair of the test zombies. */
const listener = [body(9, 0, 0, 100)];

/** Runs the director for `ms` and records every change of the line on the air, null included. */
function talk(director: ZombieTalkDirector, ms: number, zombies: TalkBody[], listeners: TalkBody[]): (ZombieTalkRow | null)[] {
  const seen: (ZombieTalkRow | null)[] = [];
  let last = JSON.stringify(director.snapshot());
  for (let t = 0; t < ms; t += STEP_MS) {
    director.step(STEP_MS, zombies, listeners);
    const now = director.snapshot();
    const key = JSON.stringify(now);
    if (key !== last) seen.push(now);
    last = key;
  }
  return seen;
}

/** The speaker and code of each line that went on the air, pauses left out. */
const lines = (seen: (ZombieTalkRow | null)[]) => seen.flatMap((row) => (row ? [[row[0], row[1]]] : []));

describe('ZombieTalkDirector', () => {
  it('stays silent when no person can hear the pair', () => {
    const director = new ZombieTalkDirector({ random: first });
    assert.deepEqual(talk(director, 60_000, [body(1), body(2, 300)], []), []);
    assert.deepEqual(talk(director, 60_000, [body(1), body(2, 300)], [body(9, 0, 0, 1000)]), []);
  });

  it('speaks the lines of one dialogue in turns, then goes quiet', () => {
    const director = new ZombieTalkDirector({ random: first });
    // The dialogue takes about eight seconds; the next one waits out the cooldown, so this window holds only the first.
    const seen = talk(director, ZOMBIE_TALK_COOLDOWN_MIN_MS + 12_000, [body(1), body(2, 300)], listener);
    // Dialogue 0 has three lines: the pair takes them in turns, first id 1, then 2, then 1 again.
    assert.deepEqual(lines(seen), [[1, dialogueLineCode(0, 0)], [2, dialogueLineCode(0, 1)], [1, dialogueLineCode(0, 2)]]);
    assert.deepEqual(seen.flatMap((row) => (row ? [row[2]] : [])), [1, 2, 3]);
    assert.equal(seen.at(-1), null);
  });

  it('starts no talk before the cooldown ends', () => {
    const director = new ZombieTalkDirector({ random: first });
    talk(director, ZOMBIE_TALK_COOLDOWN_MIN_MS - STEP_MS, [body(1), body(2, 300)], listener);
    assert.equal(director.snapshot(), null);
    talk(director, STEP_MS * 2, [body(1), body(2, 300)], listener);
    assert.deepEqual(director.snapshot(), [1, dialogueLineCode(0, 0), 1]);
  });

  it('gives the partner one reaction when its speaker is cut down, then ends', () => {
    const director = new ZombieTalkDirector({ random: first });
    talk(director, ZOMBIE_TALK_COOLDOWN_MIN_MS, [body(1), body(2, 300)], listener);
    assert.deepEqual(director.snapshot(), [1, dialogueLineCode(0, 0), 1]);
    // The speaker falls: the partner reacts at once, once, and the dialogue does not go on.
    const after = talk(director, 30_000, [body(2, 300)], listener);
    assert.deepEqual(lines(after), [[2, reactionLineCode(0)]]);
    assert.equal(after.at(-1), null);
  });

  it('ends at once when no partner is left to talk', () => {
    const director = new ZombieTalkDirector({ random: first });
    talk(director, ZOMBIE_TALK_COOLDOWN_MIN_MS, [body(1), body(2, 300)], listener);
    assert.deepEqual(talk(director, STEP_MS, [], listener), [null]);
  });

  it('retries a pair sooner than a full cooldown when none is free', () => {
    const director = new ZombieTalkDirector({ random: first });
    const far = [body(1), body(2, 900)];
    assert.deepEqual(talk(director, ZOMBIE_TALK_COOLDOWN_MIN_MS + ZOMBIE_TALK_RETRY_MS * 4, far, listener), []);
    // The pair closes in: the next retry, within the retry interval, starts the talk.
    const seen = talk(director, ZOMBIE_TALK_RETRY_MS * 2, [body(1), body(2, 300)], listener);
    assert.deepEqual(lines(seen)[0], [1, dialogueLineCode(0, 0)]);
  });

  it('reset ends the talk at once', () => {
    const director = new ZombieTalkDirector({ random: first });
    talk(director, ZOMBIE_TALK_COOLDOWN_MIN_MS, [body(1), body(2, 300)], listener);
    assert.notEqual(director.snapshot(), null);
    director.reset();
    assert.equal(director.snapshot(), null);
  });

  it('sends only codes the clients can read', () => {
    const director = new ZombieTalkDirector({ random: () => 0.999 });
    const seen = talk(director, 240_000, [body(1), body(2, 300)], listener);
    const codes = lines(seen).map(([, code]) => code);
    assert.ok(codes.length > 0);
    for (const code of codes) assert.ok(code >= 0 && code < ZOMBIE_TALK_LINE_COUNT);
  });
});
