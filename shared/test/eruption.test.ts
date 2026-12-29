import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_BASE_HALF_UNITS, ERUPTION_FLOOD_HEIGHT_UNITS, ERUPTION_FLOOD_SECONDS, ERUPTION_MIN_GAP_SECONDS, ERUPTION_SPREAD_SECONDS, ERUPTION_TAIL_SECONDS, ERUPTION_WARNING_SECONDS, ERUPTION_SCORE_SHARES, TICK_RATE } from '../src/constants.ts';
import { distanceFromVolcano, eruptionAtTicks, eruptionField, eruptionFits, eruptionsOwed, floodArrivalSeconds, floodEndTick, floodFrontUnits, floodReaches, floodStartTick, mapErupts, QUIET, stepEruption, type EruptionState } from '../src/eruption.ts';
import { getMaps, type MapDef } from '../src/index.ts';

const WARNING_TICKS = ERUPTION_WARNING_SECONDS * TICK_RATE;
const FLOOD_TICKS = ERUPTION_FLOOD_SECONDS * TICK_RATE;
const DURATION_TICKS = 60 * 60 * TICK_RATE; // a one-hour match, so the eruptions fit with room to spare

describe('eruptionAtTicks', () => {
  it('draws two eruptions for a five-minute match', () => {
    assert.equal(eruptionAtTicks(0, DURATION_TICKS, [0.5, 0.5]).length, 2);
    assert.equal(eruptionAtTicks(0, 300 * TICK_RATE, [0.5, 0.5]).length, 2);
  });

  it('leaves the moment open by half a minute or more in a five-minute match', () => {
    const FIVE_MINUTES = 300 * TICK_RATE;
    const earliest = eruptionAtTicks(0, FIVE_MINUTES, [0, 0]);
    const latest = eruptionAtTicks(0, FIVE_MINUTES, [0.999, 0.999]);
    assert.equal(earliest.length, 2);
    earliest.forEach((at, k) => assert.ok(latest[k] - at >= 30 * TICK_RATE, `eruption ${k} moves ${(latest[k] - at) / TICK_RATE} s`));
  });

  it('starts every eruption inside the match window, in order, and never two that overlap', () => {
    const start = 1000;
    for (let i = 0; i < 200; i++) {
      const rolls = [i / 200, (i * 7 % 200) / 200];
      const ticks = eruptionAtTicks(start, DURATION_TICKS, rolls);
      for (const [k, at] of ticks.entries()) {
        assert.ok(at >= start + DURATION_TICKS * 0.1, `eruption ${k} starts too early at ${at}`);
        assert.ok(at + WARNING_TICKS + FLOOD_TICKS <= start + DURATION_TICKS * 0.9, `eruption ${k} runs past the window`);
        if (k > 0) assert.ok(at >= ticks[k - 1] + WARNING_TICKS + FLOOD_TICKS, `eruptions ${k - 1} and ${k} overlap`);
      }
    }
  });
});

