import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_WARNING_SECONDS } from '@calindra-strike/shared';
import { explorerNeon, explorerTension, type ExplorerEruption } from '../src/debug/scenario-eruption.ts';
import { StationTracks } from '../src/game/station-tracks.ts';
import { BEATLESS_RISER_SECONDS, PHRASE_BARS, RISER_GAIN, TEMPO_SHARE, advanceWarp, renderRiser, riserEvents, riserGainOf, tempoRateOf } from '../src/game/music/eruption-music.ts';

const BPM = 96;
const BEAT = 60 / BPM;
const BAR = 4 * BEAT;

describe('tempo of the volcano song', () => {
  it('plays the normal song exactly in quiet', () => {
    assert.equal(tempoRateOf(0), 1);
    assert.equal(tempoRateOf(-1), 1);
  });

  it('speeds up to 1.12x at most, and climbs with the tension', () => {
    assert.equal(tempoRateOf(1), 1 + TEMPO_SHARE);
    assert.equal(tempoRateOf(7), 1 + TEMPO_SHARE);
    assert.ok(tempoRateOf(1) <= 1.12);
    let last = tempoRateOf(0);
    for (let t = 0.05; t <= 1; t += 0.05) {
      assert.ok(tempoRateOf(t) >= last);
      last = tempoRateOf(t);
    }
  });

  it('runs the playhead ahead by the extra song time, summed frame by frame', () => {
    assert.equal(advanceWarp(3, 0, 1), 3);
    assert.ok(Math.abs(advanceWarp(0, 1, 2) - 2 * TEMPO_SHARE) < 1e-12);
    const stepped = [0.25, 0.25, 0.25, 0.25].reduce((warp, dt) => advanceWarp(warp, 0.5, dt), 0);
    assert.ok(Math.abs(stepped - advanceWarp(0, 0.5, 1)) < 1e-12);
  });

  it('keeps the riser silent in quiet and at full gain at full tension', () => {
    assert.equal(riserGainOf(0), 0);
    assert.equal(riserGainOf(1), RISER_GAIN);
    assert.equal(riserGainOf(2), RISER_GAIN);
  });
});

describe('riser pattern', () => {
  const events = riserEvents(BPM, 24);

  it('puts every hat and snare on the beat grid', () => {
    for (const event of events.filter((e) => e.kind !== 'sweep')) {
      const eighths = event.at / (BEAT / 2);
      assert.ok(Math.abs(eighths - Math.round(eighths)) < 1e-9, `${event.kind} at ${event.at} is off the grid`);
    }
  });

  it('plays eight hats and the backbeat snare each bar, and sweeps the last bar of each phrase', () => {
    const hats = events.filter((e) => e.kind === 'hat');
    const snares = events.filter((e) => e.kind === 'snare');
    const sweeps = events.filter((e) => e.kind === 'sweep');
    assert.equal(hats.length, 24 * 8);
    assert.equal(snares.length, 24 * 2);
    assert.deepEqual(sweeps.map((e) => Math.round(e.at / BAR)), [3, 7, 11, 15, 19, 23]);
    for (const snare of snares) assert.ok([1, 3].includes(Math.round(snare.at / BEAT) % 4));
    assert.ok(events.every((e) => e.at < 24 * BAR));
  });

  it('builds: the sweep bar is louder than the bar before it, which has the same hats and snares', () => {
    const sampleRate = 8000;
    const samples = renderRiser({ sampleRate, lengthSamples: Math.round(24 * BAR * sampleRate), bpm: BPM, seed: 7 });
    const rms = (bar: number) => {
      const from = Math.round(bar * BAR * sampleRate);
      const to = Math.round((bar + 1) * BAR * sampleRate);
      let sum = 0;
      for (let i = from; i < to; i++) sum += samples[i] * samples[i];
      return Math.sqrt(sum / (to - from));
    };
    assert.equal(PHRASE_BARS, 4);
    assert.ok(rms(3) > rms(2));
  });

  it('renders the same riser on every client, and finite samples', () => {
    const spec = { sampleRate: 4000, lengthSamples: 4000 * 8, bpm: BPM, seed: 1971 };
    const first = renderRiser(spec);
    assert.deepEqual(renderRiser(spec), first);
    assert.ok(first.every((x) => Number.isFinite(x)));
  });

  it('swells without a tempo and starts and ends silent, so the loop has no click', () => {
    const sampleRate = 4000;
    const length = Math.round(BEATLESS_RISER_SECONDS * sampleRate);
    const swell = renderRiser({ sampleRate, lengthSamples: length, bpm: null, seed: 1 });
    assert.equal(swell.length, length);
    assert.ok(Math.abs(swell[0]) < 1e-9);
    assert.ok(Math.abs(swell[length - 1]) < 1e-3);
    assert.ok(swell.some((x) => Math.abs(x) > 0.01));
  });
});

describe('station tempo', () => {
  it('knows the tempo only of a station that plays its generated song', async () => {
    const generated = new StationTracks<string>(() => Promise.resolve(new Response(null, { status: 404 })));
    assert.equal(generated.bpmOf('forja-vulcao'), null);
    await generated.load('forja-vulcao', async () => 'decoded', async () => 'song');
    assert.equal(generated.bpmOf('forja-vulcao'), BPM);

    const supplied = new StationTracks<string>(() => Promise.resolve(new Response('track')));
    await supplied.load('forja-vulcao', async () => 'operator track');
    assert.equal(supplied.bpmOf('forja-vulcao'), null);
  });
});

describe('explorer clock for the music and the neon', () => {
  const warning: ExplorerEruption = { view: { phase: 'warning', untilMs: ERUPTION_WARNING_SECONDS * 1000 }, mood: { glow: 0, flood: 0, soot: 0 }, at: 0 };

  it('is quiet with no eruption', () => {
    assert.equal(explorerTension(null), 0);
    assert.equal(explorerNeon(null, false), 1);
  });

  it('is at full tension in the flood, and the neon is at its usual light at the warning start', () => {
    const flood: ExplorerEruption = { view: { phase: 'flood', untilMs: 26_000 }, mood: { glow: 1, flood: 0.5, soot: 1 }, at: 20_000 };
    assert.equal(explorerTension(flood), 1);
    assert.equal(explorerTension(warning), 0);
    assert.equal(explorerNeon(warning, false), 1);
    assert.equal(explorerNeon(warning, true), 1);
  });
});
