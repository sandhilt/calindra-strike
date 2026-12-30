import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { BTN, JAM_CHANCE_PER_SHOT, JAM_RAPS_TO_CLEAR, jamRoll, CollisionWorld, MapBuilder, NO_JAMS, WEAPON, WEAPONS, applyCmd, createPlayerState, getMaps, spawnState, weaponDef, type WeaponId, type SimRules } from '../src/index.ts';

const floor = new MapBuilder();
floor.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
const world = new CollisionWorld({ ...getMaps()[0], boxes: floor.boxes });

function armed(weapon: WeaponId) {
  const state = createPlayerState();
  spawnState(state, 0, 0, 0, 0, WEAPON.RIFLE);
  Object.assign(state, { weapon, dropping: false, onGround: true, deploy: 0 });
  state.mag[weapon] = weaponDef(weapon).mag;
  return state;
}

function pull(state: ReturnType<typeof armed>, seed = 7, buttons: number = BTN.ATTACK, rules: SimRules = NO_JAMS, pitch = 0) {
  return applyCmd(world, state, { seq: state.tick + 1, buttons, yaw: 0, pitch, weapon: 0, interp: 0 }, seed, rules);
}

test('legacy trigger pulls preserve their exact shot output', () => {
  const legacy = Object.values(WEAPONS).filter(({ id }) => id !== WEAPON.SKULD && id !== WEAPON.FREYR && id !== WEAPON.SHIELD && id < WEAPON.DRAUPNIR);
  assert.equal(legacy.length, 25);
  const shots = legacy.map(({ id }) => {
    const state = armed(id);
    return [pull(state), pull(armed(id), 42, BTN.ATTACK | BTN.ATTACK2, NO_JAMS, 0.2)];
  });
  assert.ok(shots.every((pair) => pair.every(Boolean)));
  // The no-scope mark is newer than the hash, which pins where the rounds go.
  const flight = JSON.stringify(shots, (key, value) => (key === 'noScope' ? undefined : value));
  const hash = createHash('sha256').update(flight).digest('hex');
  assert.equal(hash, '0703149e5e7b56c40f889850bac37e54175036fc677f7406be2d230e3eb9eec3');
});

for (const weapon of [WEAPON.SKULD, WEAPON.FREYR]) {
  test(`${weaponDef(weapon).name} resolves a climbing burst deterministically and spends one round per ray`, () => {
    const state = armed(weapon);
    const shot = pull(state);
    assert.ok(shot);
    assert.deepEqual(shot, pull(armed(weapon)));
    assert.equal(shot.dirs.length, 9);
    assert.ok(shot.dirs[1] < shot.dirs[4] && shot.dirs[4] < shot.dirs[7]);
    assert.equal(state.recoil, 3);
    assert.equal(state.mag[weapon], weaponDef(weapon).mag - 3);
    assert.equal(state.nextFire - state.tick, weaponDef(weapon).fireTicks);
    for (let i = 0; i < weaponDef(weapon).fireTicks; i++) assert.equal(pull(state), null);
    pull(state, 7, 0);
    assert.ok(pull(state));

    for (const left of [1, 2]) {
      const partial = armed(weapon);
      partial.mag[weapon] = left;
      assert.deepEqual(pull(partial)?.dirs, shot.dirs.slice(0, left * 3));
      assert.equal(partial.mag[weapon], 0);
      assert.equal(partial.recoil, left);
    }
  });

  test(`${weaponDef(weapon).name} makes one jam decision for the whole pull`, () => {
    const jamRules = { weaponJam: true };
    let seed = 1;
    while (jamRoll(seed, 1) >= JAM_CHANCE_PER_SHOT) seed++;
    const jammed = armed(weapon);
    assert.equal(pull(jammed, seed, BTN.ATTACK, jamRules), null);
    assert.equal(jammed.mag[weapon], weaponDef(weapon).mag);
    assert.equal(jammed.jam[weapon], JAM_RAPS_TO_CLEAR);
    assert.equal(jammed.recoil, 0);

    // A jam roll on a subsequent tick cannot interrupt a burst already resolved.
    seed = 1;
    while (jamRoll(seed, 1) < JAM_CHANCE_PER_SHOT
      || jamRoll(seed, 2) >= JAM_CHANCE_PER_SHOT && jamRoll(seed, 3) >= JAM_CHANCE_PER_SHOT) seed++;
    const clear = armed(weapon);
    assert.equal(pull(clear, seed, BTN.ATTACK, jamRules)?.dirs.length, 9);
    assert.equal(clear.jam[weapon], 0);
  });
}
