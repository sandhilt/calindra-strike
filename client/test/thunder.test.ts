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

const VARIANTS = [0, 0.25, 0.5, 0.75, 1];

test('every variant keeps a thunder audible, within the noise buffer and rolling for seconds', () => {
  for (const d of DISTANCES) {
    for (const v of VARIANTS) {
      const layers = thunderLayers(d, v);
      assert.ok(layers.every((l) => l.at >= 0 && l.decay <= THUNDER_MAX_DECAY_SECONDS && l.gain > 0), `${d} units, variant ${v}`);
      assert.ok(layers.some((l) => l.hz >= SMALL_SPEAKER_HZ && l.gain >= 0.15), `${d} units, variant ${v}`);
      assert.ok(Math.max(...layers.map((l) => l.at + l.attack + l.decay)) >= 2.5, `${d} units, variant ${v}`);
    }
  }
});

test('the same variant gives the same thunder and another variant moves the rumbles', () => {
  assert.deepEqual(thunderLayers(1500, 0.3), thunderLayers(1500, 0.3));
  const starts = (v: number) => thunderLayers(1500, v).map((l) => l.at.toFixed(3)).join();
  assert.notEqual(starts(0.1), starts(0.8));
});

test('the roll rolls away: later rumbles are quieter and darker, and a far onset swells slower than a near one', () => {
  const rolls = thunderLayers(1500, 0.5).filter((l) => l.filter === 'lowpass' && l.hz > 150);
  assert.ok(rolls.length >= 5, 'five rumbles');
  for (const d of DISTANCES) {
    for (const v of VARIANTS.concat([0.3906, 0.1, 0.9])) {
      const roll = thunderLayers(d, v).filter((l) => l.filter === 'lowpass' && l.hz > 150);
      for (let i = 1; i < roll.length; i++) {
        assert.ok(roll[i].at > roll[i - 1].at, `rumble ${i} starts after the one before (${d} units, variant ${v})`);
        assert.ok(roll[i].gain < roll[i - 1].gain, `rumble ${i} is quieter than the one before (${d} units, variant ${v})`);
        assert.ok(roll[i].hz < roll[i - 1].hz, `and darker (${d} units, variant ${v})`);
      }
    }
  }
  const attack = (d: number) => thunderLayers(d).find((l) => l.filter === 'bandpass' && l.at === 0)?.attack ?? 0;
  assert.ok(attack(WEATHER_STRIKE_MAX_UNITS) > attack(WEATHER_STRIKE_MIN_UNITS));
});

test('a near strike cracks and is louder, a far one only rumbles', () => {
  const crack = (d: number) => thunderLayers(d).find((l) => l.filter === 'highpass')?.gain ?? 0;
  const peak = (d: number) => Math.max(...thunderLayers(d).map((l) => l.gain));
  assert.ok(crack(WEATHER_STRIKE_MIN_UNITS) > 0.2);
  assert.equal(crack(WEATHER_STRIKE_MAX_UNITS), 0);
  assert.ok(peak(WEATHER_STRIKE_MIN_UNITS) > peak(WEATHER_STRIKE_MAX_UNITS));
});
