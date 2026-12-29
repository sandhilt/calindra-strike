import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from '../src/constants.ts';
import {
  LIGHTNING_BLAST_UNITS, LIGHTNING_GLOW_TICKS, LIGHTNING_PLAYER_EDGE_HP, LIGHTNING_PLAYER_HP, LIGHTNING_ZOMBIE_HP,
  RESTING_LIGHTNING, stepLightning, type LightningBody, type LightningInput, type LightningState,
} from '../src/base/hazards/lightning.ts';

const ROD = { x: 2366, y: 544, z: -1828 };
const open = () => false;
const body = (x: number, z: number, over: Partial<LightningBody> = {}): LightningBody =>
  ({ x, y: 0, z, zombie: false, onFoot: true, awake: false, ...over });
const input = (over: Partial<LightningInput> = {}): LightningInput =>
  ({ storm: true, bodies: [], rods: [ROD], roofed: open, random: () => 0, ...over });

/** Runs the glow out with no storm change, returning the events and hits of the strike tick. */
function strike(state: LightningState, bodies: readonly LightningBody[], random = () => 0.5) {
  let current = state;
  for (let tick = 0; tick < LIGHTNING_GLOW_TICKS + 1; tick++) {
    const step = stepLightning(current, input({ bodies, random }));
    current = step.state;
    const struck = step.events.find((event) => event.kind === 'struck');
    if (struck) return { target: struck.target, hits: step.hits, state: current };
  }
  assert.fail('no strike');
}

test('nothing strikes outside a storm, however long it lasts', () => {
  let state: LightningState = RESTING_LIGHTNING;
  for (let tick = 0; tick < 10 * TICK_RATE * 60; tick++) state = stepLightning(state, input({ storm: false })).state;
  assert.deepEqual(state, RESTING_LIGHTNING);
});

test('in a storm a strike glows first for 0.9 s, then lands on a rod, which hurts nobody', () => {
  let state: LightningState = RESTING_LIGHTNING;
  let glow = null;
  for (let tick = 1; glow === null; tick++) {
    const step = stepLightning(state, input());
    state = step.state;
    glow = step.events.find((event) => event.kind === 'glow') ?? null;
  }
  assert.equal(glow?.target.kind, 'rod');
  const result = strike(state, [body(0, 0)]);
  assert.equal(result.target.kind, 'rod');
  assert.deepEqual(result.hits, []);
});

test('every fourth strike goes to the ground, and a ground strike hurts people and zombies in its reach', () => {
  const state: LightningState = { phase: 'quiet', next: 1, strikes: 3 };
  const result = strike(state, [body(0, 0), body(0, 0, { zombie: true, awake: true, onFoot: false })]);
  assert.equal(result.target.kind, 'ground');
  assert.deepEqual(result.hits, [
    { body: 0, hp: LIGHTNING_PLAYER_HP + LIGHTNING_PLAYER_EDGE_HP },
    { body: 1, hp: LIGHTNING_ZOMBIE_HP },
  ]);
});

test('the blast fades to the edge but keeps the flat 10 HP, and a sleeping zombie is spared', () => {
  const edge = LIGHTNING_BLAST_UNITS - 1;
  const hits = strike({ phase: 'quiet', next: 1, strikes: 3 }, [body(edge, 0), body(0, 0, { zombie: true, awake: false, onFoot: false })], () => 0.5);
  assert.equal(hits.target.kind, 'ground');
  const farPlayer = hits.hits.find((hit) => hit.body === 0);
  assert.ok(farPlayer && farPlayer.hp > LIGHTNING_PLAYER_EDGE_HP && farPlayer.hp < LIGHTNING_PLAYER_EDGE_HP + 1, `edge ${farPlayer?.hp}`);
  assert.equal(hits.hits.some((hit) => hit.body === 1), false);
});

test('a ground strike with no free spot falls back to a rod, and a roofed body is not hurt', () => {
  const everywhereRoofed = strike({ phase: 'quiet', next: 1, strikes: 3 }, [body(0, 0)], () => 0.5);
  assert.equal(everywhereRoofed.target.kind, 'ground', 'the spot at the body is open');
  const roofed = stepLightning({ phase: 'quiet', next: 1, strikes: 3 }, input({ bodies: [body(0, 0)], roofed: () => true, random: () => 0.5 }));
  assert.equal(roofed.events[0]?.kind, 'glow');
  assert.equal(roofed.events[0]?.kind === 'glow' && roofed.events[0].target.kind, 'rod', 'no roofless spot: a rod');
});
