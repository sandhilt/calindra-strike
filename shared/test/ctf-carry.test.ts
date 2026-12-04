import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CTF_CARRY_SPEED_MULT, carriesBackpack, createPlayerState, maxSpeedFor, spawnState, WEAPON } from '../src/index.ts';

test('a backpack carrier moves slightly slower than the same player without it', () => {
  const s = createPlayerState();
  const free = maxSpeedFor(s);
  s.carrying = true;
  assert.ok(Math.abs(maxSpeedFor(s) - free * CTF_CARRY_SPEED_MULT) < 1e-9);
  assert.ok(CTF_CARRY_SPEED_MULT < 1 && CTF_CARRY_SPEED_MULT > 0.85, 'only slightly heavier');
});

test('a respawn takes the weight off', () => {
  const s = createPlayerState();
  s.carrying = true;
  spawnState(s, 0, 0, 0, 0, WEAPON.RIFLE);
  assert.equal(s.carrying, false);
});

test('only the carrier of a backpack carries one', () => {
  const flags = [{ kind: 'carried', carrier: 4 }, { kind: 'home' }] as const;
  assert.equal(carriesBackpack(flags, 4), true);
  assert.equal(carriesBackpack(flags, 5), false);
});
