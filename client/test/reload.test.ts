import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELOAD_CUE_AT, WEAPON, WEAPONS, type WeaponId, reloadCursor, reloadTotalTicks, weaponDef } from '@calindra-strike/shared';
import { ReloadPlayback } from '../src/game/reload-playback.ts';
import { RESTING_RELOAD_POSE, type ReloadPose, boltCyclePose, reloadMechanism, reloadPose, shellPickupOf } from '../src/game/render/reload-anim.ts';
import { playReloadCue } from '../src/game/reload-sounds.ts';
import type { SoundKit } from '../src/game/sound-packs/types.ts';

test('a rifle reload fires clip out, clip in and bolt once each, in order', () => {
  const playback = new ReloadPlayback();
  const def = weaponDef(WEAPON.RIFLE);
  playback.begin(def, 0, 1000);
  assert.deepEqual(playback.due(1000), []);
  const heard: string[] = [];
  for (let tick = 1000; tick <= 1000 + def.reloadTicks; tick++) heard.push(...playback.due(tick));
  assert.deepEqual(heard, ['out', 'in', 'bolt']);
  assert.deepEqual(playback.due(5000), []);
});

test('the Forja R7 sounds its pin as the hand draws it, and a gun without a time of its own keeps the shared one', () => {
  const boltShareOf = (id: WeaponId): number => {
    const def = weaponDef(id);
    const timing = def.reloadTiming;
    assert.ok(timing?.kind === 'magazine');
    const playback = new ReloadPlayback();
    playback.begin(def, 0, 0);
    let tick = 0;
    while (!playback.due(tick).includes('bolt')) tick++;
    return (tick - timing.outTicks - timing.inTicks) / timing.boltTicks;
  };
  const style = reloadMechanism(WEAPON.RIFLE);
  assert.ok(style.kind === 'magazine');
  const [drawFrom, drawTo] = style.action.work;
  const heard = boltShareOf(WEAPON.RIFLE);
  assert.ok(heard > drawFrom && heard < drawTo, `heard at ${heard}`);
  assert.ok(boltShareOf(WEAPON.SMG) < 0.12);
});

test('the Azeitadora drum opens, stays open while loading and closes to lock', () => {
  const timing = weaponDef(WEAPON.MGL).reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const { outTicks, inTicks, boltTicks } = timing;
  const poseAt = (ticks: number) => reloadPose(reloadCursor(timing, ticks, 0), WEAPON.MGL);
  assert.equal(poseAt(0).cover, 0);
  assert.equal(poseAt(outTicks * 0.9).cover, 1);
  assert.equal(poseAt(outTicks + inTicks / 2).cover, 1);
  assert.equal(poseAt(outTicks + inTicks + boltTicks / 2).cover, 0);
  assert.deepEqual(poseAt(outTicks + inTicks + boltTicks), RESTING_RELOAD_POSE);
});

test('the Azeitadora reload tips the rounds out of the open drum, then spins it while the fresh ones go in', () => {
  const timing = weaponDef(WEAPON.MGL).reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const { outTicks, inTicks } = timing;
  const poseAt = (ticks: number) => reloadPose(reloadCursor(timing, ticks, 0), WEAPON.MGL);
  assert.equal(poseAt(0).drumDump, 0, 'nothing falls before the drum is open');
  assert.equal(poseAt(outTicks * 0.99).drumDump > 0.9, true, 'every round has fallen by the end of the out phase');
  assert.equal(poseAt(outTicks * 0.99).drumFill, -1);
  const early = poseAt(outTicks + inTicks * 0.2);
  const late = poseAt(outTicks + inTicks * 0.8);
  assert.ok(early.drumFill < late.drumFill && late.drumFill < 1, 'the drum fills as it turns');
  assert.ok(early.drumTurn < late.drumTurn, 'and keeps turning');
  assert.equal(RESTING_RELOAD_POSE.drumFill, -1);
  assert.equal(RESTING_RELOAD_POSE.drumDump, -1);
});

test('a shotgun reload sounds once per shell and pumps at the end', () => {
  const playback = new ReloadPlayback();
  const def = weaponDef(WEAPON.SHOTGUN);
  playback.begin(def, 3, 0);
  assert.equal(playback.shells, 3);
  const heard = playback.due(10_000);
  assert.deepEqual(heard, ['shell', 'shell', 'shell', 'pump']);
});

