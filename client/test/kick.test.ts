import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON, type WeaponId, weaponDef } from '@calindra-strike/shared';
import { BURST_ROUND_GAP_MS } from '../src/game/render/fx-tuning.ts';
import { type KickState, fireKick, kickFeelFor, kickTotal, pistolShotPose, stepKick, usesKickFeel } from '../src/game/render/kick-anim.ts';
import { ShotFx } from '../src/game/render/shot-fx.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

const FRAME_S = 1 / 60;
/** Viewmodel units the gun is pushed back per unit of kick, as in the viewmodel. */
const BACK_UNITS_PER_KICK = 2.4;

/** Fires a gun at its own cadence for `seconds` and returns the total kick after each frame. */
function burst(id: number, seconds: number): number[] {
  const feel = kickFeelFor(id as typeof WEAPON.LMG);
  const kick: KickState = { thump: 0, push: 0 };
  const every = weaponDef(id).fireTicks;
  const out: number[] = [];
  for (let frame = 0; frame < seconds * 60; frame++) {
    if (frame % every === 0) fireKick(kick, feel);
    stepKick(kick, feel, FRAME_S);
    out.push(kickTotal(kick));
  }
  return out;
}

test('the guns that already felt right kick as they did: a jolt per shot that falls away in a straight line', () => {
  for (const [id, perShot] of [[WEAPON.RIFLE, 0.7], [WEAPON.SNIPER, 1.6], [WEAPON.SHOTGUN, 1.6]] as const) {
    const feel = kickFeelFor(id);
    const kick: KickState = { thump: 0, push: 0 };
    fireKick(kick, feel);
    assert.equal(kickTotal(kick), perShot);
    stepKick(kick, feel, 0.05);
    assert.ok(Math.abs(kickTotal(kick) - (perShot - 0.35)) < 1e-9);
    for (let i = 0; i < 10; i++) fireKick(kick, feel);
    assert.equal(kickTotal(kick), 1.8, 'capped');
  }
});

test('a machine gun burst holds the gun back a little and does not pump it a full stroke twelve times a second', () => {
  const frames = burst(WEAPON.LMG, 5).slice(-60);
  const backMax = Math.max(...frames) * BACK_UNITS_PER_KICK;
  const backMin = Math.min(...frames) * BACK_UNITS_PER_KICK;
  assert.ok(backMax < 1.6, `pushed back ${backMax.toFixed(2)} units at most (it was over 4 before)`);
  assert.ok(backMin > 0.5, `still held back ${backMin.toFixed(2)} units between shots, so firing reads as sustained`);
  assert.ok(backMax - backMin < 0.6, `the shot-to-shot pump is ${(backMax - backMin).toFixed(2)} units (it was 1.4 before)`);
});

test('no frame of a machine gun burst jerks the gun by more than the jolt of one shot', () => {
  const kicks = burst(WEAPON.LMG, 5);
  const worst = Math.max(...kicks.slice(1).map((k, i) => Math.abs(k - kicks[i])));
  assert.ok(worst < 0.2, `worst frame-to-frame change is ${worst.toFixed(3)}`);
});

test('the push of a burst builds up over the first second and is gone two seconds after the trigger is released', () => {
  const feel = kickFeelFor(WEAPON.LMG);
  const kick: KickState = { thump: 0, push: 0 };
  const every = weaponDef(WEAPON.LMG).fireTicks;
  const pushAt: number[] = [];
  for (let frame = 0; frame < 180; frame++) {
    if (frame % every === 0) fireKick(kick, feel);
    stepKick(kick, feel, FRAME_S);
    pushAt.push(kick.push);
  }
  assert.ok(pushAt[59] > 2 * pushAt[4], 'it is higher after a second of fire than after the first shot');
  for (let frame = 0; frame < 120; frame++) stepKick(kick, feel, FRAME_S);
  assert.ok(kickTotal(kick) < 0.01, 'the gun has settled');
});

test('the push does not depend on the frame rate', () => {
  const feel = kickFeelFor(WEAPON.LMG);
  const at = (dt: number): number => {
    const kick: KickState = { thump: 0, push: 0.4 };
    for (let t = 0; t < 1 - 1e-9; t += dt) stepKick(kick, feel, dt);
    return kick.push;
  };
  assert.ok(Math.abs(at(1 / 30) - at(1 / 144)) < 1e-6);
});

test('the pistol kicks on the first frame, closes the slide and settles before the next shot', () => {
  const firstFrame = pistolShotPose(FRAME_S);
  assert.ok(firstFrame.recoil > 0.95);
  assert.ok(firstFrame.slide > 0.9);
  const closing = pistolShotPose(3 * FRAME_S);
  assert.ok(closing.slide < firstFrame.slide && closing.slide > 0);
  assert.ok(closing.recoil < firstFrame.recoil && closing.recoil > 0);
  const slideHome = pistolShotPose(5 * FRAME_S);
  assert.equal(slideHome.slide, 0);
  assert.ok(slideHome.recoil > 0);
  const nextShot = weaponDef(WEAPON.PISTOL).fireTicks * FRAME_S;
  assert.deepEqual(pistolShotPose(nextShot), { recoil: 0, slide: 0 });
});

