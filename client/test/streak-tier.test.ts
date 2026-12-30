import assert from 'node:assert/strict';
import test from 'node:test';
import { NO_SCOPE_LINE, STREAKS, killCallOf, streakCallOf } from '../src/game/streak-tier.ts';

test('a single kill has no streak title', () => {
  assert.equal(streakCallOf(0), undefined);
  assert.equal(streakCallOf(1), undefined);
});

test('every streak from the second kill on has a title, so none goes quiet between tiers', () => {
  for (let streak = 2; streak <= 40; streak++) assert.ok(streakCallOf(streak), `streak ${streak}`);
});

test('a streak plays the highest tier it has reached', () => {
  assert.equal(streakCallOf(2)?.sound, 'double');
  assert.equal(streakCallOf(5)?.sound, 'rampage');
  assert.equal(streakCallOf(6)?.sound, 'rampage');
  assert.equal(streakCallOf(7)?.sound, 'unstoppable');
  assert.equal(streakCallOf(9)?.sound, 'unstoppable');
  assert.equal(streakCallOf(10)?.sound, 'godlike');
  assert.equal(streakCallOf(11)?.sound, 'godlike');
  assert.equal(streakCallOf(12)?.sound, 'glowing');
  assert.equal(streakCallOf(14)?.sound, 'glowing');
  assert.equal(streakCallOf(15)?.sound, 'smith');
  assert.equal(streakCallOf(19)?.sound, 'smith');
  assert.equal(streakCallOf(20)?.sound, 'legend');
  assert.equal(streakCallOf(29)?.sound, 'legend');
  assert.equal(streakCallOf(30)?.sound, 'volcano');
  assert.equal(streakCallOf(99)?.sound, 'volcano');
  assert.equal(streakCallOf(5)?.text, STREAKS[5].lines[0].text);
});

test('no two kills in a row get the same call, and a tier uses every call before it repeats one', () => {
  for (let streak = 3; streak <= 80; streak++) assert.notEqual(streakCallOf(streak)?.text, streakCallOf(streak - 1)?.text, `streak ${streak}`);
  const starts = Object.keys(STREAKS).map(Number);
  for (const [i, start] of starts.entries()) {
    const end = starts[i + 1] ?? start + STREAKS[start].lines.length;
    const texts = Array.from({ length: end - start }, (_, k) => streakCallOf(start + k)?.text);
    assert.equal(new Set(texts).size, Math.min(texts.length, STREAKS[start].lines.length), `tier ${start}`);
  }
});

test('every tier has a call for each of its kills before the next tier, and the last a long pool', () => {
  const starts = Object.keys(STREAKS).map(Number);
  for (const [i, start] of starts.entries()) {
    const next = starts[i + 1];
    if (next !== undefined) assert.ok(STREAKS[start].lines.length >= next - start, `tier ${start}`);
  }
  assert.ok(STREAKS[starts.at(-1) ?? 0].lines.length >= 10);
});

test('every spoken call fits the announcer and every title is unique', () => {
  const lines = Object.values(STREAKS).flatMap((tier) => tier.lines);
  assert.ok(lines.every((l) => l.voice.length <= 24), 'voice lines are 24 characters at most');
  assert.equal(new Set(lines.map((l) => l.text)).size, lines.length);
});

test('a no-scope kill says its own line at any streak and keeps the stinger of the streak', () => {
  assert.deepEqual(killCallOf(1, true), { sound: 'kill', line: NO_SCOPE_LINE });
  assert.deepEqual(killCallOf(5, true), { sound: 'rampage', line: NO_SCOPE_LINE });
  assert.ok(NO_SCOPE_LINE.voice.length <= 24);
});

test('any other kill keeps the streak call, and a first kill has no line', () => {
  assert.deepEqual(killCallOf(1, false), { sound: 'kill', line: undefined });
  assert.equal(killCallOf(3, false).line?.text, 'triple kill');
});
