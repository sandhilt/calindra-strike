import { describe, it } from 'node:test';
import { ERUPTION_FLOOD_SECONDS, ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import assert from 'node:assert/strict';
import { eruptionBanner } from '../src/game/eruption.ts';
import { ERUPTION_CHOICES, ERUPTION_CYCLE_MS, explorerDrainClock, explorerEruption, parseEruption, parseFloodAt } from '../src/debug/scenario-eruption.ts';
import { viewerRequest } from '../src/debug/weapon-debug.ts';

describe('the explorer eruption row', () => {
  it('lists each choice once, with none first', () => {
    const values = ERUPTION_CHOICES.map((choice) => choice.v);
    assert.equal(values[0], 'none');
    assert.equal(new Set(values).size, values.length);
  });

  it('shows the draining and cooling grates as stills, with the clock they read', () => {
    assert.equal(explorerEruption('drain', 0)?.view, null);
    assert.equal(explorerDrainClock(explorerEruption('drain', 0)!).sinceFloodMs, 4500);
    assert.equal(explorerDrainClock(explorerEruption('cool', 0)!).sinceFloodMs, 9000);
    assert.equal(explorerDrainClock(explorerEruption('warning', 0)!).floodMs, null);
  });

  it('quiets the grates when there is no eruption', () => {
    assert.deepEqual(explorerDrainClock(null, 5000), { floodMs: null, sinceFloodMs: Infinity, ranMs: 0, nowMs: 5000 });
  });

  it('shows nothing for none, whatever the clock says', () => {
    assert.equal(explorerEruption('none', 12_000), null);
  });

  it('holds each still in its own phase', () => {
    assert.equal(explorerEruption('warning', 0)?.view?.phase, 'warning');
    assert.equal(explorerEruption('rising', 0)?.view?.phase, 'flood', 'the still reads its own time, not the clock');
    assert.equal(explorerEruption('rising', 0)?.at, 10_750);
    assert.equal(explorerEruption('flood', 0)?.view?.phase, 'flood');
    assert.equal(explorerEruption('after', 0)?.view, null);
    assert.equal(explorerEruption('after', 0)?.at, (ERUPTION_WARNING_SECONDS + ERUPTION_FLOOD_SECONDS) * 1000 + 5000, 'five seconds after the flood ends');
    assert.ok((explorerEruption('after', 0)?.mood.soot ?? 0) > 0, 'the soot is still on the scenery');
  });

  it('plays the whole sequence on a loop, with the soot clearing after the flood', () => {
    assert.equal(explorerEruption('cycle', 0)?.view?.phase, 'warning');
    assert.equal(explorerEruption('cycle', 11_000)?.view?.phase, 'flood');
    assert.equal(explorerEruption('cycle', 30_000)?.view, null);
    assert.equal(explorerEruption('cycle', ERUPTION_CYCLE_MS)?.view?.phase, 'warning', 'the loop starts again');
    assert.equal(explorerEruption('cycle', ERUPTION_CYCLE_MS - 1)?.mood.soot, 0, 'the soot is clear before the loop ends');
  });

  it('reads the URL value only when it names a real choice', () => {
    assert.equal(parseEruption('flood'), 'flood');
    assert.equal(parseEruption('none'), 'none');
    assert.equal(parseEruption('lava'), null);
    assert.equal(parseEruption(null), null);
  });

  it('holds the flood still at a given second of the flood, only for flood', () => {
    assert.equal(parseFloodAt('3'), 3);
    assert.equal(parseFloodAt('2.5'), 2.5);
    assert.equal(parseFloodAt(String(ERUPTION_FLOOD_SECONDS + 1)), null);
    assert.equal(parseFloodAt('-1'), null);
    assert.equal(parseFloodAt(null), null);
    assert.equal(explorerEruption('flood', 0, 3)?.at, (ERUPTION_WARNING_SECONDS + 3) * 1000);
    assert.equal(explorerEruption('rising', 0, 3)?.at, 10_750, 'floodAt only moves the flood still');
  });

  it('opens the explorer on the Vulcão from the URL', () => {
    const request = viewerRequest('?viewer&eruption=cycle');
    assert.equal(request?.eruption, 'cycle');
    assert.equal(viewerRequest('?viewer')?.eruption, null);
  });
});

describe('the explorer eruption banner', () => {
  it('has words during the warning and the flood, and none in the soot after it', () => {
    const banner = (choice: 'warning' | 'flood' | 'after') => {
      const state = explorerEruption(choice, 0);
      assert.ok(state);
      return eruptionBanner(state.view, state.at, false);
    };
    assert.ok(banner('warning'));
    assert.ok(banner('flood'));
    assert.equal(banner('after'), null);
  });
});
