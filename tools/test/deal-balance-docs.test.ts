import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const docs = readFileSync(new URL('../../docs/game-modes.md', import.meta.url), 'utf8');

test('Fecha Negócio docs keep the matched-seed balance table and its uncertainty', () => {
  assert.match(docs, /same seeds 101–105 for every value/);
  assert.match(docs, /binomial standard error sqrt\(p\(1-p\)\/n\)/);
  assert.match(docs, /Forja \| 33\.4% \(113\/338 ±2\.6 pp\)/);
  assert.match(docs, /Shopping \| 71\.1% \(128\/180 ±3\.4 pp\)/);
  assert.match(docs, /new seeds 201–205 against the original vest on those same seeds/);
  assert.match(docs, /Twenty-one repeated R7 body hits deplete all 200 armour/);
  assert.doesNotMatch(docs, /VIP starts with 400 armour|tested value is 400/);
});
