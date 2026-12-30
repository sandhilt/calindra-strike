import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOG_HUNT_UNITS } from '@calindra-strike/shared';
import { DOG_BARK_MIN_SECONDS, DOG_BARK_SPREAD_SECONDS, DogBarks, dogHunts } from '../src/game/dog-barks.ts';

const owner = { x: 0, y: 0, z: 0 };

test('the dog hunts a zombie in its reach of the owner, on the owner\'s floor only', () => {
  assert.equal(dogHunts(owner, [{ x: DOG_HUNT_UNITS - 1, y: 0, z: 0 }]), true);
  assert.equal(dogHunts(owner, [{ x: DOG_HUNT_UNITS + 1, y: 0, z: 0 }]), false);
  assert.equal(dogHunts(owner, [{ x: 10, y: 200, z: 0 }]), false, 'a zombie on another floor is not a target');
  assert.equal(dogHunts(owner, []), false);
});

test('the dog barks as a hunt starts, then about once a second, and again at once after a lull', () => {
  const barks = new DogBarks(() => 0);
  assert.equal(barks.update(0.1, true), true, 'the first bark comes as the hunt starts');
  assert.equal(barks.update(DOG_BARK_MIN_SECONDS - 0.2, true), false);
  assert.equal(barks.update(0.3, true), true);
  assert.equal(barks.update(0.1, false), false);
  assert.equal(barks.update(0.1, true), true, 'a new hunt after a lull barks at once');
});

test('the gap between barks stays within its span', () => {
  const longest = new DogBarks(() => 1);
  longest.update(0, true);
  assert.equal(longest.update(DOG_BARK_MIN_SECONDS + DOG_BARK_SPREAD_SECONDS - 0.05, true), false);
  assert.equal(longest.update(0.1, true), true);
});
