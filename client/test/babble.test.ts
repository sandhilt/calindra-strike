import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BABBLE_HZ_MAX, BABBLE_HZ_MIN, BABBLE_LEAD_S, BABBLE_TAIL_S, babbleBaseHz, babbleTimeline } from '../src/game/babble.ts';

describe('babbleTimeline', () => {
  it('fills the time between the lead and the tail, in order', () => {
    const steps = babbleTimeline('Você ainda tá respondendo?', 2.5);
    assert.ok(steps.length > 0);
    assert.ok(Math.abs(steps[0].at - BABBLE_LEAD_S) < 1e-9, 'the first sound waits for the lead');
    for (let i = 1; i < steps.length; i++) assert.ok(steps[i].at >= steps[i - 1].at, 'steps never go back in time');
    const last = steps.at(-1);
    assert.ok(last);
    assert.ok(Math.abs(last.at + last.len - (2.5 - BABBLE_TAIL_S + BABBLE_LEAD_S)) < 1e-6, 'the voice ends where the tail begins');
  });

  it('cuts vowel runs from consonant runs and punctuation into pauses, a vowel run taking its adjacent vowels together', () => {
    const steps = babbleTimeline('Oi, tudo!', 2);
    assert.deepEqual(steps.map((s) => s.kind), ['vowel', 'pause', 'consonant', 'vowel', 'consonant', 'vowel', 'pause']);
  });

  it('sets the formants from the first and the last vowel of a run', () => {
    const [vowel] = babbleTimeline('ai', 1);
    assert.equal(vowel.kind, 'vowel');
    assert.equal(vowel.first, 'a');
    assert.equal(vowel.last, 'i');
  });

  it('reads accents as their plain letter and marks the hissing consonants', () => {
    const steps = babbleTimeline('ção', 1);
    assert.deepEqual(steps.map((s) => s.kind), ['consonant', 'vowel']);
    assert.equal(steps[0].sibilant, true, 'c hisses');
  });

  it('is never silent: a line with no letters gets one vowel', () => {
    const steps = babbleTimeline('123', 1.6);
    assert.deepEqual(steps.map((s) => s.kind), ['vowel']);
  });
});

describe('babbleBaseHz', () => {
  it('keeps every speaker in the babble range', () => {
    for (let speaker = 0; speaker < 200; speaker++) {
      const hz = babbleBaseHz(speaker);
      assert.ok(hz >= BABBLE_HZ_MIN && hz <= BABBLE_HZ_MAX, `speaker ${speaker} at ${hz} Hz`);
    }
  });

  it('gives neighbours different voices', () => {
    assert.notEqual(babbleBaseHz(0), babbleBaseHz(1));
  });
});
