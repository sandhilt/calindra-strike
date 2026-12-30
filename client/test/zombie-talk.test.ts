import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ZOMBIE_TALK_DIALOGUES, dialogueLineCode, talkTextOf, type ZombieTalkRow } from '@calindra-strike/shared';
import { TALK_ROW_MAX_PX, ZombieTalkCues, talkBubbleRows } from '../src/game/zombie-talk.ts';
import { babbleBaseHz, babbleTimeline } from '../src/game/babble.ts';

/** Ten pixels a character, so a text's width is easy to read. */
const width = (line: string) => line.length * 10;

describe('talkBubbleRows', () => {
  it('keeps a short line on one row', () => {
    assert.deepEqual(talkBubbleRows('Oi, tudo bem?', width), ['Oi, tudo bem?']);
  });

  it('breaks a wide line in two at the space that keeps the wider half narrowest', () => {
    const text = 'Tô há três horas travado num loading, relaxa agora mesmo por favor'; // 70 characters, over the row
    assert.ok(width(text) > TALK_ROW_MAX_PX);
    const [top, bottom] = talkBubbleRows(text, width);
    assert.equal(top + ' ' + bottom, text);
    // The chosen split keeps its wider half no wider than any other split would.
    const words = text.split(' ');
    const widestAt = (cut: number) => Math.max(width(words.slice(0, cut).join(' ')), width(words.slice(cut).join(' ')));
    const chosen = top.split(' ').length;
    for (let cut = 1; cut < words.length; cut++) assert.ok(widestAt(chosen) <= widestAt(cut), `cut ${cut} is narrower than ${chosen}`);
  });

  it('keeps a wide line with no space whole', () => {
    const word = 'a'.repeat(60);
    assert.deepEqual(talkBubbleRows(word, width), [word]);
  });

  it('breaks no preview line into more than two rows', () => {
    for (const dialogue of ZOMBIE_TALK_DIALOGUES) {
      for (const line of dialogue) assert.ok(talkBubbleRows(line, width).length <= 2);
    }
  });
});

describe('ZombieTalkCues', () => {
  const row = (speaker: number, code: number, seq: number): ZombieTalkRow => [speaker, code, seq];

  it('plays nothing without a line on the air', () => {
    assert.equal(new ZombieTalkCues().next(null), null);
  });

  it('cues a new line once, with its speaker and text', () => {
    const cues = new ZombieTalkCues();
    assert.deepEqual(cues.next(row(7, dialogueLineCode(0, 1), 1)), { speaker: 7, text: talkTextOf(dialogueLineCode(0, 1)) });
    assert.equal(cues.next(row(7, dialogueLineCode(0, 1), 1)), null, 'the same line again is not new');
  });

  it('cues a repeated code as new when its count moved on', () => {
    const cues = new ZombieTalkCues();
    cues.next(row(7, dialogueLineCode(0, 0), 1));
    assert.notEqual(cues.next(row(8, dialogueLineCode(0, 0), 2)), null);
  });
});
