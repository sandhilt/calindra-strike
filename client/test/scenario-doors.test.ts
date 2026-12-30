import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barrierOpening, getMaps, TICK_RATE } from '@calindra-strike/shared';
import { explorerDoors, parseDoors } from '../src/debug/scenario-doors.ts';

const defs = getMaps().find((map) => map.id === 'base')?.barriers ?? [];

test('the portas row opens and shuts every barrier of the base, each at its own speed', () => {
  assert.ok(defs.length > 0);
  const shut = explorerDoors(defs, 'shut', 100);
  const opening = explorerDoors(defs, 'open', 100, shut);
  const later = 100 + 3 * TICK_RATE;
  defs.forEach((def, i) => {
    assert.equal(barrierOpening(def, shut[i], 100), 0);
    assert.equal(barrierOpening(def, opening[i], 100), 0);
    assert.equal(barrierOpening(def, opening[i], later), 1);
  });
});

test('only the listed door choices are read from the URL', () => {
  assert.equal(parseDoors('open'), 'open');
  assert.equal(parseDoors('ajar'), null);
  assert.equal(parseDoors(null), null);
});
