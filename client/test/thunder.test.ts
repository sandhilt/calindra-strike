import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_STRIKE_MAX_UNITS, WEATHER_STRIKE_MIN_UNITS } from '@calindra-strike/shared';
import { THUNDER_MAX_DECAY_SECONDS, thunderLayers } from '../src/game/thunder.ts';

const DISTANCES = [WEATHER_STRIKE_MIN_UNITS, 1000, 1500, 2000, WEATHER_STRIKE_MAX_UNITS];
/** Small speakers barely play below this, so a thunder needs a layer above it. */
const SMALL_SPEAKER_HZ = 150;

test('every strike, near or far, is heard on small speakers', () => {
  for (const d of DISTANCES) {
    const audible = thunderLayers(d).filter((l) => l.hz >= SMALL_SPEAKER_HZ);
    assert.ok(audible.some((l) => l.gain >= 0.15), `${d} units`);
  }
});

test('a thunder rolls for seconds, never before it is due, within the noise buffer', () => {
  for (const d of DISTANCES) {
    const layers = thunderLayers(d);
    assert.ok(layers.every((l) => l.at >= 0 && l.decay <= THUNDER_MAX_DECAY_SECONDS), `${d} units`);
    assert.ok(Math.max(...layers.map((l) => l.at + l.attack + l.decay)) >= 2.5, `${d} units`);
  }
});

test('a near strike cracks and is louder, a far one only rumbles', () => {
  const crack = (d: number) => thunderLayers(d).find((l) => l.filter === 'highpass')?.gain ?? 0;
  const peak = (d: number) => Math.max(...thunderLayers(d).map((l) => l.gain));
  assert.ok(crack(WEATHER_STRIKE_MIN_UNITS) > 0.2);
  assert.equal(crack(WEATHER_STRIKE_MAX_UNITS), 0);
  assert.ok(peak(WEATHER_STRIKE_MIN_UNITS) > peak(WEATHER_STRIKE_MAX_UNITS));
});