describe('eruptionsOwed', () => {
  it('owes one eruption from a quarter of the score limit and both from 60 percent', () => {
    assert.equal(eruptionsOwed(0), 0);
    assert.equal(eruptionsOwed(0.24), 0);
    assert.equal(eruptionsOwed(0.25), 1);
    assert.equal(eruptionsOwed(0.6), 2);
    assert.equal(eruptionsOwed(1), 2);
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

const BOUNDS = { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 };
const CENTRE = { x: 0, z: 0 };
const FAR_CORNER = { x: 990, z: 990 };
const flood = (untilTick: number): EruptionState => ({ kind: 'flood', untilTick });

describe('floodReaches', () => {
  const floodStart = 10_000;
  const untilTick = floodStart + ERUPTION_FLOOD_SECONDS * TICK_RATE;

  it('covers only the floor below the flood level, and nothing while the volcano is not flooding', () => {
    assert.equal(floodReaches({ bounds: BOUNDS }, flood(untilTick), floodStart, { ...CENTRE, y: 0 }), true);
    assert.equal(floodReaches({ bounds: BOUNDS }, flood(untilTick), floodStart, { ...CENTRE, y: ERUPTION_FLOOD_HEIGHT_UNITS }), false);
    assert.equal(floodReaches({ bounds: BOUNDS }, flood(untilTick), floodStart, { ...CENTRE, y: 28 }), false);
    assert.equal(floodReaches({ bounds: BOUNDS }, { kind: 'warning', untilTick }, floodStart, { ...CENTRE, y: 0 }), false);
    assert.equal(floodReaches({ bounds: BOUNDS }, QUIET, floodStart, { ...CENTRE, y: 0 }), false);
  });

  it('starts at the volcano and runs out to the far corner over the spread, so bare floor ahead of the front stays dry', () => {
    const spread = ERUPTION_SPREAD_SECONDS * TICK_RATE;
    const at = (tick: number, feet: { x: number; z: number }) => floodReaches({ bounds: BOUNDS }, flood(untilTick), tick, { ...feet, y: 0 });
    assert.equal(at(floodStart, CENTRE), true, 'the middle is flooded at once');
    assert.equal(at(floodStart, FAR_CORNER), false, 'the far corner is still dry when the flood starts');
    assert.equal(at(floodStart + spread, FAR_CORNER), true, 'and is reached when the spread ends');
    for (const foot of [{ x: ERUPTION_BASE_HALF_UNITS + 5, z: 0 }, { x: ERUPTION_BASE_HALF_UNITS + 5, z: ERUPTION_BASE_HALF_UNITS + 5 }]) {
      assert.equal(at(floodStart, foot), false, 'the foot of the volcano is dry as the flood starts');
      assert.equal(at(floodStart + TICK_RATE / 2, foot), true, 'and the first floor the lava reaches, on the sides as in the corners');
    }
  });

  it('keeps the front monotonic and its radius within the map corners', () => {
    let previous = 0;
    for (let s = 0; s <= ERUPTION_SPREAD_SECONDS + 2; s += 0.5) {
      const r = floodFrontUnits(BOUNDS, s);
      assert.ok(r >= previous);
      previous = r;
    }
    assert.equal(floodFrontUnits(BOUNDS, 0), 0);
    assert.equal(previous, distanceFromVolcano(BOUNDS, BOUNDS.maxX, BOUNDS.maxZ));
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

describe('eruptionAtTicks schedule', () => {
  const MATCH = (s: number) => s * TICK_RATE;
  const E = (ERUPTION_WARNING_SECONDS + ERUPTION_FLOOD_SECONDS) * TICK_RATE;

  it('leaves the tail and the quiet gap around every eruption, in every seed', () => {
    for (const minutes of [5, 8, 12]) {
      const duration = MATCH(minutes * 60);
      for (let i = 0; i < 300; i++) {
        const rolls = [(i * 13 % 300) / 300, (i * 29 % 300) / 300];
        const ticks = eruptionAtTicks(0, duration, rolls);
        assert.equal(ticks.length, ERUPTION_SCORE_SHARES.length);
        ticks.forEach((at, k) => {
          assert.ok(at + E + ERUPTION_TAIL_SECONDS * TICK_RATE <= duration, `eruption ${k} runs into the match end`);
          if (k > 0) assert.ok(at - (ticks[k - 1] + E) >= ERUPTION_MIN_GAP_SECONDS * TICK_RATE, `less than the quiet gap between ${k - 1} and ${k}`);
        });
      }
    }
  });

  it('gives at least one eruption from 90 s up, and none in a match too short for one', () => {
    for (let s = 90; s <= 600; s += 15) {
      assert.ok(eruptionAtTicks(0, MATCH(s), [0.5, 0.5]).length >= 1, `${s} s`);
    }
    assert.deepEqual(eruptionAtTicks(0, MATCH(30), [0.5, 0.5]), []);
  });

  it('gives fewer when the match is too short for two', () => {
    assert.equal(eruptionAtTicks(0, MATCH(110), [0.5, 0.5]).length, 1);
  });
});

describe('eruptionFits', () => {
  it('needs the warning, the flood and the tail to fit before the match end', () => {
    const need = (ERUPTION_WARNING_SECONDS + ERUPTION_FLOOD_SECONDS + ERUPTION_TAIL_SECONDS) * TICK_RATE;
    assert.equal(eruptionFits(100, 100 + need), true);
    assert.equal(eruptionFits(101, 100 + need), false);
  });
});

describe('eruptionField', () => {
  it('reads [flood, until] and treats anything malformed as no eruption', () => {
    assert.deepEqual(eruptionField([1, 12000]), [1, 12000]);
    assert.deepEqual(eruptionField([0, 0]), [0, 0]);
    for (const bad of [undefined, null, 'x', [], [1], [2, 5], [1, '5'], [1, Number.NaN], [1, Infinity], { 0: 1, 1: 2 }, [1, 2, 3]]) {
      assert.equal(eruptionField(bad), undefined, JSON.stringify(bad));
    }
  });
});

describe('floodEndTick', () => {
  it('counts the flood end from the warning or the flood, and is undefined while quiet', () => {
    assert.equal(floodEndTick({ kind: 'warning', untilTick: 100 }), 100 + FLOOD_TICKS);
    assert.equal(floodEndTick({ kind: 'flood', untilTick: 500 }), 500);
    assert.equal(floodEndTick(QUIET), undefined);
  });
});

describe('floodArrivalSeconds', () => {
  const bounds = (getMaps().find((map) => map.id === 'forja-vulcao') as MapDef).bounds;
  const farthest = distanceFromVolcano(bounds, bounds.maxX, bounds.maxZ);

  it('is the inverse of floodFrontUnits: the front stands on the spot at the arrival time', () => {
    for (const share of [0.1, 0.4, 0.75, 0.95]) {
      const distance = farthest * share;
      assert.ok(Math.abs(floodFrontUnits(bounds, floodArrivalSeconds(bounds, distance)) - distance) < 1e-6, `share ${share}`);
    }
  });

  it('is 0 on the foot of the volcano and the spread time at the farthest corner', () => {
    assert.equal(floodArrivalSeconds(bounds, 0), 0);
    assert.equal(floodArrivalSeconds(bounds, farthest), ERUPTION_SPREAD_SECONDS);
  });
});

describe('floodStartTick', () => {
  it('is the end of the warning in a warning and the start of the flood in a flood', () => {
    assert.equal(floodStartTick({ kind: 'warning', untilTick: 900 }), 900);
    assert.equal(floodStartTick({ kind: 'flood', untilTick: 900 + FLOOD_TICKS }), 900);
  });

  it('is undefined while the volcano is quiet', () => {
    assert.equal(floodStartTick(QUIET), undefined);
  });
});
