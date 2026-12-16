import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compose, songSeconds } from '../src/game/music/compose.ts';
import { MENU_SONG, SONGS } from '../src/game/music/songs.ts';
import { STATION_MUSIC_RATE, renderMusic } from '../src/game/music/station-music.ts';
import { MENU_FADE_IN_SECONDS, MenuMusic, menuMusicGain, type MenuAudio } from '../src/game/menu-music.ts';

test('the menu song is its own piece: no station shares its seed, and it has a pad, a bass, drums and a melody', () => {
  assert.ok(Object.values(SONGS).every((song) => song.seed !== MENU_SONG.seed));
  const parts = new Set(compose(MENU_SONG).map((note) => note.part));
  for (const part of ['lead', 'chords', 'bass', 'kick', 'snare', 'hat'] as const) assert.ok(parts.has(part), part);
});

test('the menu loop renders to its full length, loud enough and never clipping', () => {
  const samples = renderMusic('menu');
  assert.equal(samples.length, Math.round(songSeconds(MENU_SONG) * STATION_MUSIC_RATE));
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  assert.ok(peak > 0.5 && peak <= 1, `peak ${peak}`);
});

test('the gain follows both sliders and is silent when either is at zero', () => {
  assert.equal(menuMusicGain(0, 1, false), 0);
  assert.equal(menuMusicGain(1, 0, false), 0);
  assert.ok(menuMusicGain(1, 1, false) > menuMusicGain(0.5, 1, false));
  assert.ok(menuMusicGain(1, 1, false) > menuMusicGain(1, 0.5, false));
});

test('the lobby mute silences the menu music whatever the sliders say', () => {
  assert.equal(menuMusicGain(1, 1, true), 0);
  assert.equal(menuMusicGain(0.5, 0.5, true), 0);
  assert.ok(menuMusicGain(1, 1, false) > 0, 'and unmuting gives it back');
});

interface Ramp { kind: 'set' | 'ramp'; value: number; at: number }

function fakeAudio() {
  const ramps: Ramp[] = [];
  const events: string[] = [];
  const gain = {
    gain: {
      value: 0,
      setValueAtTime(value: number, at: number) { ramps.push({ kind: 'set', value, at }); },
      linearRampToValueAtTime(value: number, at: number) { ramps.push({ kind: 'ramp', value, at }); },
      cancelScheduledValues() {},
    },
    connect() {},
  };
  const source = {
    buffer: null as unknown,
    loop: false,
    connect() {},
    start() { events.push('start'); },
  };
  const audio: MenuAudio & { state: AudioContextState; allowResume: boolean } = {
    state: 'suspended',
    allowResume: true,
    currentTime: 10,
    destination: {} as AudioNode,
    async resume() { events.push('resume'); if (this.allowResume) this.state = 'running'; },
    close: async () => { events.push('close'); },
    createGain: () => gain as unknown as GainNode,
    createBufferSource: () => source as unknown as AudioBufferSourceNode,
  };
  return { audio, ramps, events, source };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('waits for a gesture, then swells in on a loop, and is cut at once when the lobby goes', async () => {
  const fake = fakeAudio();
  const target = new EventTarget();
  let created = 0;
  const music = new MenuMusic({
    createAudio: () => { created++; return fake.audio; },
    loadLoop: async () => ({}) as AudioBuffer,
    hasGesture: () => false,
    target,
    gain: 0.2,
  });
  music.start();
  await tick();
  assert.equal(created, 0, 'no audio before a gesture');
  target.dispatchEvent(new Event('pointerdown'));
  target.dispatchEvent(new Event('keydown'));
  await tick();
  assert.equal(created, 1, 'one context, however many gestures');
  assert.deepEqual(fake.events, ['resume', 'start']);
  assert.equal(fake.source.loop, true);
  assert.deepEqual(fake.ramps, [{ kind: 'set', value: 0, at: 10 }, { kind: 'ramp', value: 0.2, at: 10 + MENU_FADE_IN_SECONDS }]);
  music.stop();
  music.stop();
  assert.deepEqual(fake.events.filter((e) => e === 'close'), ['close'], 'closed once, right away');
});

test('keeps listening until a gesture really lets the audio run, as a touch only does on release', async () => {
  const fake = fakeAudio();
  fake.audio.allowResume = false;
  const target = new EventTarget();
  let created = 0;
  const music = new MenuMusic({
    createAudio: () => { created++; return fake.audio; },
    loadLoop: async () => ({}) as AudioBuffer,
    hasGesture: () => false,
    target,
    gain: 0.2,
  });
  music.start();
  target.dispatchEvent(new Event('pointerdown'));
  await tick();
  fake.audio.allowResume = true;
  target.dispatchEvent(new Event('pointerup'));
  await tick();
  assert.equal(created, 1);
  assert.equal(fake.audio.state, 'running');
  assert.deepEqual(fake.events.filter((e) => e === 'resume'), ['resume', 'resume']);
  target.dispatchEvent(new Event('keydown'));
  await tick();
  assert.equal(fake.events.filter((e) => e === 'resume').length, 2, 'no listener left once it runs');
  music.stop();
});

test('a lobby left before the loop is ready never starts it, and a muted one never builds audio', async () => {
  const fake = fakeAudio();
  let release: (b: AudioBuffer) => void = () => {};
  const music = new MenuMusic({
    createAudio: () => fake.audio,
    loadLoop: () => new Promise<AudioBuffer>((resolve) => { release = resolve; }),
    hasGesture: () => true,
    target: new EventTarget(),
    gain: 0.2,
  });
  music.start();
  music.stop();
  release({} as AudioBuffer);
  await tick();
  assert.ok(!fake.events.includes('start'));
  assert.ok(fake.events.includes('close'));

  let built = false;
  const muted = new MenuMusic({
    createAudio: () => { built = true; return fake.audio; },
    loadLoop: async () => ({}) as AudioBuffer,
    hasGesture: () => true,
    target: new EventTarget(),
    gain: 0,
  });
  muted.start();
  await tick();
  assert.equal(built, false);
});
