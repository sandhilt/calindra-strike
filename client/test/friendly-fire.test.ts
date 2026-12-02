import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { friendlyFireMarker } from '../src/game/friendly-fire.ts';

describe('friendlyFireMarker', () => {
  it('shows for players in live matches and warmup when enabled', () => {
    assert.equal(friendlyFireMarker({ phase: 'live', friendlyFire: true }, false), true);
    assert.equal(friendlyFireMarker({ phase: 'warmup', friendlyFire: true }, false), true);
  });

  it('stays hidden when disabled or omitted by an older server', () => {
    assert.equal(friendlyFireMarker({ phase: 'live', friendlyFire: false }, false), false);
    assert.equal(friendlyFireMarker({ phase: 'live' }, false), false);
  });

  it('stays hidden for spectators and on the podium', () => {
    assert.equal(friendlyFireMarker({ phase: 'live', friendlyFire: true }, true), false);
    assert.equal(friendlyFireMarker({ phase: 'podium', friendlyFire: true }, false), false);
  });
});
