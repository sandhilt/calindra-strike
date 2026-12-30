import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ZombieSnapshot } from '../../shared/src/index.ts';
import { tsunamiState } from '../mcp/view.ts';

const round: ZombieSnapshot = { phase: 'survive', until: 90_000, tsunami: { hitsAt: 8_000, until: 48_000 } };

test('an agent reads the wave on its way, then running, then nothing', () => {
  assert.deepEqual(tsunamiState(3_000, round), { state: 'warning', secondsLeft: 5 });
  assert.deepEqual(tsunamiState(16_000, round), { state: 'wave', secondsLeft: 32 });
  assert.equal(tsunamiState(48_000, round), null);
  assert.equal(tsunamiState(3_000, { phase: 'survive', until: 90_000 }), null);
});
