import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  armTsunami, NO_TSUNAMI, stepTsunami, TICK_MS, tsunamiRules, tsunamiSize, tsunamiSpan, type Tsunami, type TsunamiEvent, type TsunamiRules,
} from '../src/index.ts';

const ticks = (ms: number) => Math.round(ms / TICK_MS);
const escape = tsunamiRules({ escape: {} });
const terminal = tsunamiRules({});

/** Runs a round of `lengthMs` from its first rise at tick 0 and returns every event with its time in seconds. */
function play(rules: TsunamiRules, lengthMs: number, random: () => number, survivors = 4): [TsunamiEvent, number][] {
  let tsunami = armTsunami(0, rules, random);
  const events: [TsunamiEvent, number][] = [];
  for (let tick = 0; tick < ticks(lengthMs); tick++) {
    const step = stepTsunami(tsunami, { tick, roundEndsAt: ticks(lengthMs), survivors }, rules, random);
    tsunami = step.tsunami;
    if (step.event) events.push([step.event, (tick * TICK_MS) / 1000]);
  }
  return events;
}
const at = (events: [TsunamiEvent, number][], wanted: TsunamiEvent) => events.filter(([e]) => e === wanted).map(([, s]) => Math.round(s * 100) / 100);

describe('tsunami schedule on a map with an escape', () => {
  const events = play(escape, 8 * 60_000, () => 0);

  it('warns first 120 s after the rise, then every 150 s', () => {
    assert.deepEqual(at(events, 'warn'), [120, 270, 420]);
  });

  it('takes the longest waits when drawn high', () => {
    assert.deepEqual(at(play(escape, 8 * 60_000, () => 0.999999), 'warn'), [180, 390]);
  });

  it('hits 8 s after the warning and ends 40 s after the hit', () => {
    assert.equal(at(events, 'hit')[0], 128);
    assert.equal(at(events, 'end')[0], 168);
  });

  it('releases the whole wave one zombie every 0.35 s', () => {
    const first = at(events, 'release').filter((s) => s < 168);
    assert.equal(first.length, 10);
    assert.equal(Math.round((first[1] - first[0]) * 100), 35);
  });
});

describe('tsunami schedule on a map without an escape', () => {
  it('sends one wave 25 s after the rise when the round draws one', () => {
    assert.deepEqual(at(play(terminal, 75_000, () => 0), 'warn'), [25]);
  });

  it('leaves half of the rounds alone', () => {
    assert.deepEqual(armTsunami(0, terminal, () => 0.5), NO_TSUNAMI);
    assert.equal(armTsunami(0, terminal, () => 0.49).phase, 'idle');
  });
});

describe('tsunami near the end of a round', () => {
  it('never hits in the last 15 s', () => {
    assert.deepEqual(at(play(escape, 142_000, () => 0), 'warn'), [], 'a hit at 128 s is inside the last 15 s of 142 s');
    assert.deepEqual(at(play(escape, 144_000, () => 0), 'warn'), [120]);
  });
});

describe('tsunami size', () => {
  it('is 2.5 per standing survivor from 6 to 14', () => {
    assert.deepEqual([0, 1, 3, 4, 5, 6, 20].map((n) => tsunamiSize(n, escape)), [6, 6, 8, 10, 13, 14, 14]);
  });

  it('is halved on a map without an escape, from 4 to 7', () => {
    assert.deepEqual([0, 3, 4, 5, 20].map((n) => tsunamiSize(n, terminal)), [4, 4, 5, 6, 7]);
  });
});

describe('tsunami span', () => {
  it('is known from the warning on, so a late arrival can be told', () => {
    assert.equal(tsunamiSpan(NO_TSUNAMI), null);
    const warning: Tsunami = { phase: 'warning', hitsAt: 600, nextAt: null };
    assert.deepEqual(tsunamiSpan(warning), { hitsAt: 600, endsAt: 600 + ticks(40_000) });
  });
});
