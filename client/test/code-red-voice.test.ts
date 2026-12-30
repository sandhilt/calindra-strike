import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CODE_RED_SPEECH, CODE_RED_VOICE, CodeRedVoice } from '../src/game/base/code-red-voice.ts';
import { RADIO_VOICE } from '../src/game/speech.ts';

test('speaks once when the alarm changes from off to on, not on every snapshot', () => {
  const voice = new CodeRedVoice();
  assert.equal(voice.step(0), null);
  assert.equal(voice.step(0), null);
  assert.equal(voice.step(1440), CODE_RED_SPEECH);
  assert.equal(voice.step(1439), null);
  assert.equal(voice.step(1), null);
});

test('stays silent for a player who joins mid-alarm, then speaks for the next alarm', () => {
  const voice = new CodeRedVoice();
  assert.equal(voice.step(900), null, 'joining with the alarm already running must not speak');
  assert.equal(voice.step(899), null);
  assert.equal(voice.step(0), null);
  assert.equal(voice.step(1440), CODE_RED_SPEECH);
});

test('speaks again for a second alarm after the first ends', () => {
  const voice = new CodeRedVoice();
  assert.equal(voice.step(0), null);
  assert.equal(voice.step(600), CODE_RED_SPEECH);
  assert.equal(voice.step(0), null);
  assert.equal(voice.step(600), CODE_RED_SPEECH);
});

test('reset forgets the prior state so a later join mid-alarm stays silent', () => {
  const voice = new CodeRedVoice();
  assert.equal(voice.step(0), null);
  voice.reset();
  assert.equal(voice.step(500), null);
  assert.equal(voice.step(0), null);
  assert.equal(voice.step(500), CODE_RED_SPEECH);
});

test('uses a slow, low Portuguese public address voice distinct from the radio voice', () => {
  assert.equal(CODE_RED_VOICE.lang, 'pt-BR');
  assert.ok(CODE_RED_VOICE.pitch < RADIO_VOICE.pitch);
  assert.ok(CODE_RED_VOICE.rate < RADIO_VOICE.rate);
  assert.match(CODE_RED_SPEECH, /kernel panic/i);
  assert.match(CODE_RED_SPEECH, /heliporto/i);
});