test('progress and elapsed are -1 outside a reload and end() stops the cues', () => {
  const playback = new ReloadPlayback();
  const def = weaponDef(WEAPON.PISTOL);
  assert.equal(playback.elapsed(0), -1);
  assert.equal(playback.progress(0), -1);
  playback.begin(def, 0, 100);
  assert.equal(playback.progress(100 + def.reloadTicks / 2), 0.5);
  playback.end();
  assert.equal(playback.active, false);
  assert.deepEqual(playback.due(100 + def.reloadTicks), []);
});

test('following another player starts on the flag, restarts on a weapon change and stops when it drops', () => {
  const playback = new ReloadPlayback();
  const rifle = weaponDef(WEAPON.RIFLE);
  playback.follow(false, rifle, 0);
  assert.equal(playback.active, false);
  playback.follow(true, rifle, 10);
  assert.equal(playback.elapsed(40), 30);
  playback.follow(true, rifle, 40);
  assert.equal(playback.elapsed(40), 30, 'a steady flag does not restart the reload');
  playback.follow(true, weaponDef(WEAPON.SMG), 50);
  assert.equal(playback.elapsed(50), 0);
  playback.follow(false, rifle, 60);
  assert.equal(playback.active, false);
});

test('the pose is at rest outside a reload and moves the magazine and bolt inside it', () => {
  assert.equal(reloadPose(null, WEAPON.RIFLE), RESTING_RELOAD_POSE);
  const rifle = weaponDef(WEAPON.RIFLE);
  const timing = rifle.reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const at = (tick: number) => reloadPose(reloadCursor(timing, tick, 0), WEAPON.RIFLE);
  assert.equal(at(timing.outTicks * 0.2).magGone, false);
  assert.equal(at(timing.outTicks - 1).magGone, true);
  assert.equal(at(timing.outTicks - 1).spareVisible, true);
  assert.ok(at(timing.outTicks * 0.8).magDrop > 0.5);
  const seated = at(timing.outTicks + timing.inTicks - 1);
  assert.ok(seated.spareLift < 0.05);
  const style = reloadMechanism(WEAPON.RIFLE);
  assert.ok(style.kind === 'magazine');
  const racking = at(timing.outTicks + timing.inTicks + timing.boltTicks * style.action.work[1]);
  assert.ok(racking.boltPull > 0.9);
  assert.equal(at(timing.outTicks + timing.inTicks + timing.boltTicks - 1).boltPull < 0.01, true);
});

test('the shotgun pose shows one shell going in per step and a pump at the end', () => {
  const timing = weaponDef(WEAPON.SHOTGUN).reloadTiming;
  assert.ok(timing?.kind === 'shells');
  const at = (tick: number) => reloadPose(reloadCursor(timing, tick, 2), WEAPON.SHOTGUN, 2);
  const firstShell = at(timing.startTicks + timing.shellTicks * 0.5);
  assert.equal(firstShell.shellVisible, true);
  assert.ok(firstShell.shellLift > 0 && firstShell.shellLift < 1);
  assert.equal(at(timing.startTicks + timing.shellTicks * 0.95).shellVisible, false);
  const secondShell = at(timing.startTicks + timing.shellTicks * 1.5);
  assert.equal(secondShell.shellVisible, true);
  // The stroke waits for the hand to come back from the loading port, so full draw is where the style says, not at the start.
  const pump = reloadMechanism(WEAPON.SHOTGUN);
  assert.ok(pump.kind === 'shells');
  assert.ok(at(timing.startTicks + timing.shellTicks * 2 + timing.pumpTicks * pump.close.work[1]).boltPull > 0.9);
});

test('every shotgun shell travels with the supporting hand and seats at the sound cue', () => {
  const { mag, reloadTiming: timing } = weaponDef(WEAPON.SHOTGUN);
  assert.ok(timing?.kind === 'shells');
  const at = (tick: number): ReloadPose => reloadPose(reloadCursor(timing, tick, mag), WEAPON.SHOTGUN, mag);
  const pickup = shellPickupOf(WEAPON.SHOTGUN);
  assert.ok(pickup);
  const travel = Math.hypot(...pickup);
  assert.equal(at(timing.startTicks - 1).shellVisible, false);
  for (let shell = 0; shell < mag; shell++) {
    const start: number = timing.startTicks + shell * timing.shellTicks;
    const atStep = (t: number): ReloadPose => at(start + t * timing.shellTicks);
    let previous = atStep(0).shellLift * travel;
    assert.ok(previous > 6);
    for (let sample = 0; sample < 100; sample++) {
      const pose = atStep(RELOAD_CUE_AT.shell * sample / 100);
      const remaining = pose.shellLift * travel;
      assert.equal(pose.shellVisible, true);
      assert.equal(pose.shellHandLift, pose.shellLift);
      assert.ok(remaining > 0 && remaining <= previous);
      assert.ok(previous - remaining < travel * 0.02);
      previous = remaining;
    }
    assert.ok(previous < travel * 0.01);
    // Test the exact cue separately from fractional tick arithmetic.
    const seated = reloadPose({ phase: 'shell', t: RELOAD_CUE_AT.shell, shell }, WEAPON.SHOTGUN, mag);
    assert.equal(seated.shellVisible, false);
    assert.equal(seated.shellLift, 0);
    assert.equal(seated.shellHandLift, 0);
    const returning = atStep((RELOAD_CUE_AT.shell + 1) / 2);
    assert.equal(returning.shellVisible, false);
    assert.ok(returning.seatKick > 0);
    assert.ok(Math.abs(returning.shellHandLift - (shell + 1 < mag ? 0.5 : 0)) < 1e-9);
  }
  const pumping = at(timing.startTicks + mag * timing.shellTicks);
  assert.equal(pumping.shellVisible, false);
  assert.equal(pumping.shellHandLift, 0);
});

