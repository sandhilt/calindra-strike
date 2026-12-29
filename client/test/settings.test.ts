import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { NO_OUTFIT } from '@calindra-strike/shared';
import { loadSettings } from '../src/settings.ts';

const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
afterEach(() => {
  if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});
function saved(value: unknown): void {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => JSON.stringify(value) } });
}

test('the radio voice is on by default and stays off once a player mutes it', () => {
  saved({});
  assert.equal(loadSettings().radioVoice, true);
  saved({ radioVoice: false });
  assert.equal(loadSettings().radioVoice, false);
  saved({ radioVoice: 'no' });
  assert.equal(loadSettings().radioVoice, true, 'garbage falls back to the default');
});

test('the gun is on the right by default and moves to the left only for an explicit true', () => {
  saved({});
  assert.equal(loadSettings().leftHanded, false);
  saved({ leftHanded: true });
  assert.equal(loadSettings().leftHanded, true);
  for (const bad of ['yes', 1, null]) {
    saved({ leftHanded: bad });
    assert.equal(loadSettings().leftHanded, false, String(bad));
  }
});

test('the menu music plays unless a save explicitly mutes it', () => {
  saved({});
  assert.equal(loadSettings().menuMusicMuted, false, 'a save from before the button keeps its music');
  saved({ menuMusicMuted: true });
  assert.equal(loadSettings().menuMusicMuted, true);
  saved({ menuMusicMuted: false });
  assert.equal(loadSettings().menuMusicMuted, false);
  for (const bad of ['true', 1, null]) {
    saved({ menuMusicMuted: bad });
    assert.equal(loadSettings().menuMusicMuted, false, String(bad));
  }
});

test('music volume defaults, preserves mute and clamps finite saved values', () => {
  for (const [musicVolume, expected] of [
    [undefined, 0.8], ['0.2', 0.8], [null, 0.8], [0, 0], [0.3, 0.3], [-0.1, 0], [1.1, 1],
  ]) {
    saved({ musicVolume });
    assert.equal(loadSettings().musicVolume, expected);
  }
});

test('the outfit is the plain soldier by default and keeps a saved id of the table', () => {
  saved({});
  assert.equal(loadSettings().outfit, NO_OUTFIT);
  saved({ outfit: 3 });
  assert.equal(loadSettings().outfit, 3);
  for (const bad of [99, -1, 1.5, 'frog', null]) {
    saved({ outfit: bad });
    assert.equal(loadSettings().outfit, NO_OUTFIT, String(bad));
  }
});

test('death replay defaults on for new and old saves and respects an explicit opt-out', () => {
  for (const value of [null, { name: 'old save' }, { deathReplay: 'false' }, { deathReplay: true }]) {
    saved(value);
    assert.equal(loadSettings().deathReplay, true);
  }
  saved({ deathReplay: false });
  assert.equal(loadSettings().deathReplay, false);
});
