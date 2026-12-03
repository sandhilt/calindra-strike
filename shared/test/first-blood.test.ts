import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isFirstBlood } from '../src/first-blood.ts';

describe('isFirstBlood', () => {
  it('claims the first kill of a live round between two players', () => {
    assert.equal(isFirstBlood(true, true, 1, 2, false), true);
  });

  it('is never claimed once the round has had a kill', () => {
    assert.equal(isFirstBlood(false, true, 1, 2, false), false);
  });

  it('does not count outside a live match, so warmup kills leave the round unclaimed', () => {
    assert.equal(isFirstBlood(true, false, 1, 2, false), false);
  });

  it('skips suicides, so the next real kill is the first blood', () => {
    assert.equal(isFirstBlood(true, true, 3, 3, false), false);
  });

  it('skips a teamkill, so the first enemy kill of the round is the first blood', () => {
    assert.equal(isFirstBlood(true, true, 1, 2, true), false);
  });
});
