import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ZOMBIE_TALK_DIALOGUES,
  ZOMBIE_TALK_LINE_COUNT,
  ZOMBIE_TALK_REACTIONS,
  dialogueLineCode,
  reactionLineCode,
  talkHeard,
  talkLineMs,
  talkPairs,
  talkTextOf,
  type TalkBody,
} from '../src/index.ts';

const body = (id: number, x = 0, y = 0, z = 0): TalkBody => ({ id, x, y, z });

describe('zombie talk texts', () => {
  it('holds the 26 dialogues of 2 to 4 lines and the 8 reactions of the preview', () => {
    assert.equal(ZOMBIE_TALK_DIALOGUES.length, 26);
    for (const dialogue of ZOMBIE_TALK_DIALOGUES) assert.ok(dialogue.length >= 2 && dialogue.length <= 4, dialogue.join(' / '));
    assert.equal(ZOMBIE_TALK_REACTIONS.length, 8);
    assert.equal(ZOMBIE_TALK_LINE_COUNT, ZOMBIE_TALK_DIALOGUES.reduce((n, d) => n + d.length, 0) + 8);
  });

  it('codes every line once, dialogues first, then the reactions', () => {
    assert.equal(dialogueLineCode(0, 0), 0);
    assert.equal(talkTextOf(dialogueLineCode(0, 2)), ZOMBIE_TALK_DIALOGUES[0][2]);
    assert.equal(talkTextOf(dialogueLineCode(25, 3)), 'Guarda um pente pra mim depois da ronda.');
    assert.equal(dialogueLineCode(25, 3), ZOMBIE_TALK_LINE_COUNT - 9);
    assert.equal(reactionLineCode(0), ZOMBIE_TALK_LINE_COUNT - 8);
    assert.equal(talkTextOf(reactionLineCode(7)), 'Que falta de educação, ele tava falando.');
    assert.throws(() => talkTextOf(ZOMBIE_TALK_LINE_COUNT));
  });
});

describe('talkLineMs', () => {
  it('speaks a short line for the floor and a long one for the ceiling, growing in between', () => {
    assert.equal(talkLineMs('Oi'), 1600);
    assert.equal(talkLineMs('a'.repeat(200)), 3000);
    assert.equal(talkLineMs('a'.repeat(50)), 1150 + 50 * 36);
  });
});

describe('talkHeard', () => {
  it('hears a body on the same storey and close', () => {
    assert.equal(talkHeard(body(1, 0, 0, 0), body(2, 300, 0, 400)), true);
  });

  it('never hears through a floor, whatever the distance', () => {
    assert.equal(talkHeard(body(1, 0, 0, 0), body(2, 0, 220, 0)), false);
    assert.equal(talkHeard(body(1, 0, 0, 0), body(2, 0, 109, 0)), true);
    assert.equal(talkHeard(body(1, 0, 0, 0), body(2, 0, 110, 0)), false);
  });

  it('is silent beyond the audible distance', () => {
    assert.equal(talkHeard(body(1), body(2, 899, 0, 0)), true);
    assert.equal(talkHeard(body(1), body(2, 900, 0, 0)), false);
  });
});

describe('talkPairs', () => {
  const near = [body(1, 0, 0, 0), body(2, 400, 0, 0)];

  it('pairs two zombies that stand close and are heard by a person', () => {
    const pairs = talkPairs(near, [body(9, 0, 0, 200)]);
    assert.equal(pairs.length, 1);
    assert.deepEqual(pairs[0].map((b) => b.id), [1, 2]);
  });

  it('needs somebody to hear the pair', () => {
    assert.deepEqual(talkPairs(near, []), []);
    assert.deepEqual(talkPairs(near, [body(9, 0, 220, 0)]), []);
  });

  it('keeps the pair within reach of each other and on one storey', () => {
    assert.deepEqual(talkPairs([body(1), body(2, 521, 0, 0)], [body(9)]), []);
    assert.deepEqual(talkPairs([body(1), body(2, 0, 80, 0)], [body(9)]), []);
    assert.equal(talkPairs([body(1), body(2, 519, 0, 0)], [body(9)]).length, 1);
  });
});
