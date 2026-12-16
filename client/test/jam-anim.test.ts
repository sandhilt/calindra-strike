import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JAM_RAP_MIN_TICKS, TICK_MS } from '@calindra-strike/shared';
import {
  JAM_CATCH_SECONDS,
  JAM_DROOP_UNITS,
  JAM_INSPECT_BACK_UNITS,
  JAM_INSPECT_SIDE_UNITS,
  JAM_TILT_ROLL_RAD,
  JAM_RAP_SECONDS,
  JAM_RECOVER_SECONDS,
  JAM_SETTLE_SECONDS,
  jamCatchBack,
  jamCatchLift,
  jamCatchShake,
  jamRack,
  jamRapPose,
  jamRecover,
  jamSettle,
  jamWobbleLift,
  jamWobbleSide,
  sinceRap,
  stepRap,
} from '../src/game/render/jam-anim.ts';

/** Evenly spaced samples of `f` from `from` to `to`, both included. */
function samples(from: number, to: number, count: number, f: (t: number) => number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => f(from + ((to - from) * i) / count));
}

test('a rap lasts the server gap between two raps', () => {
  assert.equal(JAM_RAP_SECONDS, (JAM_RAP_MIN_TICKS * TICK_MS) / 1000);
});

test('the rap pose is at rest before, after and when no rap happened', () => {
  for (const elapsed of [-1, -0.5, JAM_RAP_SECONDS, JAM_RAP_SECONDS + 1]) {
    assert.deepEqual(jamRapPose(elapsed), { side: 0, lift: 0, yaw: 0, roll: 0, pitch: 0 }, String(elapsed));
  }
});

test('the rap is a blow that lands fast, kicks the muzzle up, comes back and starts from rest', () => {
  const curve = samples(0, JAM_RAP_SECONDS, 200, (t) => jamRapPose(t).side);
  assert.ok(curve.indexOf(Math.max(...curve)) <= 200 * 0.2, 'the blow lands in the first fifth of the rap');
  assert.ok(jamRapPose(JAM_RAP_SECONDS * 0.18).pitch > 0, 'the muzzle kicks up');
  const start = jamRapPose(0);
  const mid = jamRapPose(JAM_RAP_SECONDS / 2);
  const late = jamRapPose(JAM_RAP_SECONDS * 0.9);
  assert.equal(start.side, 0);
  assert.ok(mid.side > 0, 'the gun is shoved sideways');
  assert.ok(mid.side > late.side, 'it comes back as the window ends');
  assert.ok(mid.yaw > 0 && mid.roll > 0, 'the muzzle swings and the receiver rocks with the slap');
  assert.ok(!('forward' in mid), 'no forward punch');
});

test('the rap rebounds a little past rest after the slap, and the rebound stays small', () => {
  const stroke = samples(0, JAM_RAP_SECONDS, 200, (t) => jamRapPose(t).side);
  const peak = Math.max(...stroke);
  const low = Math.min(...stroke);
  assert.ok(low < 0, 'the gun swings back past rest after the hit');
  assert.ok(low > -0.3 * peak, `the rebound is a fraction of the slap (${low} against ${peak})`);
  assert.equal(jamRapPose(JAM_RAP_SECONDS * 0.95).side, 0, 'the rebound is over before the window ends');
});

test('sinceRap counts seconds from the rap tick, and a clock behind the rap is negative', () => {
  assert.equal(sinceRap(100 + JAM_RAP_MIN_TICKS, 100), JAM_RAP_SECONDS);
  assert.ok(sinceRap(99, 100) < 0);
});

test('a viewer rap steps through its window and then stops by itself', () => {
  let elapsed = 0;
  elapsed = stepRap(elapsed, JAM_RAP_SECONDS / 2);
  assert.ok(Math.abs(elapsed - JAM_RAP_SECONDS / 2) < 1e-9);
  elapsed = stepRap(elapsed, JAM_RAP_SECONDS);
  assert.equal(elapsed, -1, 'it stops once the punch has run');
  assert.equal(stepRap(-1, 1), -1, 'no rap, nothing to step');
});

test('the catch is a jerk back and up that starts and ends at rest', () => {
  for (const f of [jamCatchBack, jamCatchLift, jamCatchShake]) {
    assert.equal(f(-0.1), 0, 'before the jam');
    assert.equal(f(0), 0, 'at the jam');
    assert.equal(f(JAM_CATCH_SECONDS), 0, 'when the catch is over');
    assert.equal(f(JAM_CATCH_SECONDS + 1), 0, 'long after');
  }
});

test('the catch jerk is sharp: it rises to its peak early, then falls away', () => {
  const rise = jamCatchBack(0.01);
  const peak = jamCatchBack(0.04);
  const fall = jamCatchBack(0.12);
  assert.ok(rise > 0 && rise < peak, 'it climbs to the peak');
  assert.ok(peak > fall && fall > jamCatchBack(0.2), 'then it dies away');
  assert.ok(peak > 0.5 && peak <= 1, `the jerk is a visible push back (${peak})`);
  assert.ok(jamCatchLift(0.04) > 0, 'the jerk lifts the gun a little');
  assert.ok(jamCatchLift(0.04) < jamCatchBack(0.04), 'lifts less than it pushes back');
});

