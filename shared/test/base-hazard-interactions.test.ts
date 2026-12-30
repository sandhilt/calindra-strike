import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_HAZARDS } from '../src/maps/base/hazards.ts';
import { BREAKER_REACH_UNITS, hazardChoice, type HazardUser, type HazardWorld } from '../src/base/hazard-interactions.ts';
import { RESTING_QUAKE, type QuakeState } from '../src/base/hazards/quake.ts';
import { RESTING_SHOCK, SHOCK_END_TICKS, type ShockState } from '../src/base/hazards/shock.ts';

/** The cable spot 0 feeds breaker 0, which stands at BREAKERS[0]. */
const BREAKER = BASE_HAZARDS.breakers[BASE_HAZARDS.cables[0].breaker].at;
const VALVE = BASE_HAZARDS.valve.at;
const LOOSE: ShockState = { phase: 'loose', next: 1, spot: 0, age: 10, cut: false };
const ACTIVE: HazardWorld = { active: true, shock: RESTING_SHOCK, quake: RESTING_QUAKE };
const user = (x: number, y: number, z: number, zombie = false): HazardUser => ({ x, y, z, zombie });

test('a person at the breaker of the loose cable can cut it', () => {
  const choice = hazardChoice(BASE_HAZARDS, { active: true, shock: LOOSE, quake: RESTING_QUAKE }, user(BREAKER.x, BREAKER.y, BREAKER.z));
  assert.deepStrictEqual(choice?.answer, { kind: 'cut', breaker: BASE_HAZARDS.cables[0].breaker });
});

test('the breaker gives no answer when nothing is loose or the cable is already cut', () => {
  const at = user(BREAKER.x, BREAKER.y, BREAKER.z);
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, at), null);
  const cut = { ...LOOSE, cut: true };
  assert.equal(hazardChoice(BASE_HAZARDS, { active: true, shock: cut, quake: RESTING_QUAKE }, at), null);
  const spent = { ...LOOSE, age: SHOCK_END_TICKS };
  assert.equal(hazardChoice(BASE_HAZARDS, { active: true, shock: spent, quake: RESTING_QUAKE }, at), null);
});

test('the breaker must be the one the loose cable feeds, not any breaker', () => {
  const other = BASE_HAZARDS.breakers.findIndex((b, i) => i !== BASE_HAZARDS.cables[0].breaker
    && Math.hypot(b.at.x - BREAKER.x, b.at.z - BREAKER.z) > 2 * BREAKER_REACH_UNITS);
  const at = user(BASE_HAZARDS.breakers[other].at.x, BASE_HAZARDS.breakers[other].at.y, BASE_HAZARDS.breakers[other].at.z);
  assert.equal(hazardChoice(BASE_HAZARDS, { active: true, shock: LOOSE, quake: RESTING_QUAKE }, at), null);
});

test('the valve answers a person at the pump room, at its height only', () => {
  assert.deepStrictEqual(hazardChoice(BASE_HAZARDS, ACTIVE, user(VALVE.x, VALVE.y, VALVE.z))?.answer, { kind: 'valve' });
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, user(VALVE.x, VALVE.y + 500, VALVE.z)), null);
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, user(VALVE.x + BASE_HAZARDS.valve.reach + 10, VALVE.y, VALVE.z)), null);
});

test('zombies use no hazard place', () => {
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, user(VALVE.x, VALVE.y, VALVE.z, true)), null);
  const loose = { active: true, shock: LOOSE, quake: RESTING_QUAKE };
  assert.equal(hazardChoice(BASE_HAZARDS, loose, user(BREAKER.x, BREAKER.y, BREAKER.z, true)), null);
});

test('a person beside the rubble of a site digs it', () => {
  const site = 0;
  const box = BASE_HAZARDS.rubble[site];
  const rubble: QuakeState = { ...RESTING_QUAKE, rubble: { site, fallAge: 0, solid: true, digs: 0 } };
  const beside = user(box.maxX + 10, box.minY, (box.minZ + box.maxZ) / 2);
  assert.deepStrictEqual(hazardChoice(BASE_HAZARDS, { active: true, shock: RESTING_SHOCK, quake: rubble }, beside)?.answer, { kind: 'dig', site });
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, beside), null);
});

test('the nearest place wins when two apply', () => {
  const loose = { active: true, shock: LOOSE, quake: RESTING_QUAKE };
  const atBreaker = hazardChoice(BASE_HAZARDS, loose, user(BREAKER.x, BREAKER.y, BREAKER.z));
  assert.equal(atBreaker?.ref.kind, 'breaker');
  const atValve = hazardChoice(BASE_HAZARDS, loose, user(VALVE.x, VALVE.y, VALVE.z));
  assert.equal(atValve?.ref.kind, 'valve');
});

test('a rival USE nearer than the place wins instead', () => {
  const at = user(VALVE.x, VALVE.y, VALVE.z);
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, at, 0), null);
  assert.equal(hazardChoice(BASE_HAZARDS, ACTIVE, at, 1e9)?.ref.kind, 'valve');
});
