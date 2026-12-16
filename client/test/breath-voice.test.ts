import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breathVoice } from '../src/game/breath-voice.ts';

test('a breath in is a thin high voice sucked in slowly, its formants rising', () => {
  const v = breathVoice('in', 1, 0.36, 0.5);
  assert.ok(v.formants.length >= 3, 'shaped by several formants, not one hiss');
  assert.ok(v.formants.every((f) => f.to > f.from), 'the formants glide up');
  assert.ok(v.attack > v.release * 0.8, 'it swells in slowly');
});

test('a breath out is an open lower voice pushed out fast, its formants falling, over the chest', () => {
  const v = breathVoice('out', 1, 0.54, 0.5);
  const inhale = breathVoice('in', 1, 0.54, 0.5);
  assert.ok(v.formants.every((f) => f.to < f.from), 'the formants glide down');
  assert.ok(v.formants[0].from < inhale.formants[0].from, 'lower than the breath in');
  assert.ok(v.attack < v.release / 3, 'it bursts out and trails off');
  assert.ok(v.chest.weight > inhale.chest.weight, 'the chest carries the breath out');
  assert.ok(v.gain > inhale.gain, 'louder than the breath in');
});

test('a breath fits its slot, follows the loudness and never sounds the same twice', () => {
  for (const slot of [0.2, 0.36, 0.9, 3]) {
    const v = breathVoice('out', 1, slot, 0.5);
    assert.ok(v.attack + v.release <= Math.max(slot, 0.18) + 1e-9, `fits a ${slot} s slot`);
  }
  assert.equal(breathVoice('in', 0, 0.4, 0.5).gain, 0);
  assert.ok(breathVoice('in', 0.5, 0.4, 0.5).gain < breathVoice('in', 1, 0.4, 0.5).gain);
  assert.notEqual(breathVoice('out', 1, 0.5, 0).formants[0].from, breathVoice('out', 1, 0.5, 1).formants[0].from);
});
