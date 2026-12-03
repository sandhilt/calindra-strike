import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SPEED, STANCE } from '@calindra-strike/shared';
import {
  BOT_RUN_LEAVE_SPEED,
  BOT_RUN_VISUAL_SPEED,
  visualSprint,
  type RunPoseInput,
} from '../src/game/render/run-pose.ts';

const RUNNING_BOT: RunPoseInput = {
  flagged: false,
  bot: true,
  wasRunning: false,
  onGround: true,
  speed: MAX_SPEED,
  stance: STANCE.STAND,
  firing: false,
};

const withInput = (patch: Partial<RunPoseInput>): RunPoseInput => ({ ...RUNNING_BOT, ...patch });

test('a player follows the snapshot sprint flag whatever the speed', () => {
  for (const speed of [0, 60, MAX_SPEED, 400]) {
    assert.equal(visualSprint(withInput({ bot: false, flagged: true, speed, onGround: false, stance: STANCE.PRONE })), true);
    assert.equal(visualSprint(withInput({ bot: false, flagged: false, speed })), false);
  }
});

test('a bot at full speed, on the ground and standing, runs', () => {
  assert.equal(visualSprint(RUNNING_BOT), true);
});

test('a bot slowed, stopped or turning at low speed walks', () => {
  assert.equal(visualSprint(withInput({ speed: 0 })), false);
  assert.equal(visualSprint(withInput({ speed: 60 })), false);
  assert.equal(visualSprint(withInput({ speed: BOT_RUN_VISUAL_SPEED - 0.01 })), false);
});

test('the start threshold is 80% of the bot walk speed, inclusive', () => {
  assert.equal(BOT_RUN_VISUAL_SPEED, MAX_SPEED * 0.8);
  assert.equal(visualSprint(withInput({ speed: BOT_RUN_VISUAL_SPEED })), true);
  assert.equal(visualSprint(withInput({ speed: BOT_RUN_VISUAL_SPEED - 1 })), false);
});

test('a running bot keeps the run pose down to 70% of the walk speed', () => {
  assert.equal(BOT_RUN_LEAVE_SPEED, MAX_SPEED * 0.7);
  const speed = (BOT_RUN_VISUAL_SPEED + BOT_RUN_LEAVE_SPEED) / 2; // inside the hysteresis band
  assert.equal(visualSprint(withInput({ speed, wasRunning: false })), false, 'does not start inside the band');
  assert.equal(visualSprint(withInput({ speed, wasRunning: true })), true, 'keeps running inside the band');
  assert.equal(visualSprint(withInput({ speed: BOT_RUN_LEAVE_SPEED - 1, wasRunning: true })), false);
});

test('a bot in the air does not run', () => {
  assert.equal(visualSprint(withInput({ onGround: false })), false);
  assert.equal(visualSprint(withInput({ onGround: false, wasRunning: true })), false);
});

test('a crouched or prone bot does not run', () => {
  assert.equal(visualSprint(withInput({ stance: STANCE.CROUCH })), false);
  assert.equal(visualSprint(withInput({ stance: STANCE.PRONE })), false);
});

test('a bot that is firing keeps the walk pose, even at full speed', () => {
  assert.equal(visualSprint(withInput({ firing: true })), false);
  assert.equal(visualSprint(withInput({ firing: true, wasRunning: true })), false);
});

test('a firing bot runs again once it stops shooting at running speed', () => {
  assert.equal(visualSprint(withInput({ firing: false })), true);
});
