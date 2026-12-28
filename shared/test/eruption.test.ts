import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS, ERUPTIONS_PER_MATCH_MAX, TICK_RATE } from '../src/constants.ts';
import { eruptionAtTicks, mapErupts, QUIET, stepEruption, underFlood, type EruptionState } from '../src/eruption.ts';
import { getMaps } from '../src/index.ts';

const WARNING_TICKS = ERUPTION_WARNING_SECONDS * TICK_RATE;
const FLOOD_TICKS = ERUPTION_FLOOD_SECONDS * TICK_RATE;
const DURATION_TICKS = 60 * 60 * TICK_RATE; // a one-hour match, so the eruptions fit with room to spare

describe('eruptionAtTicks', () => {
  it('draws one eruption or two, never more than the cap', () => {
    assert.equal(eruptionAtTicks(0, DURATION_TICKS, 0, [0.5, 0.5]).length, 1);
    assert.equal(eruptionAtTicks(0, DURATION_TICKS, 0.99, [0.5, 0.5]).length, ERUPTIONS_PER_MATCH_MAX);
    assert.equal(ERUPTIONS_PER_MATCH_MAX, 2);
  });

  it('starts every eruption inside the match window, in order, and never two that overlap', () => {
    const start = 1000;
    for (let i = 0; i < 200; i++) {
      const rolls = [i / 200, (i * 7 % 200) / 200];
      const ticks = eruptionAtTicks(start, DURATION_TICKS, rolls[0], rolls);
      for (const [k, at] of ticks.entries()) {
        assert.ok(at >= start + DURATION_TICKS * 0.2, `eruption ${k} starts too early at ${at}`);
        assert.ok(at + WARNING_TICKS + FLOOD_TICKS <= start + DURATION_TICKS * 0.85, `eruption ${k} runs past the window`);
        if (k > 0) assert.ok(at >= ticks[k - 1] + WARNING_TICKS + FLOOD_TICKS, `eruptions ${k - 1} and ${k} overlap`);
      }
    }
  });
});

describe('stepEruption', () => {
  it('goes quiet, warning, flood, quiet on the due ticks', () => {
    let state: EruptionState = QUIET;
    const at = 500;
    state = stepEruption(state, at - 1, at, false);
    assert.deepEqual(state, QUIET);
    state = stepEruption(state, at, at, false);
    assert.deepEqual(state, { kind: 'warning', untilTick: at + WARNING_TICKS });
    state = stepEruption(state, at + WARNING_TICKS - 1, undefined, false);
    assert.equal(state.kind, 'warning');
    state = stepEruption(state, at + WARNING_TICKS, undefined, false);
    assert.deepEqual(state, { kind: 'flood', untilTick: at + WARNING_TICKS + FLOOD_TICKS });
    state = stepEruption(state, at + WARNING_TICKS + FLOOD_TICKS, undefined, false);
    assert.deepEqual(state, QUIET);
  });

  it('keeps a due eruption waiting while a bug is planted, and runs it once the bug is gone', () => {
    const state = stepEruption(QUIET, 900, 500, true);
    assert.deepEqual(state, QUIET);
    assert.equal(stepEruption(state, 901, 500, false).kind, 'warning');
  });

  it('never stops a warning or a flood that has started, even when a bug is planted', () => {
    const warning: EruptionState = { kind: 'warning', untilTick: 100 };
    assert.equal(stepEruption(warning, 50, undefined, true), warning);
    const flood: EruptionState = { kind: 'flood', untilTick: 200 };
    assert.equal(stepEruption(flood, 150, undefined, true), flood);
  });

  it('stays quiet with nothing due', () => {
    assert.equal(stepEruption(QUIET, 10, undefined, false), QUIET);
  });
});

describe('underFlood', () => {
  const flood: EruptionState = { kind: 'flood', untilTick: 1 };
  it('covers the floor only while the flood runs', () => {
    assert.equal(underFlood(flood, 0), true);
    assert.equal(underFlood(flood, ERUPTION_FLOOD_HEIGHT_UNITS - 1), true);
    assert.equal(underFlood({ kind: 'warning', untilTick: 1 }, 0), false);
    assert.equal(underFlood(QUIET, 0), false);
  });

  it('spares anything standing at the flood line or higher, a 28 unit crate included', () => {
    assert.equal(underFlood(flood, ERUPTION_FLOOD_HEIGHT_UNITS), false);
    assert.equal(underFlood(flood, 28), false);
  });
});

describe('mapErupts', () => {
  it('is true only for the maps that set erupts', () => {
    assert.equal(mapErupts({ erupts: true }), true);
    assert.equal(mapErupts({}), false);
  });

  it('is set on the Forja: Vulcão and on no other map', () => {
    const erupting = getMaps().filter((map) => mapErupts(map)).map((map) => map.id);
    assert.deepEqual(erupting, ['forja-vulcao']);
  });
});
