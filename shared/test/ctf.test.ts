import { it } from 'node:test';
import assert from 'node:assert/strict';
import { stepFlags, dropCarried, pickDelivery, ctfBases, type FlagActor, type FlagState } from '../src/ctf.ts';
import { CTF_RETURN_TICKS } from '../src/constants.ts';

const bases = [{ x: 0, y: 0, z: -1000 }, { x: 0, y: 0, z: 1000 }];
const delivery = { x: 0, y: 0, z: 0 };
const home: FlagState[] = [{ kind: 'home' }, { kind: 'home' }];
const actor = (team: number, base: number): FlagActor => ({ id: 7, team, ...bases[base], alive: true, dropping: false });

it('takes enemy home flags without mutating inputs; own home stays home', () => {
  const result = stepFlags(home, bases, delivery, [actor(0, 1)], 1);
  assert.deepEqual(result.flags[1], { kind: 'carried', carrier: 7 });
  assert.deepEqual(result.events, [{ k: 'flag', what: 'take', team: 1, by: 7 }]);
  assert.equal(home[1].kind, 'home');
  assert.deepEqual(stepFlags(home, bases, delivery, [actor(0, 0)], 1).flags, home);
});
it('returns friendly dropped flags and takes enemy dropped flags', () => {
  const flags: FlagState[] = [{ kind: 'dropped', ...bases[0], returnAtTick: 50 }, home[1]];
  assert.equal(stepFlags(flags, bases, delivery, [actor(0, 0)], 1).events[0].what, 'return');
  assert.equal(stepFlags(flags, bases, delivery, [actor(1, 0)], 1).events[0].what, 'take');
});
it('captures only at the delivery spot with own flag home', () => {
  const flags: FlagState[] = [home[0], { kind: 'carried', carrier: 7 }];
  assert.deepEqual(stepFlags(flags, bases, delivery, [actor(0, 0)], 1).captured, []);
  const result = stepFlags(flags, bases, delivery, [{ ...actor(0, 0), ...delivery }], 1);
  assert.deepEqual(result.flags, home);
  assert.deepEqual(result.captured, [0]);
  assert.deepEqual(result.events, [{ k: 'flag', what: 'capture', team: 1, by: 7 }]);
  flags[0] = { kind: 'carried', carrier: 8 };
  assert.deepEqual(stepFlags(flags, bases, delivery, [{ ...actor(0, 0), ...delivery }], 1).captured, []);
});
it('dead and skydiving actors cannot touch flags or capture', () => {
  for (const state of [{ alive: false }, { dropping: true }]) {
    assert.deepEqual(stepFlags(home, bases, delivery, [{ ...actor(0, 1), ...state }], 1).flags, home);
    assert.deepEqual(stepFlags([home[0], { kind: 'carried', carrier: 7 }], bases, delivery, [{ ...actor(0, 0), ...delivery, ...state }], 1).captured, []);
  }
});
it('drops carried flags and returns them exactly at the timeout', () => {
  const flags: FlagState[] = [home[0], { kind: 'carried', carrier: 7 }];
  const result = dropCarried(flags, 7, bases[0], 10);
  assert.deepEqual(result.flags[1], { kind: 'dropped', ...bases[0], returnAtTick: 10 + CTF_RETURN_TICKS });
  assert.equal(flags[1].kind, 'carried');
  assert.equal(stepFlags(result.flags, bases, delivery, [], 9 + CTF_RETURN_TICKS).flags[1].kind, 'dropped');
  assert.deepEqual(stepFlags(result.flags, bases, delivery, [], 10 + CTF_RETURN_TICKS).events, [{ k: 'flag', what: 'return', team: 1, by: -1 }]);
});

it('ctfBases returns the explicit walking heights without a ground lookup', () => {
  const explicit = [{ x: -5, y: 384, z: 6 }, { x: 5, y: 384, z: -6 }] as const;
  const resolved = ctfBases({ flagBases: [{ x: -5, z: 6 }, { x: 5, z: -6 }], ctfBases: explicit }, () => assert.fail('unexpected ground lookup'));
  assert.equal(resolved, explicit);
});
it('ctfBases falls back to flagBases at the ground height under each spot', () => {
  const groundY = (x: number, z: number) => x + z + 30;
  assert.deepEqual(ctfBases({ flagBases: [{ x: -10, z: -20 }, { x: 10, z: 20 }] }, groundY), [{ x: -10, y: 0, z: -20 }, { x: 10, y: 60, z: 20 }]);
});
it('a base at Mirante height reaches only actors on its floor, not the deck 192 units below', () => {
  const mirante = [{ x: 0, y: 384, z: -1000 }, { x: 0, y: 384, z: 1000 }];
  const upperDelivery = { ...delivery, y: 384 };
  const actorAt = (team: number, base: number, y: number): FlagActor => ({ id: 7, team, ...mirante[base], y, alive: true, dropping: false });
  const carried: FlagState[] = [home[0], { kind: 'carried', carrier: 7 }];
  const dropped: FlagState[] = [home[0], { kind: 'dropped', ...mirante[1], returnAtTick: 100 }];

  assert.deepEqual(stepFlags(home, mirante, upperDelivery, [actorAt(0, 1, 192)], 1).flags, home);
  assert.deepEqual(stepFlags(carried, mirante, upperDelivery, [{ ...actorAt(0, 0, 192), ...delivery, y: 192 }], 1).captured, []);
  assert.equal(stepFlags(dropped, mirante, upperDelivery, [actorAt(1, 1, 192)], 1).flags[1].kind, 'dropped');

  assert.equal(stepFlags(home, mirante, upperDelivery, [actorAt(0, 1, 384)], 1).flags[1].kind, 'carried');
  assert.deepEqual(stepFlags(carried, mirante, upperDelivery, [{ ...actorAt(0, 0, 384), ...upperDelivery }], 1).captured, [0]);
  assert.equal(stepFlags(dropped, mirante, upperDelivery, [actorAt(1, 1, 384)], 1).flags[1].kind, 'home');
});

it('draws every other spot with equal probability and skips the previous index', () => {
  assert.equal(pickDelivery(4, undefined, 0.99), 3);
  for (let previous = 0; previous < 4; previous++) {
    const choices = [0, 1 / 3, 2 / 3].map(roll => pickDelivery(4, previous, roll));
    assert.deepEqual(choices, [0, 1, 2, 3].filter(index => index !== previous));
  }
  assert.equal(pickDelivery(1, 0, 0.5), 0);
});
