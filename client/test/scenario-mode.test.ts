import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFUSE_MS, GAME_MODES, LUNCH_COLLEAGUES, PLANT_MS, fuseMs } from '@calindra-strike/shared';
import { defuseProgress, plantProgress, secondsLeft } from '../src/game/bomb.ts';
import { lookDirection } from '../src/debug/scenario-walk.ts';
import {
  LAPTOP_STAGE_CHOICES, MODE_PREVIEW_CHOICES, MODE_SCENE_HINT, STAGE_LOOP_MS, bombViewFor, colleaguesAround, homeFlags, overlayFor, stageFraction, viewFacing,
  type LaptopStage,
} from '../src/debug/scenario-mode.ts';

const SPOT = { x: 100, y: 28, z: -40 };
const STORY = 3;

test('the mode row lists none and every game mode once, each with a hint', () => {
  assert.deepEqual(MODE_PREVIEW_CHOICES.map((c) => c.v), ['none', ...GAME_MODES]);
  for (const mode of GAME_MODES) assert.ok(MODE_SCENE_HINT[mode].length > 0, mode);
  assert.equal(new Set(MODE_PREVIEW_CHOICES.map((c) => c.label)).size, MODE_PREVIEW_CHOICES.length);
});

test('a stage loops: its fraction stays in 0..1 and restarts every loop', () => {
  assert.equal(stageFraction(0), 0);
  assert.equal(stageFraction(STAGE_LOOP_MS / 2), 0.5);
  assert.equal(stageFraction(STAGE_LOOP_MS), 0);
  assert.ok(stageFraction(-1) >= 0 && stageFraction(-1) < 1, 'a clock before zero still lands in the loop');
});

test('each laptop stage is the bomb the match would send, read back by the match\'s own helpers', () => {
  const now = STAGE_LOOP_MS / 4;
  const left = 1 - stageFraction(now);
  const home = bombViewFor('home', SPOT, STORY, now);
  assert.equal(home.state, 'home');
  assert.deepEqual([home.x, home.y, home.z, home.variant], [SPOT.x, SPOT.y, SPOT.z, STORY]);

  const planting = bombViewFor('planting', SPOT, STORY, now);
  assert.equal(planting.state, 'planting');
  assert.ok(Math.abs(plantProgress(planting, now) - stageFraction(now)) < 1e-9);
  assert.ok(left * PLANT_MS > 0);

  const planted = bombViewFor('planted', SPOT, STORY, now);
  assert.equal(planted.state, 'planted');
  assert.equal(defuseProgress(planted, now), 0, 'nobody is defusing yet');
  assert.equal(secondsLeft(planted, now), Math.ceil(left * fuseMs(false) / 1000));

  const defusing = bombViewFor('defusing', SPOT, STORY, now);
  assert.ok(Math.abs(defuseProgress(defusing, now) - stageFraction(now)) < 1e-9);
  assert.ok(left * DEFUSE_MS > 0);

  assert.equal(defuseProgress(bombViewFor('fixed', SPOT, STORY, now), now), 1);
});

test('only desarmando and bug corrigido put the laptop over the view, as in the match', () => {
  const now = 1234;
  const shown = LAPTOP_STAGE_CHOICES.map((c) => c.v).filter((stage: LaptopStage) => overlayFor(stage, STORY, now) !== null);
  assert.deepEqual(shown, ['defusing', 'fixed']);
  assert.equal(overlayFor('fixed', STORY, now)?.progress, 1);
  assert.equal(overlayFor('defusing', STORY, now)?.progress, stageFraction(now));
  assert.equal(overlayFor('defusing', STORY, now)?.variant, STORY);
});

test('the camera stands in front of the objective and looks straight at it', () => {
  const view = viewFacing(SPOT, 90, 64);
  assert.deepEqual([view.x, view.y, view.z], [SPOT.x, SPOT.y + 64, SPOT.z + 90]);
  const ahead = lookDirection(view.yaw, view.pitch);
  assert.ok(ahead.z < -0.99 && Math.abs(ahead.x) < 1e-9, 'looking down -z, at the objective');
});

test('the backpacks start at home on their bases, one per team', () => {
  const flags = homeFlags([SPOT, { x: -100, y: 0, z: 40 }]);
  assert.deepEqual(flags.map((f) => [f.team, f.state]), [[0, 'home'], [1, 'home']]);
  assert.deepEqual([flags[1].x, flags[1].z], [-100, 40]);
});

test('the lunch colleagues ring the restaurant facing it, the first one seated', () => {
  const place = { x: 10, y: 192, z: 20 };
  const colleagues = colleaguesAround(place);
  assert.deepEqual(colleagues.map((c) => c.name), [...LUNCH_COLLEAGUES]);
  assert.equal(colleagues[0].kind, 'seated');
  for (const c of colleagues) {
    assert.equal(c.y, place.y);
    const toPlace = { x: place.x - c.x, z: place.z - c.z };
    const length = Math.hypot(toPlace.x, toPlace.z);
    const facing = lookDirection(c.yaw, 0);
    assert.ok((facing.x * toPlace.x + facing.z * toPlace.z) / length > 0.99, `${c.name} faces the restaurant`);
  }
});
