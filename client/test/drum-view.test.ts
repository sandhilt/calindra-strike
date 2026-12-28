import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON } from '@calindra-strike/shared';
import { DrumView } from '../src/game/render/drum-view.ts';
import { RESTING_RELOAD_POSE } from '../src/game/render/reload-anim.ts';
import { buildWeapon } from '../src/game/render/weapons3d.ts';

function launcher() {
  const drum = buildWeapon(WEAPON.MGL).rig.drum;
  assert.ok(drum, 'the Azeitadora has a drum');
  const view = new DrumView();
  const run = (mag: number, frames: number, pose = RESTING_RELOAD_POSE, capacity = 6) => {
    for (let i = 0; i < frames; i++) view.update(drum, pose, { mag, capacity }, 1 / 60);
  };
  const lit = () => drum.pips.meshes.filter((pip) => pip.visible && pip.material === drum.pips.on).length;
  const rounds = () => drum.rounds.filter((round) => round.visible).length;
  return { drum, view, run, lit, rounds };
}

test('a full drum shows six rounds and six lit pips, and has not turned', () => {
  const { drum, run, lit, rounds } = launcher();
  run(6, 5);
  assert.equal(Math.abs(drum.group.rotation.z), 0);
  assert.equal(rounds(), 6);
  assert.equal(lit(), 6);
});

test('every shot turns the drum a chamber, throws the round out and dims a pip, until none is left', () => {
  const { drum, view, run, lit, rounds } = launcher();
  run(6, 5);
  let turned = 0;
  for (let mag = 5; mag >= 0; mag--) {
    view.eject();
    run(mag, 4);
    assert.ok(drum.loose.some((shell) => shell.visible), 'the fired round is in the air');
    run(mag, 60);
    assert.ok(drum.loose.every((shell) => !shell.visible), 'and falls out of view');
    assert.ok(Math.abs(drum.group.rotation.z) > turned, 'the drum has turned on');
    turned = Math.abs(drum.group.rotation.z);
    assert.equal(rounds(), mag);
    assert.equal(lit(), mag);
  }
  assert.equal(rounds(), 0);
});

test('a reload fills the drum round by round while it spins, and a halved drum lights three pips', () => {
  const { drum, run, lit, rounds } = launcher();
  run(0, 5);
  run(0, 1, { ...RESTING_RELOAD_POSE, drumFill: 0.5, drumTurn: 0.5 });
  assert.equal(rounds(), 3);
  assert.ok(Math.abs(Math.abs(drum.group.rotation.z) - Math.PI) < 1e-9, 'half a turn');
  run(6, 1, { ...RESTING_RELOAD_POSE, drumFill: 1, drumTurn: 1 });
  assert.equal(rounds(), 6);
  const halved = launcher();
  halved.run(3, 5, RESTING_RELOAD_POSE, 3);
  assert.equal(halved.lit(), 3);
  assert.equal(halved.drum.pips.meshes.filter((pip) => pip.visible).length, 3);
  assert.equal(lit(), 6);
});

test('the Draupnir turns and retains spent cases until the cylinder dumps them', () => {
  const drum = buildWeapon(WEAPON.DRAUPNIR).rig.drum;
  assert.ok(drum);
  const view = new DrumView();
  const step = (mag: number, pose = RESTING_RELOAD_POSE, reserve = 36) =>
    view.update(drum, pose, { mag, capacity: 6, reserve }, 1 / 30);
  const visible = () => drum.rounds.filter((round) => round.visible).length;

  step(6);
  view.eject();
  step(5);
  assert.ok(drum.group.rotation.z < 0);
  assert.equal(visible(), 6);
  assert.equal(drum.tips[0]?.visible, false);
  assert.ok(drum.loose.every((shell) => !shell.visible));

  step(5, { ...RESTING_RELOAD_POSE, drumDump: 1 });
  assert.equal(drum.loose.filter((shell) => shell.visible).length, 6);
  assert.equal(drum.looseTips.filter((tip) => tip?.visible).length, 5);
  step(5, { ...RESTING_RELOAD_POSE, drumFill: 0.5, drumTurn: 0.5 });
  assert.equal(visible(), 3);
  step(6);
  assert.equal(visible(), 6);
  assert.ok(drum.tips.every((tip) => tip?.visible));

  // A reload with just one spare cannot fill a half-empty cylinder.
  step(3, { ...RESTING_RELOAD_POSE, drumDump: 1 }, 1);
  step(3, { ...RESTING_RELOAD_POSE, drumFill: 1, drumTurn: 1 }, 1);
  assert.equal(visible(), 4);
  step(4);
  step(3);
  assert.equal(visible(), 4);
  assert.equal(drum.rounds.filter((round, index) => round.visible && drum.tips[index]?.visible).length, 3);
});

test('the speedloader carries only the rounds the reload loads', () => {
  const drum = buildWeapon(WEAPON.DRAUPNIR).rig.drum;
  assert.ok(drum?.loader);
  const { loader } = drum;
  const carried = (mag: number, capacity: number, reserve: number) => {
    new DrumView().update(drum, { ...RESTING_RELOAD_POSE, spareVisible: true, drumFill: 0 }, { mag, capacity, reserve }, 1 / 60);
    return loader.rounds.filter((round) => round.visible).length;
  };
  assert.equal(carried(0, 6, 36), 6);
  assert.equal(carried(1, 6, 1), 2);
  assert.equal(carried(0, 3, 36), 3);
});