test('every reloadable weapon has a synthesized sound for each of its cues', () => {
  const calls: string[] = [];
  const node = {} as AudioNode;
  const kit = {
    ctx: { currentTime: 1 },
    out: () => node,
    noiseBurst: () => calls.push('noise'),
    tone: () => calls.push('tone'),
    release: () => {},
  } as unknown as SoundKit;
  for (const def of WEAPONS) {
    if (!def.reloadTiming) continue;
    const cues = def.reloadTiming.kind === 'magazine' ? (['out', 'in', 'bolt'] as const) : (['shell', 'pump'] as const);
    for (const cue of cues) {
      calls.length = 0;
      playReloadCue(kit, def.id, cue, null);
      assert.ok(calls.length >= 2, `${def.name} ${cue} makes sound`);
    }
  }
  calls.length = 0;
  playReloadCue(kit, WEAPON.HAMMER, 'out', null);
  assert.equal(calls.length, 0);
});

test('the AWP throws a spent cartridge while the bolt is drawn back, and none is in the air before or after', () => {
  const samples = Array.from({ length: 200 }, (_, i) => boltCyclePose(i / 200)).filter((p) => p !== null);
  const flying = samples.filter((p) => p.casing >= 0);
  assert.ok(flying.length > 20, 'the cartridge stays in the air long enough to be seen');
  assert.ok(flying.every((p) => p.casing >= 0 && p.casing < 1));
  const first = samples.findIndex((p) => p.casing >= 0);
  const lastFlight = samples.findLastIndex((p) => p.casing >= 0);
  assert.ok(samples[first].boltPull > 0, 'it leaves once the bolt is moving back');
  assert.ok(samples.slice(0, first).every((p) => p.casing === -1) && samples.slice(lastFlight + 1).every((p) => p.casing === -1));
  assert.ok(flying.every((p, i) => i === 0 || p.casing >= flying[i - 1].casing), 'it only moves on');
  assert.equal(RESTING_RELOAD_POSE.casing, -1);
  assert.equal(reloadPose({ phase: 'out', t: 0.5, shell: 0 }, WEAPON.SNIPER).casing, -1, 'a reload throws no cartridge');
});

test('between AWP shots the gun rolls, the bolt is lifted, drawn back and pushed home, then it settles', () => {
  assert.equal(boltCyclePose(-0.1), null);
  assert.equal(boltCyclePose(1), null, 'idle once the gun can fire again');
  const start = boltCyclePose(0);
  assert.ok(start && start.boltPull === 0 && start.boltLift === 0 && start.tilt === 0, 'the kick plays before the bolt moves');
  const samples = Array.from({ length: 100 }, (_, i) => boltCyclePose(i / 100)).filter((p) => p !== null);
  const firstLift = samples.findIndex((p) => p.boltLift > 0.5);
  const firstPull = samples.findIndex((p) => p.boltPull > 0.5);
  assert.ok(firstLift >= 0 && firstPull > firstLift, 'the handle is lifted before it is drawn back');
  assert.ok(samples.some((p) => p.tilt > 0.4), 'the gun rolls to show the action');
  const end = boltCyclePose(0.99);
  assert.ok(end && end.boltPull < 0.01 && end.boltLift < 0.01 && end.tilt < 0.05, 'bolt home and gun back by the end');
  assert.ok(end && end.boltHand === 0, 'the hand is back on the grip by the end');
  assert.ok(
    samples.every((p) => p.boltLift < 0.01 || p.boltHand > 0.99),
    'the hand holds the handle whenever it is off its rest',
  );
});