/** Fires a weapon at its cadence, staggering burst rounds through ShotFx just as ClientGame and the viewer do. */
function fireSeries(id: WeaponId, pulls: number, settleFrames = 0): number[] {
  const def = weaponDef(id);
  const feel = kickFeelFor(id);
  const kick: KickState = { thump: 0, push: 0 };
  const fx = new ShotFx();
  const coords = (def.burst ?? 1) * def.pellets * 3;
  const fireFrames = pulls * def.fireTicks;
  const out: number[] = [];
  for (let frame = 0; frame < fireFrames + settleFrames; frame++) {
    const now = frame * FRAME_S * 1000;
    fx.update(now);
    if (frame < fireFrames && frame % def.fireTicks === 0) {
      fx.play(def, coords, now, () => fireKick(kick, feel));
    }
    stepKick(kick, feel, FRAME_S);
    out.push(kickTotal(kick));
  }
  return out;
}

/** Frame indices where a new round kicks the gun upward. */
function kickPeaks(kicks: readonly number[]): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < kicks.length; i++) {
    if (i === 0 ? kicks[0] > 0 : kicks[i] > kicks[i - 1]) peaks.push(i);
  }
  return peaks;
}

test('burst weapons spread their recoil smoothly across three staggered rounds without jerking or over-kicking', () => {
  // Previous single-jolt caps: Skuld jolt(0.57) = 1.37 units (and pistolShotPose snapped to 3.51 units on every round,
  // +2.08 units/frame on rounds 2–3); Freyr jolt(0.73) = 1.75 units (jumping +0.613 kick / 1.47 units per round and
  // stacking to 2.74–3.24 units across the burst).
  const cases = [
    [WEAPON.SKULD, 0.57],
    [WEAPON.FREYR, 0.73],
  ] as const;
  const expectedPeaks = [0, 1, 2].map((round) =>
    round === 0 ? 0 : Math.ceil((round * BURST_ROUND_GAP_MS) / (FRAME_S * 1000)),
  );
  for (const [id, oldSingleJolt] of cases) {
    const single = fireSeries(id, 1, 60);
    assert.deepEqual(kickPeaks(single), expectedPeaks, `weapon ${id} staggers its three rounds at ${BURST_ROUND_GAP_MS} ms`);

    const worstSingle = Math.max(single[0], ...single.slice(1).map((k, i) => Math.abs(k - single[i])));
    assert.ok(worstSingle < 0.2, `weapon ${id} worst frame-to-frame change is ${worstSingle.toFixed(3)} (was 0.613 on Freyr)`);

    const backSingle = Math.max(...single) * BACK_UNITS_PER_KICK;
    assert.ok(backSingle > 0.5, `weapon ${id} still shows recoil (${backSingle.toFixed(2)} units)`);
    assert.ok(
      backSingle <= oldSingleJolt * BACK_UNITS_PER_KICK,
      `weapon ${id} burst peak ${backSingle.toFixed(2)} units stays within old single jolt ${(oldSingleJolt * BACK_UNITS_PER_KICK).toFixed(2)}`,
    );

    // Returns to rest within one second (60 frames) after the last round of the burst.
    const afterOneSecond = single[expectedPeaks[expectedPeaks.length - 1] + 60];
    assert.ok(afterOneSecond < 0.01, `weapon ${id} settled to ${afterOneSecond.toFixed(4)} within 1 s of the last round`);

    // Sustained burst tapping stays smooth and within the same back-displacement cap.
    const sustained = fireSeries(id, 6, 60);
    const worstSustained = Math.max(sustained[0], ...sustained.slice(1).map((k, i) => Math.abs(k - sustained[i])));
    const backSustained = Math.max(...sustained) * BACK_UNITS_PER_KICK;
    assert.ok(worstSustained < 0.2, `weapon ${id} sustained worst jump ${worstSustained.toFixed(3)}`);
    assert.ok(
      backSustained <= oldSingleJolt * BACK_UNITS_PER_KICK,
      `weapon ${id} sustained peak ${backSustained.toFixed(2)} units stays within old single jolt`,
    );
  }
});

test('burst pistols drive body recoil through KickFeel while non-burst pistols and rifles stay unchanged', () => {
  assert.equal(usesKickFeel(renderSpec(WEAPON.SKULD)), true);
  assert.equal(usesKickFeel(renderSpec(WEAPON.FREYR)), true);
  assert.equal(usesKickFeel(renderSpec(WEAPON.DRAUPNIR)), true);
  for (const id of [WEAPON.PISTOL, WEAPON.SINDRI, WEAPON.GUNGNIR, WEAPON.HUGINN]) {
    assert.equal(usesKickFeel(renderSpec(id)), false, `semi-auto pistol ${id} keeps pistolShotPose recoil`);
  }
  const riflePull = fireSeries(WEAPON.RIFLE, 1);
  assert.deepEqual(kickPeaks(riflePull), [0], 'non-burst weapon fires once per pull');
  assert.equal(kickFeelFor(WEAPON.RIFLE).pushPerShot, 0);
  assert.equal(kickFeelFor(WEAPON.SMG).pushPerShot, 0);
});