test('the shudder is bounded and dies out well before the catch ends', () => {
  const shake = samples(0, JAM_CATCH_SECONDS, 300, jamCatchShake);
  assert.ok(Math.max(...shake.map(Math.abs)) <= 0.25, 'within its amplitude');
  assert.ok(Math.max(...shake.map(Math.abs)) > 0.1, 'it is a real shudder');
  assert.ok(Math.max(...samples(0.25, JAM_CATCH_SECONDS, 20, (t) => Math.abs(jamCatchShake(t)))) < 0.02, 'nearly still by 0.25 s');
});

test('the settle waits out the catch, then eases into the hang and stays there', () => {
  assert.equal(jamSettle(-1), 0, 'not jammed');
  assert.equal(jamSettle(JAM_CATCH_SECONDS / 2), 0, 'still in the catch');
  assert.equal(jamSettle(JAM_CATCH_SECONDS + JAM_SETTLE_SECONDS), 1, 'settled');
  assert.equal(jamSettle(JAM_CATCH_SECONDS + 10), 1, 'and it stays settled');
  const eased = samples(0, 1, 100, jamSettle);
  for (let i = 1; i < eased.length; i++) assert.ok(eased[i] >= eased[i - 1], 'it never goes back');
  assert.ok(eased.every((v) => v >= 0 && v <= 1), 'it stays within 0..1');
  const halfway = jamSettle(JAM_CATCH_SECONDS + JAM_SETTLE_SECONDS / 2);
  assert.ok(halfway > 0.5, `ease-out, not linear: ${halfway} halfway`);
});

test('the hand wobble is faint, bounded and keeps moving', () => {
  const side = samples(0, 4, 400, jamWobbleSide);
  const lift = samples(0, 4, 400, jamWobbleLift);
  assert.ok(Math.max(...side.map(Math.abs)) <= 0.12 + 1e-9, 'a sway of a few tenths of a unit at most');
  assert.ok(Math.max(...lift.map(Math.abs)) <= 0.06 + 1e-9, 'the bob is half the sway');
  assert.ok(Math.max(...side) - Math.min(...side) > 0.1, 'it moves, not frozen');
});

test('the recover starts from the hang and ends at rest', () => {
  assert.equal(jamRecover(-1), 1, 'no clear: the hang is kept');
  assert.ok(Math.abs(jamRecover(0) - 1) < 1e-12, 'the clearing rap starts from the hang');
  assert.equal(jamRecover(JAM_RECOVER_SECONDS), 0, 'it is back at rest when the recover ends');
  assert.equal(jamRecover(JAM_RECOVER_SECONDS + 1), 0);
});

test('the recover lifts past rest a little, then settles there: overshoot only on the clear', () => {
  const curve = samples(0, JAM_RECOVER_SECONDS, 250, jamRecover);
  const low = Math.min(...curve);
  const at = curve.indexOf(low);
  assert.ok(low < 0, 'it overshoots up past rest');
  assert.ok(low > -0.1, `the overshoot is a little (${low})`);
  for (let i = 1; i <= at; i++) assert.ok(curve[i] <= curve[i - 1] + 1e-12, 'it falls from the hang to the overshoot');
  for (let i = at + 1; i < curve.length; i++) assert.ok(curve[i] >= curve[i - 1] - 1e-12, 'then it settles back to rest');
  assert.ok(jamRecover(JAM_RECOVER_SECONDS / 2) < 0.2, 'it lets go quickly, most of the hang gone by half the recover');
});

test('the other jam curves never overshoot', () => {
  const quiet = [...samples(0, JAM_CATCH_SECONDS, 100, jamCatchBack), ...samples(0, JAM_CATCH_SECONDS, 100, jamCatchLift)];
  assert.ok(quiet.every((v) => v >= 0), 'the catch jerk goes back and up, never down');
  assert.ok(samples(0, 2, 100, jamSettle).every((v) => v >= 0 && v <= 1));
});

test('the jammed gun is brought in to be looked at: rolled over, toward the middle and closer, more than it drops', () => {
  assert.ok(JAM_TILT_ROLL_RAD >= 0.3, 'the roll is big enough to read as turning the port to the eye');
  assert.ok(JAM_INSPECT_SIDE_UNITS > 0 && JAM_INSPECT_BACK_UNITS > 0, 'the gun comes toward the middle and closer');
  assert.ok(JAM_INSPECT_BACK_UNITS > JAM_DROOP_UNITS, 'it is pulled in more than it sinks, so it reads as inspected, not dropped');
});

test('the clearing rap racks the gun: a fast pull back, a snap forward past rest, and rest when the recover ends', () => {
  assert.equal(jamRack(-1), 0, 'no clear, no rack');
  assert.equal(jamRack(0), 0, 'it starts from rest');
  assert.equal(jamRack(JAM_RECOVER_SECONDS), 0, 'it is over with the recover');
  const curve = samples(0, JAM_RECOVER_SECONDS, 300, jamRack);
  const peak = Math.max(...curve);
  const low = Math.min(...curve);
  assert.ok(Math.abs(peak - 1) < 1e-3, 'the pull reaches the full rack');
  assert.ok(curve.indexOf(peak) < curve.length * 0.4, 'the pull is fast, in the first part of the recover');
  assert.ok(low < -0.05 && low > -0.3, `the snap forward springs a little past rest (${low})`);
  assert.ok(curve.indexOf(low) > curve.indexOf(peak), 'the spring comes after the pull');
});