test('at the end of an AWP reload the shooting hand takes the bolt, works it and returns to the grip', () => {
  const timing = weaponDef(WEAPON.SNIPER).reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const boltStart = timing.outTicks + timing.inTicks;
  const at = (tick: number) => reloadPose(reloadCursor(timing, tick, 0), WEAPON.SNIPER);
  assert.equal(at(timing.outTicks * 0.5).boltHand, 0, 'on the grip while the magazine comes out');
  const lifting = at(boltStart + timing.boltTicks * 0.05);
  assert.ok(lifting.boltLift > 0.99 && lifting.boltPull > 0.99, 'the handle is raised and held open from the magazine change into the bolt phase');
  for (let tick = boltStart; tick < boltStart + timing.boltTicks; tick++) {
    const pose = at(tick);
    if (pose.boltPull > 0.05) assert.ok(pose.boltHand > 0.99, `hand on the handle while the bolt moves (tick ${tick})`);
  }
  assert.equal(at(boltStart + timing.boltTicks * 0.8).boltLift, 0);
  assert.ok(at(boltStart + timing.boltTicks - 1).boltHand < 0.01, 'back on the grip when the reload ends');
});

for (const weapon of [WEAPON.SNIPER, WEAPON.ULLR]) {
  test(`${weaponDef(weapon).name} reaches the bolt hand pose before the bolt phase starts`, () => {
    const timing = weaponDef(weapon).reloadTiming;
    assert.ok(timing?.kind === 'magazine');
    const boltStart = timing.outTicks + timing.inTicks;
    const at = (tick: number) => reloadPose(reloadCursor(timing, tick, 0), weapon).boltHand;
    assert.equal(at(timing.outTicks + timing.inTicks * 0.5), 0);
    const midReach = at(timing.outTicks + timing.inTicks * 0.875);
    assert.ok(midReach > 0 && midReach < 1);
    assert.equal(at(boltStart), 1);
    assert.ok(at(boltStart) - at(boltStart - 1) < 0.05);
  });
}

test('the magazine guns all clear the empty, seat the spare and work the action their own way', () => {
  for (const def of WEAPONS) {
    const timing = def.reloadTiming;
    const mechanism = reloadMechanism(def.id);
    // A clip-fed gun exchanges no magazine (`reload-hands.test.ts` holds it to its clip).
    if (!timing || timing.kind !== 'magazine' || mechanism.kind !== 'magazine' || mechanism.release === 'stays') continue;
    const { outTicks, inTicks, boltTicks } = timing;
    const at = (tick: number) => reloadPose(reloadCursor(timing, tick, 0), def.id);

    const releasing = at(outTicks * (mechanism.clearAt - 0.02));
    assert.ok(releasing.tilt > 0.95, `${def.tag}: the gun is rolled over before the empty leaves`);
    assert.equal(releasing.magGone, false, `${def.tag}: the empty is still in view`);
    assert.ok(releasing.magDrop > 0, `${def.tag}: and it is on its way out`);
    assert.ok(Math.abs(releasing.magPitch - mechanism.rockRad) < mechanism.rockRad * 0.1 + 1e-9,
      `${def.tag}: it is rocked by the mechanism's own angle`);

    const removed = at(outTicks * Math.min(0.99, mechanism.clearAt + 0.1));
    assert.equal(removed.magGone, true, `${def.tag}: the empty is gone`);
    assert.equal(removed.spareVisible, true, `${def.tag}: and the fresh one is in view`);
    assert.ok(removed.hand > 0.6, `${def.tag}: with the supporting hand on it`);

    const seated = at(outTicks + inTicks * 0.82);
    assert.equal(seated.spareLift, 0, `${def.tag}: the fresh magazine is home at the seating cue`);
    assert.equal(seated.sparePitch, 0, `${def.tag}: and straight`);
    assert.ok(seated.seatKick > 0, `${def.tag}: the gun takes the clack`);
    // The AWP, the Ullr, the Loki and the Hel hold their bolts open through the change (their tracks, `reload-moves/`); the rest keep it shut.
    if (![WEAPON.SNIPER, WEAPON.ULLR, WEAPON.LOKI, WEAPON.HEL].some((id) => id === def.id)) assert.equal(seated.boltPull, 0, `${def.tag}: nothing is drawn back before the bolt phase`);
    assert.equal(seated.hand, 1, `${def.tag}: the hand is still on the magazine`);

    const [drawFrom, drawTo] = mechanism.action.work;
    const drawn = at(outTicks + inTicks + boltTicks * (drawFrom + drawTo) / 2);
    assert.ok(drawn.boltPull > mechanism.action.pull * 0.4,
      `${def.tag}: the action is worked by ${mechanism.action.pull} of its stroke`);
    assert.equal(drawn.supportBolt, mechanism.action.hand === 'support' ? 1 : 0, `${def.tag}: by the right hand`);
    assert.deepEqual(at(outTicks + inTicks + boltTicks), RESTING_RELOAD_POSE, `${def.tag}: and the gun is at rest after`);
  }
});

