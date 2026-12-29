import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CODE_RED_ALARM_TICKS,
  CODE_RED_COOLDOWN_TICKS,
  CODE_RED_GRILLE_CLEARANCE_UNITS,
  CODE_RED_GRILLE_HEIGHT_UNITS,
  activateCodeRed,
  findCodeRedPost,
  initialCodeRedState,
  isCodeRedAlarmActive,
  stepCodeRed,
  type CodeRedActor,
  type CodeRedPostDef,
} from '../src/base/code-red.ts';

const POSTS: readonly CodeRedPostDef[] = [
  { id: 'bunker', x: -170, y: 0, z: 120 },
  { id: 'reactor', x: 1751.8, y: 0, z: 280 },
  { id: 'lab', x: -1751.8, y: 0, z: -280 },
];

const actorAt = (x: number, z: number, extra: Partial<CodeRedActor> = {}): CodeRedActor => ({
  id: 'p1', x, y: 0, z, isZombie: false, alive: true, ...extra,
});

function run(state = initialCodeRedState(), from: number, ticks: number) {
  const events = [];
  for (let tick = from; tick < from + ticks; tick++) {
    const step = stepCodeRed(state);
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

test('stays locked before the first zombie rises and rejects zombies and out-of-range players', () => {
  const state = initialCodeRedState();
  assert.equal(findCodeRedPost(POSTS, actorAt(0, 0)), null);
  assert.deepEqual(
    activateCodeRed(POSTS, state, actorAt(0, 0), { firstZombieRisen: true, helicopterGone: true, satelliteDown: false }, 1),
    { kind: 'refused', why: 'range' },
  );
  assert.deepEqual(
    activateCodeRed(POSTS, state, actorAt(-170, 120, { isZombie: true }), { firstZombieRisen: true, helicopterGone: true, satelliteDown: false }, 1),
    { kind: 'refused', why: 'zombie' },
  );
  assert.deepEqual(
    activateCodeRed(POSTS, state, actorAt(-170, 120, { alive: false }), { firstZombieRisen: true, helicopterGone: true, satelliteDown: false }, 1),
    { kind: 'refused', why: 'dead' },
  );
  assert.deepEqual(
    activateCodeRed(POSTS, state, actorAt(-170, 120), { firstZombieRisen: false, helicopterGone: true, satelliteDown: false }, 1),
    { kind: 'refused', why: 'locked' },
  );
});

test('emits shutGrilles, armTurrets and callHelicopter when helicopter is gone and satellite is up', () => {
  const result = activateCodeRed(
    POSTS,
    initialCodeRedState(),
    actorAt(1751.8, 280),
    { firstZombieRisen: true, helicopterGone: true, satelliteDown: false },
    500,
  );
  assert.equal(result.kind, 'ok');
  if (result.kind !== 'ok') return;

  assert.equal(result.state.cooldownTicks, CODE_RED_COOLDOWN_TICKS);
  assert.equal(result.state.alarmTicks, CODE_RED_ALARM_TICKS);
  assert.equal(result.state.lastPostId, 'reactor');
  assert.ok(isCodeRedAlarmActive(result.state));
  assert.deepEqual(result.events, [
    { type: 'codeRedActivated', postId: 'reactor', actorId: 'p1', helicopter: 'calling' },
    { type: 'shutGrilles', clearanceUnits: CODE_RED_GRILLE_CLEARANCE_UNITS, heightUnits: CODE_RED_GRILLE_HEIGHT_UNITS },
    { type: 'armTurrets' },
    { type: 'callHelicopter' },
  ]);
});

test('queues rescue call when satellite is down and skips calling when helicopter is already present', () => {
  const queued = activateCodeRed(
    POSTS,
    initialCodeRedState(),
    actorAt(-170, 120),
    { firstZombieRisen: true, helicopterGone: true, satelliteDown: true },
    10,
  );
  assert.equal(queued.kind, 'ok');
  if (queued.kind === 'ok') {
    assert.ok(queued.events.some((e) => e.type === 'queueHelicopterCall'));
    assert.ok(!queued.events.some((e) => e.type === 'callHelicopter'));
  }

  const present = activateCodeRed(
    POSTS,
    initialCodeRedState(),
    actorAt(-1751.8, -280),
    { firstZombieRisen: true, helicopterGone: false, satelliteDown: true },
    10,
  );
  assert.equal(present.kind, 'ok');
  if (present.kind === 'ok') {
    assert.ok(!present.events.some((e) => e.type === 'callHelicopter' || e.type === 'queueHelicopterCall'));
    assert.partialDeepStrictEqual(present.events[0], { type: 'codeRedActivated', helicopter: 'alreadyPresent' });
  }
});

test('shares 150 s cooldown across all posts and ends the alarm after 24 s', () => {
  const started = activateCodeRed(
    POSTS,
    initialCodeRedState(),
    actorAt(-170, 120),
    { firstZombieRisen: true, helicopterGone: true, satelliteDown: false },
    0,
  );
  assert.equal(started.kind, 'ok');
  if (started.kind !== 'ok') return;

  assert.deepEqual(
    activateCodeRed(POSTS, started.state, actorAt(1751.8, 280, { id: 'p2' }), { firstZombieRisen: true, helicopterGone: true, satelliteDown: false }, 1),
    { kind: 'refused', why: 'cooldown', remainingTicks: CODE_RED_COOLDOWN_TICKS },
  );

  const afterAlarm = run(started.state, 0, CODE_RED_ALARM_TICKS);
  assert.ok(!isCodeRedAlarmActive(afterAlarm.state));
  assert.deepEqual(afterAlarm.events, [{ type: 'codeRedAlarmEnded' }]);
  assert.equal(afterAlarm.state.cooldownTicks, CODE_RED_COOLDOWN_TICKS - CODE_RED_ALARM_TICKS);

  const afterCooldown = run(afterAlarm.state, CODE_RED_ALARM_TICKS, CODE_RED_COOLDOWN_TICKS - CODE_RED_ALARM_TICKS);
  assert.equal(afterCooldown.state.cooldownTicks, 0);
  const idle = stepCodeRed(afterCooldown.state);
  assert.equal(idle.state, afterCooldown.state);
  assert.deepEqual(idle.events, []);
});
