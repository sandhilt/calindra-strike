import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  REACTOR_COOL_TICKS, REACTOR_IMMUNE_TICKS, SANDBOX_AWAKE_TICKS, SANDBOX_HITS, SANDBOX_LEAVE_UNITS, SANDBOX_MISSES,
  SANDBOX_SOOTHED_TICKS, getMaps, readRewards, type RewardEvent, type Vec3,
} from '@calindra-strike/shared';
import { RewardsDirector, type RewardBody, type RewardPlayer } from '../src/rewards-director.ts';

const PLAYER = 1;
const BASE_REWARDS = getMaps().find((map) => map.id === 'base')!.rewards!;
const desk = BASE_REWARDS.sandbox.console;
const atDesk: Vec3 = { x: desk.x + 50, y: desk.y, z: desk.z };

function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

const player = (over: Partial<RewardPlayer> = {}): RewardPlayer => ({
  ...atDesk, id: PLAYER, alive: true, awake: true, zombie: false, onFoot: true, ill: false, pistolOnly: false, ...over,
});

function round() {
  const director = new RewardsDirector({ places: BASE_REWARDS });
  director.reset(seeded(4));
  const events: RewardEvent[] = [];
  const step = (bodies: readonly RewardBody[] = [player()]) =>
    events.push(...director.step({ active: true, bodies, clear: () => true }).events);
  const press = (who: RewardPlayer = player()) => events.push(...director.use(who).events);
  const view = () => readRewards(director.snapshot(), BASE_REWARDS);
  step();
  return { director, events, step, press, view };
}

type Round = ReturnType<typeof round>;

/** Steps until the lamp is on the stirring tube. */
function waitForLamp({ step, view }: Round): void {
  for (let tick = 0; tick < 2000; tick++) {
    const { sandbox } = view();
    if (sandbox.kind === 'game' && sandbox.lamp === sandbox.stirring) return;
    step();
  }
  assert.fail('the lamp never reached the stirring tube');
}

test('a press at the console starts a game, and four on the lamp win: deep sleep, immunity, ammo and a calm creature', () => {
  const run = round();
  assert.equal(run.director.interactionFor(player())?.answer.kind, 'sandbox-start');
  run.press();
  assert.equal(run.view().sandbox.kind, 'game');
  for (let hit = 0; hit < SANDBOX_HITS; hit++) {
    waitForLamp(run);
    run.press();
  }
  assert.deepEqual(run.view().sandbox, { kind: 'soothed', left: SANDBOX_SOOTHED_TICKS });
  assert.ok(run.director.immune(PLAYER));
  assert.equal(run.director.damageShare(PLAYER), 2);
  assert.equal(run.view().buffs[0]?.time.immune, REACTOR_IMMUNE_TICKS);
  const { reactor } = run.view();
  assert.deepEqual(reactor, { kind: 'calm', heat: 0, cool: REACTOR_COOL_TICKS });
  assert.ok(run.director.turretsCool());
  assert.deepEqual(run.events.flatMap((ev) => (ev.kind === 'sandbox' ? [ev.phase] : [])), ['started', 'hit', 'hit', 'hit', 'won']);
  assert.equal(run.director.interactionFor(player()), null, 'the console rests');
});

test('three wrong presses wake them all and the reactor creature, and after 45 s they sleep again', () => {
  const run = round();
  run.press();
  for (let miss = 0; miss < SANDBOX_MISSES; miss++) run.press();
  assert.deepEqual(run.view().sandbox, { kind: 'awake', left: SANDBOX_AWAKE_TICKS });
  assert.equal(run.view().reactor.kind, 'hot');
  assert.deepEqual(run.events.slice(-2), [
    { kind: 'sandbox', target: PLAYER, phase: 'lost' }, { kind: 'reactor', phase: 'hot' },
  ]);
  for (let tick = 0; tick < SANDBOX_AWAKE_TICKS; tick++) run.step();
  assert.deepEqual(run.view().sandbox, { kind: 'asleep' });
});

test('walking away, dying, falling ill or leaving ends the game with no penalty', () => {
  const away = { x: desk.x + SANDBOX_LEAVE_UNITS + 1 };
  for (const bodies of [[player(away)], [], [player({ ill: true })], [player({ zombie: true })]]) {
    const run = round();
    run.press();
    run.step(bodies);
    assert.deepEqual(run.view().sandbox, { kind: 'asleep' });
    assert.equal(run.view().reactor.kind, 'calm');
    assert.equal(run.events.filter((ev) => ev.kind === 'sandbox').length, 1);
  }
  const run = round();
  run.press();
  run.director.forget(PLAYER);
  assert.deepEqual(run.view().sandbox, { kind: 'asleep' });
});

test('death or disconnect after a miss settles the loss once; departure before a miss stays free', () => {
  const clean = round();
  clean.press();
  const noPenalty = clean.director.forget(PLAYER);
  assert.deepEqual(noPenalty.events, []);
  assert.equal(clean.view().reactor.kind, 'calm');

  const missed = round();
  missed.press();
  missed.press();
  const afterMiss = missed.view().sandbox;
  assert.equal(afterMiss.kind, 'game');
  assert.equal(afterMiss.misses, 1);
  const departure = missed.director.forget(PLAYER);
  assert.deepEqual(departure.events, [
    { kind: 'sandbox', target: PLAYER, phase: 'lost' },
    { kind: 'reactor', phase: 'hot' },
  ]);
  assert.deepEqual(missed.view().sandbox, { kind: 'awake', left: SANDBOX_AWAKE_TICKS });
  assert.equal(missed.director.forget(PLAYER).events.length, 0);
});

test('one player at a time, and neither a zombie nor somebody ill starts a game', () => {
  const run = round();
  assert.equal(run.director.interactionFor(player({ zombie: true })), null);
  assert.equal(run.director.interactionFor(player({ ill: true })), null);
  run.press();
  assert.equal(run.director.interactionFor(player({ id: 2 })), null);
  assert.equal(run.director.interactionFor(player())?.answer.kind, 'sandbox-press');
});