test('no part of any reload that stays in view jumps from one frame to the next', () => {
  // Tuning value: at 60 Hz a channel crosses its range in no less than five ticks.
  const MAX_STEP_PER_TICK = 0.2;
  // A part that is worked or struck snaps: it may cross its range in three frames, but never in one.
  const MAX_SNAP_PER_TICK = 0.6;
  // The empty magazine's fall is left out: it only moves while `magGone` is false, and the phase it leaves in resets it.
  const channels = ['tilt', 'dip', 'hand', 'boltHand', 'spareLift', 'sparePitch',
    'supportBolt', 'supportFeed', 'cover', 'beltLaid', 'beltClear'] as const;
  const snapChannels = ['boltPull', 'boltLift', 'seatKick'] as const;
  for (const def of WEAPONS) {
    const timing = def.reloadTiming;
    if (!timing) continue;
    const shells = timing.kind === 'shells' ? def.mag : 0;
    const poseAt = (tick: number) => reloadPose(reloadCursor(timing, tick, shells), def.id, shells);
    let before = poseAt(0);
    // The last tick is left out: the pose resets to rest when the reload ends, which is leaving the reload, not a move.
    for (let tick = 1; tick < reloadTotalTicks(timing, shells); tick++) {
      const pose = poseAt(tick);
      for (const channel of channels) {
        const step = Math.abs(pose[channel] - before[channel]);
        assert.ok(step <= MAX_STEP_PER_TICK, `${def.tag} ${channel} moves ${step.toFixed(3)} in one tick at tick ${tick}`);
      }
      for (const channel of snapChannels) {
        const step = Math.abs(pose[channel] - before[channel]);
        assert.ok(step <= MAX_SNAP_PER_TICK, `${def.tag} ${channel} snaps ${step.toFixed(3)} in one tick at tick ${tick}`);
      }
      before = pose;
    }
  }
});

test('the AWP rolls back to its normal view as its bolt is worked, not after the reload', () => {
  const tilt = (t: number) => reloadPose({ phase: 'bolt', t, shell: 0 }, WEAPON.SNIPER).tilt;
  assert.equal(tilt(0), 1, 'still rolled when the bolt phase begins');
  assert.ok(tilt(0.25) < tilt(0.1) && tilt(0.25) > 0, 'and it eases back while the bolt is pulled');
  assert.ok(tilt(0.5) < 0.01, 'level again before the bolt has gone home');
});

test('the AWP swaps its magazine through the rifle exchange, with the gun held up and not dropped', () => {
  const awp = (phase: 'out' | 'in', t: number) => reloadPose({ phase, t, shell: 0 }, WEAPON.SNIPER);
  const leaving = awp('out', 0.6);
  assert.equal(leaving.magGone, false, 'the old magazine is still in view while it falls');
  assert.ok(leaving.magDrop > 0.3, 'and it is falling out of the well');
  assert.ok(leaving.magPitch > 0, 'it rocks toward the shooter as it leaves');
  assert.ok(leaving.sparePitch > 0, 'the fresh magazine arrives rocked');
  assert.equal(awp('out', 0.5).tilt, 1, 'the gun is lifted for the swap');
  assert.equal(awp('out', 0.5).dip, 0, 'and not lowered');
  assert.equal(awp('in', 0.5).dip, 0, 'nor while the fresh magazine seats');
  const seated = awp('in', 1);
  assert.equal(seated.sparePitch, 0, 'the fresh magazine straightens as it seats');
  assert.equal(seated.spareLift, 0);
  assert.equal(reloadPose({ phase: 'out', t: 0.9, shell: 0 }, WEAPON.LMG).magPitch, 0, 'other guns are not rocked');
});

test('the AWP handle lifts before it is drawn back and drops once it is home', () => {
  const pose = (t: number) => reloadPose({ phase: 'bolt', t, shell: 0 }, WEAPON.SNIPER);
  const pulling = pose(0.15);
  assert.ok(pulling.boltPull > 0.99 && pulling.boltLift > 0.99, 'raised while it is held back');
  assert.ok(pose(0.9).boltLift < 0.01 && pose(0.9).boltPull < 0.01, 'down and home at the end');
});
