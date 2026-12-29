import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import type { EruptionView } from '../src/game/eruption.ts';
import { SMOKE_CLEAR_MS, SMOKE_HOLD_MS, TENSION_RELEASE_MS, eruptionSmoke, eruptionTension, lavaPour, neonLevel, floodEndedAt } from '../src/game/eruption-timeline.ts';

const START = 100_000;
const FLOOD_AT = START + ERUPTION_WARNING_SECONDS * 1000;
const END = FLOOD_AT + ERUPTION_FLOOD_SECONDS * 1000;

/** The eruption a client holds at `now`: the warning, the flood, then nothing with the flood's end remembered. */
function at(now: number): { view: EruptionView | null; lastEnd: number } {
  if (now < START) return { view: null, lastEnd: 0 };
  if (now < FLOOD_AT) return { view: { phase: 'warning', untilMs: FLOOD_AT }, lastEnd: 0 };
  if (now < END) return { view: { phase: 'flood', untilMs: END }, lastEnd: 0 };
  return { view: null, lastEnd: END };
}

const tension = (now: number) => eruptionTension(at(now).view, now, at(now).lastEnd);
const smoke = (now: number) => eruptionSmoke(at(now).view, now, at(now).lastEnd);
const neon = (now: number) => neonLevel(at(now).view, now, false);

describe('the eruption timeline', () => {
  it('never jumps, from the calm before the warning to the calm after the flood', () => {
    const STEP_MS = 16;
    for (const [name, level, most] of [['tension', tension, 0.02], ['smoke', smoke, 0.02], ['neon', neon, 0.13]] as const) {
      for (let now = START - 500; now < END + SMOKE_HOLD_MS + SMOKE_CLEAR_MS + 1000; now += STEP_MS) {
        const step = Math.abs(level(now + STEP_MS) - level(now));
        assert.ok(step <= most, `${name} steps ${step.toFixed(3)} at ${now - START} ms`);
      }
    }
  });

  it('is calm before the warning and calm again after the flood', () => {
    const after = END + SMOKE_HOLD_MS + SMOKE_CLEAR_MS;
    assert.equal(tension(START - 1), 0);
    assert.equal(tension(END + TENSION_RELEASE_MS), 0);
    assert.equal(smoke(START - 1), 0);
    assert.equal(smoke(after), 0);
    assert.equal(neon(START - 1), 1);
    assert.equal(neon(END), 1);
  });

  it('keeps the smoke up while the lava runs down the grates', () => {
    assert.equal(smoke(END - 1), 1);
    assert.equal(smoke(END + SMOKE_HOLD_MS), 1);
  });

  it('pours the lava down to the floor as the flood starts, and lets its tail run off after it', () => {
    const pour = (now: number) => lavaPour(at(now).view, now, at(now).lastEnd);
    assert.equal(pour(START), null);
    const late = pour(FLOOD_AT - 1);
    assert.ok(late && late.head > 0.99 && late.tail === 0);
    assert.deepEqual(pour(FLOOD_AT), { head: 1, tail: 0 });
    const tail = pour(END + 1000);
    assert.ok(tail && tail.head === 1 && tail.tail > 0 && tail.tail < 1);
    assert.equal(pour(END + 10_000), null);
  });

  it('blinks the neon faster toward the flood, and never over 3 times a second', () => {
    const darks = (from: number, to: number) => {
      let count = 0;
      for (let now = from + 1; now < to; now++) if (neon(now) < neon(now - 1) && neon(now) <= neon(now + 1)) count++;
      return count;
    };
    const early = darks(START, START + 3000);
    const late = darks(FLOOD_AT - 3000, FLOOD_AT);
    assert.ok(late > early, `${early} then ${late}`);
    for (let from = START; from <= FLOOD_AT - 1000; from += 100) assert.ok(darks(from, from + 1000) <= 3);
  });

  it('holds the neon steady for a player who asks for less motion', () => {
    for (let now = START; now < END; now += 50) assert.equal(neonLevel(at(now).view, now, true), 1);
  });
});

describe('a flood cut short by the end of its round', () => {
  it('calms the music and the smoke from the moment it stopped, not from its planned end', () => {
    const now = 100_000;
    const ended = floodEndedAt(now + 12_000, now);
    assert.equal(ended, now);
    assert.ok(eruptionTension(null, now + 11_000, ended) < 0.01);
    assert.ok(lavaPour(null, now + 11_000, ended) === null);
    assert.equal(floodEndedAt(now - 40, now), now - 40, 'an end that arrives late keeps its own time');
  });
});
