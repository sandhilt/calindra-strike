import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RELOAD_CUE_AT, WEAPON, reloadCursor, reloadTotalTicks, weaponDef, type WeaponId } from '@calindra-strike/shared';
import { type MoveOffsets, NO_MOVES, movesAt } from '../src/game/render/reload-track.ts';
import { reloadPose, reloadMechanism } from '../src/game/render/reload-anim.ts';
import { RELOAD_STYLES } from '../src/game/render/reload-style.ts';
import { LONG_GUN_MOVES } from '../src/game/render/reload-moves/long-guns.ts';
import { buildSingleWeapon } from '../src/game/render/weapons3d.ts';

/** The nine guns of the long-gun group, by their reload style. */
const GROUP: readonly [WeaponId, string][] = [
  [WEAPON.SNIPER, 'boltTurnDown'],
  [WEAPON.ULLR, 'boltShortThrow'],
  [WEAPON.FENRIR, 'sniperSlapHandle'],
  [WEAPON.SURTR, 'sniperSideRack'],
  [WEAPON.SHOTGUN, 'shellsPumpUnder'],
  [WEAPON.SLEIPNIR, 'shellsThumb'],
  [WEAPON.TEMPESTADE, 'shellsSideRelease'],
  [WEAPON.LMG, 'beltBox'],
  [WEAPON.MGL, 'drumSwing'],
];

/** Every offset a track can write on the pose, as one list of numbers. */
const offsets = (o: MoveOffsets): number[] => Object.values(o);

test('every long gun has its own track, and no two share one', () => {
  const tracks = GROUP.map(([, style]) => LONG_GUN_MOVES[style]);
  for (const [i, track] of tracks.entries()) {
    assert.ok(track, `${GROUP[i][1]} has a track`);
    assert.ok(RELOAD_STYLES[GROUP[i][1] as keyof typeof RELOAD_STYLES].kind !== 'none');
    assert.equal(tracks.indexOf(track), i, `${GROUP[i][1]} is not another gun's track`);
  }
});

test('each track starts and ends at rest', () => {
  for (const [id, style] of GROUP) {
    const timing = weaponDef(id).reloadTiming;
    assert.ok(timing, style);
    const shells = timing.kind === 'shells' ? weaponDef(id).mag : 1;
    const track = LONG_GUN_MOVES[style];
    const first = timing.kind === 'shells' ? 'start' : 'out';
    const last = timing.kind === 'shells' ? 'pump' : 'bolt';
    assert.deepEqual(movesAt(track, 0, { phase: first, t: 0, shell: 0 }, shells), NO_MOVES, `${style} starts at rest`);
    assert.deepEqual(movesAt(track, 0, { phase: last, t: 1, shell: 0 }, shells), NO_MOVES, `${style} ends at rest`);
  }
});

test('no long gun moves its gun, magazine or bolt in a jump from one tick to the next', () => {
  // Tuning values: a whole-gun turn of a fraction of a radian, or a move of a few units, in one tick at 60 Hz is a snap. An eased
  // turn over a 20-tick phase peaks at about 1.5 times its average, and the X14 rolls back in its 12-tick pump: the limit is set above that peak.
  const MAX_ANGLE_PER_TICK = 0.16;
  const MAX_UNITS_PER_TICK = 1.5;
  // The bolt and handle are 0..1 amounts of their stroke: a worked part may cross it in three frames (`reload.test.ts`'s snap rule).
  const MAX_STROKE_PER_TICK = 0.6;
  for (const [id] of GROUP) {
    const timing = weaponDef(id).reloadTiming;
    if (!timing) continue;
    const shells = timing.kind === 'shells' ? weaponDef(id).mag : 0;
    const poseAt = (tick: number) => reloadPose(reloadCursor(timing, tick, shells), id, shells);
    let before = poseAt(0);
    for (let tick = 1; tick < reloadTotalTicks(timing, shells); tick++) {
      const pose = poseAt(tick);
      for (const k of Object.keys(NO_MOVES) as (keyof MoveOffsets)[]) {
        const limit = k === 'boltPull' || k === 'boltLift' ? MAX_STROKE_PER_TICK
          : /Rx|Ry|Rz|Roll|Pitch|Yaw/.test(k) ? MAX_ANGLE_PER_TICK : MAX_UNITS_PER_TICK;
        const step = Math.abs(pose[k] - before[k]);
        assert.ok(step <= limit, `${weaponDef(id).tag} ${k} moves ${step.toFixed(3)} at tick ${tick}`);
      }
      before = pose;
    }
  }
});

test('the rounds do not show before the in cue: the clip and the shells come only after it', () => {
  // Ullr: the clips are pressed in only once the magazine has seated, in the bolt phase.
  const ullr = LONG_GUN_MOVES.boltShortThrow;
  for (const k of ullr.keys) {
    if (k.spare || k.support) assert.ok(k.phase === 'bolt' || (k.phase === 'in' && k.at >= RELOAD_CUE_AT.in), 'clip presses after the in cue');
  }
  // Shotguns: no round is shown in the start phase, and each one only in its own shell step.
  for (const id of [WEAPON.SHOTGUN, WEAPON.TEMPESTADE, WEAPON.SLEIPNIR]) {
    const timing = weaponDef(id).reloadTiming;
    assert.ok(timing?.kind === 'shells');
    const pose = reloadPose({ phase: 'start', t: 0.99, shell: 0 }, id, weaponDef(id).mag);
    assert.equal(pose.shellVisible, false, 'no round in the start phase');
  }
  assert.equal(reloadMechanism(WEAPON.LMG).kind, 'belt');
});

test('the ullr clip comes up as the bolt opens, rides through the push and is gone before the bolt shuts', () => {
  const model = buildSingleWeapon(WEAPON.ULLR);
  assert.ok(model.rig.clip && model.rig.clipRest, 'the ullr has a stripper clip');
  const ullr = LONG_GUN_MOVES.boltShortThrow;
  assert.equal(movesAt(ullr, 0, { phase: 'out', t: 0.3, shell: 0 }).clipShow, 0, 'hidden while the bolt is drawn');
  const seated = movesAt(ullr, 0, { phase: 'in', t: 0.2, shell: 0 });
  assert.deepEqual([seated.clipShow, seated.clipX, seated.clipY, seated.clipZ, seated.clipPush, seated.boltPull], [1, 0, 0, 0, 0, 1]);
  assert.equal(movesAt(ullr, 0, { phase: 'bolt', t: 0.4, shell: 0 }).clipShow, 0, 'the empty clip is gone');
  assert.equal(movesAt(ullr, 0, { phase: 'bolt', t: 0.4, shell: 0 }).boltPull, 0, 'the bolt is shut');
});

test('Sleipnir feeds a single shell on every step without pumping the fore-end', () => {
  const id = WEAPON.SLEIPNIR;
  const { rig } = buildSingleWeapon(id);
  assert.ok(rig.shell);
  assert.ok(!rig.shellPair);
  assert.equal(reloadPose({ phase: 'pump', t: 0.5, shell: 0 }, id, 1).boltPull, 0);
  const { mag } = weaponDef(id);
  for (let shell = 0; shell < mag; shell++) {
    const at = (t: number) => reloadPose({ phase: 'shell', t, shell }, id, mag);
    assert.ok(at(0.25).shellVisible);
    assert.equal(at(RELOAD_CUE_AT.shell).shellVisible, false);
  }
});
