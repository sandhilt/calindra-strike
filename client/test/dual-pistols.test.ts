import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPON, WEAPONS, reloadTotalTicks, weaponDef } from '@calindra-strike/shared';
import { firingPistol, pairCues, pairCursor, pistolLoading, pistolPlacement } from '../src/game/render/dual-pistols.ts';
import { ReloadPlayback } from '../src/game/reload-playback.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';
import { buildWeapon } from '../src/game/render/weapons3d.ts';
import { buildWeaponIconModel } from '../src/game/render/weapon-icons.ts';

test('each shot alternates hands, starting on the right', () => {
  assert.deepEqual(Array.from({ length: 6 }, (_, shot) => firingPistol(shot)), [0, 1, 0, 1, 0, 1]);
});

test('only the off-hand pistol is offset and mirrored', () => {
  assert.deepEqual(pistolPlacement(0, [-16, 2, 3]), { offset: [0, 0, 0], mirrorX: 1 });
  assert.deepEqual(pistolPlacement(1, [-16, 2, 3]), { offset: [-16, 2, 3], mirrorX: -1 });
});

test('the Corvos reload one gun after the other, the left one first: each takes half of the time for its whole exchange', () => {
  const timing = weaponDef(WEAPON.CORVOS).reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const half = (timing.outTicks + timing.inTicks + timing.boltTicks) / 2;
  assert.equal(pairCursor(timing, 0, 1)?.phase, 'out', 'the left gun starts at once');
  assert.equal(pairCursor(timing, 0, 0), null, 'the right one waits at rest');
  assert.equal(pairCursor(timing, half - 1, 1)?.phase, 'bolt', 'the left gun closes its slide in its own half');
  assert.deepEqual(pairCursor(timing, half + 1, 1), { phase: 'bolt', t: 1, shell: 0 }, 'the left gun is done and closed');
  assert.equal(pairCursor(timing, half + 1, 0)?.phase, 'out', 'the right one starts when the left is done');
  assert.equal(pairCursor(timing, 2 * half - 1, 0)?.phase, 'bolt');
  assert.equal(pairCursor(timing, reloadTotalTicks(timing, 0), 0), null, 'the reload is over');
});

test('Corvos alone specify two pistols with independent rigs in each skin', () => {
  for (const def of WEAPONS) {
    const spec = renderSpec(def.id);
    if (def.id !== WEAPON.CORVOS) {
      assert.equal(Object.hasOwn(spec, 'dual'), false, def.key);
      assert.equal(buildWeapon(def.id).pistols, undefined, def.key);
      continue;
    }
    for (const skin of ['standard', 'carrapeta', 'toy'] as const) {
      const model = buildWeapon(def.id, 0, skin);
      assert.ok(spec.dual && model.pistols);
      const [right, left] = model.pistols;
      assert.deepEqual(model.group.children, [right.group, left.group]);
      assert.deepEqual(left.group.position.toArray(), spec.dual.leftOffset);
      assert.equal(left.group.scale.x, -1);
      assert.notEqual(right.rig.muzzle, left.rig.muzzle);
      assert.notEqual(right.rig.magazine, left.rig.magazine);
      assert.notEqual(right.rig.bolt, left.rig.bolt);
    }
  }
  assert.equal(buildWeaponIconModel(WEAPON.CORVOS).model.pistols, undefined);
});

test('each Corvo has its own reload sounds, in its own half of the reload', () => {
  const def = weaponDef(WEAPON.CORVOS);
  const timing = def.reloadTiming;
  assert.ok(timing?.kind === 'magazine');
  const total = reloadTotalTicks(timing, def.mag);
  const cues = pairCues(timing);
  assert.deepEqual(cues.map((c) => c.cue), ['out', 'in', 'bolt', 'out', 'in', 'bolt']);
  for (const { tick, cue } of cues.slice(0, 3)) assert.equal(pairCursor(timing, tick, 1)?.phase, cue);
  for (const { tick, cue } of cues.slice(3)) assert.equal(pairCursor(timing, tick, 0)?.phase, cue);
  const playback = new ReloadPlayback();
  playback.begin(def, def.mag, 0);
  assert.equal(playback.due(total).length, 6);
});

test('the magazine that falls to the floor comes from the Corvo being loaded', () => {
  const def = weaponDef(WEAPON.CORVOS);
  const timing = def.reloadTiming;
  assert.ok(timing);
  const outs = pairCues(timing).filter((c) => c.cue === 'out').map((c) => pistolLoading(c.tick / reloadTotalTicks(timing, def.mag)));
  assert.deepEqual(outs, [1, 0]);
});
