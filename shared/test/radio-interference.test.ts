import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  garbleLine, interferenceGoal, interferencePercent, restingInterference, stepInterference, type InterferenceInput,
} from '../src/index.ts';

const CALM: InterferenceInput = { storm: false, depthUnits: 0, dose: 0, blackout: false, satelliteDown: false, airEvent: false, onFoot: false };
const half = () => 0.5;

test('the goal adds up what the place and the base do to the radio, and the depth scales to about 0.65 at -860', () => {
  assert.equal(interferenceGoal(CALM, 0), 0);
  assert.equal(interferenceGoal({ ...CALM, storm: true }, 0), 0.35);
  assert.ok(Math.abs(interferenceGoal({ ...CALM, depthUnits: 860 }, 0) - 0.645) < 1e-9);
  assert.equal(interferenceGoal({ ...CALM, dose: 2 }, 0), 0.4, 'the dose is capped at 1');
  const all = interferenceGoal({ storm: true, depthUnits: 0, dose: 1, blackout: true, satelliteDown: true, airEvent: true, onFoot: false }, 0);
  assert.ok(Math.abs(all - (0.35 + 0.4 + 0.2 + 0.45 + 0.2)) < 1e-9);
});

test('the level rises at 5.5 a second and falls at 2.8, and stays inside 0 to 1', () => {
  let s = restingInterference(half);
  const blackout = { ...CALM, blackout: true };
  s = stepInterference(s, blackout, 0.1, half);
  assert.ok(Math.abs(s.level - 0.2 * 0.1 * 5.5) < 1e-9, 'a blackout of a tenth of a second lifts the level by its goal times the rate');
  for (let i = 0; i < 600; i++) s = stepInterference(s, { ...blackout, storm: true, dose: 1, depthUnits: 900, satelliteDown: true, airEvent: true }, 1 / 60, half);
  assert.ok(s.level <= 1 && s.level > 0.9, `capped near the goal, was ${s.level}`);
  const down = stepInterference(s, CALM, 1 / 60, half);
  assert.ok(down.level < s.level && s.level - down.level < s.level * 2.8 / 60 + 1e-9, 'it falls slower than it rose');
});

test('a spike comes only on foot, and only after its first gap', () => {
  const start = { ...restingInterference(() => 0), nextSpikeSeconds: 1 };
  const off = stepInterference(start, CALM, 2, half);
  assert.equal(off.spikeSeconds, 0, 'a spike waits for somebody on foot');
  const on = stepInterference(start, { ...CALM, onFoot: true }, 2, half);
  assert.ok(on.spikeSeconds > 0 && on.spikeLevel > 0, 'the spike starts on foot');
});

test('a whole percent for the wire', () => {
  assert.equal(interferencePercent(0), 0);
  assert.equal(interferencePercent(0.555), 56);
  assert.equal(interferencePercent(3), 100);
});

test('clear words come through untouched, and a loud line breaks up but stays mostly readable', () => {
  const line = 'Suporte, aqui é a base. Os zumbis tomaram o pátio, câmbio.';
  assert.equal(garbleLine(line, 0), line);
  assert.equal(garbleLine(line, 0.05), line, 'below the floor nothing breaks');
  assert.equal(garbleLine(line, 1), garbleLine(line, 1), 'the same line breaks the same way');
  for (const text of [line, 'HELICÓPTERO! Com hélice!', 'Base, tá cortando… vocês querem um copo d’água?']) {
    const broken = garbleLine(text, 1);
    assert.notEqual(broken, text);
    const letters = [...text].filter((c) => /[A-Za-zÀ-ÿ0-9]/.test(c)).length;
    const readable = [...broken].filter((c) => /[A-Za-zÀ-ÿ0-9]/.test(c)).length;
    assert.ok(readable >= letters * 0.6, `at least 60% of the letters survive in "${text}"`);
  }
});
