import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STATIONS } from '@calindra-strike/shared';
import { compose, degreeMidi, songSeconds } from '../src/game/music/compose.ts';
import { SONGS } from '../src/game/music/songs.ts';
import { renderSong } from '../src/game/music/synth.ts';
import { StationTracks } from '../src/game/station-tracks.ts';

test('every station has its own song', () => {
  assert.deepEqual(Object.keys(SONGS).toSorted(), Object.keys(STATIONS).toSorted());
  const seeds = new Set(Object.values(SONGS).map((song) => song.seed));
  assert.equal(seeds.size, Object.keys(SONGS).length, 'no two stations share a melody seed');
});

test('a score is the same every time, fits the loop and has every part the song asks for', () => {
  for (const [station, song] of Object.entries(SONGS)) {
    const notes = compose(song);
    assert.deepEqual(compose(song), notes, `${station} is deterministic`);
    const length = songSeconds(song);
    for (const note of notes) {
      assert.ok(note.at >= 0 && note.at < length, `${station} note inside the loop`);
      assert.ok(note.len > 0 && note.vel > 0 && note.vel <= 1);
    }
    const parts = new Set(notes.map((note) => note.part));
    assert.ok(parts.has('lead'), `${station} has a melody`);
    assert.equal(parts.has('chords'), song.comping !== 'off');
    assert.equal(parts.has('bass'), song.bass !== 'off');
    assert.equal(parts.has('kick'), Boolean(song.drums));
  }
});

test('the melody lands on a chord tone on every beat it starts on, so it agrees with the harmony', () => {
  for (const [station, song] of Object.entries(SONGS)) {
    const beat = 60 / song.bpm;
    const bar = 4 * beat;
    for (const note of compose(song).filter((n) => n.part === 'lead')) {
      const barIndex = Math.floor(note.at / bar + 1e-9);
      const inBar = note.at - barIndex * bar;
      if (Math.abs(inBar / beat - Math.round(inBar / beat)) > 1e-6) continue;
      const chord = song.progression[barIndex % song.progression.length];
      const classes = [0, 2, 4, ...(chord.seventh ? [6] : [])].map((t) => degreeMidi(song, chord.degree + t) % 12);
      // The closing note of a phrase is the key's root, which is allowed over any chord.
      const pitchClass = note.midi % 12;
      assert.ok(classes.includes(pitchClass) || pitchClass === song.root % 12, `${station} beat note ${note.midi} fits bar ${barIndex}`);
    }
  }
});

test('a rendered song is exactly one loop long, finite and below full scale', () => {
  const song = { ...SONGS.forja, bars: 4 };
  const rate = 8000;
  const samples = renderSong(song, compose(song), rate);
  assert.equal(samples.length, Math.round(songSeconds(song) * rate));
  let peak = 0;
  for (const s of samples) {
    assert.ok(Number.isFinite(s));
    peak = Math.max(peak, Math.abs(s));
  }
  assert.ok(peak > 0.5 && peak <= 0.9 + 1e-6, `peak ${peak}`);
  assert.deepEqual(renderSong(song, compose(song), rate), samples, 'deterministic');
});

test('a station without an operator track plays its generated song', async () => {
  const tracks = new StationTracks<string>(() => Promise.resolve(new Response(null, { status: 404 })));
  await tracks.load('forja', () => assert.fail('nothing to decode'), async (station) => `song of ${station}`);
  assert.deepEqual(tracks.get('forja'), { kind: 'ready', buffer: 'song of forja' });
  await tracks.load('escritorio', () => assert.fail('nothing to decode'), () => Promise.reject(new Error('no worker')));
  assert.equal(tracks.get('escritorio').kind, 'silent');
});

test('an operator track wins over the generated song', async () => {
  const tracks = new StationTracks<string>(() => Promise.resolve(new Response('track')));
  await tracks.load('shopping', async () => 'operator', async () => assert.fail('not generated'));
  assert.deepEqual(tracks.get('shopping'), { kind: 'ready', buffer: 'operator' });
});
