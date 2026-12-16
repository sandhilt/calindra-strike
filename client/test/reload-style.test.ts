import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, reloadCursor, type WeaponDef, type WeaponId } from '@calindra-strike/shared';
import { RELOAD_STYLES, type ReloadStyleId } from '../src/game/render/reload-style.ts';
import { type ReloadPose, reloadMechanism, reloadPose, seatingWindow } from '../src/game/render/reload-anim.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

const reloads = (def: WeaponDef): boolean => def.reloadTiming !== null;

/** The reloadable guns of each category, which is where two guns look alike enough to be confused. */
function byCategory(): Map<string, WeaponDef[]> {
  const groups = new Map<string, WeaponDef[]>();
  for (const def of WEAPONS.filter(reloads)) groups.set(def.category, [...groups.get(def.category) ?? [], def]);
  return groups;
}

test('every reload style in the table is worn by a weapon, and every weapon names one', () => {
  const worn = new Set<ReloadStyleId>(WEAPONS.map((def) => renderSpec(def.id).reload));
  for (const id of Object.keys(RELOAD_STYLES) as ReloadStyleId[]) {
    assert.ok(worn.has(id), `no weapon uses the ${id} reload style`);
  }
  for (const def of WEAPONS) {
    assert.ok(renderSpec(def.id).reload in RELOAD_STYLES, `${def.tag} names a style that is not in the table`);
  }
});

test('a weapon that never reloads shows no reload, and one that does shows the mechanism its timing asks for', () => {
  for (const def of WEAPONS) {
    const mechanism = reloadMechanism(def.id);
    if (!reloads(def)) {
      assert.equal(mechanism.kind, 'none', `${def.tag} never reloads`);
      continue;
    }
    const expected = def.reloadTiming?.kind === 'shells' ? ['shells'] : ['magazine', 'belt', 'drum'];
    assert.ok(expected.includes(mechanism.kind), `${def.tag}: a ${def.reloadTiming?.kind} reload cannot be a ${mechanism.kind}`);
  }
});

test('no two guns of a category reload the same way, so the mechanism says which gun is in hand', () => {
  for (const [category, guns] of byCategory()) {
    const seen = new Map<ReloadStyleId, string>();
    for (const def of guns) {
      const style = renderSpec(def.id).reload;
      const twin = seen.get(style);
      assert.equal(twin, undefined, `${category}: ${def.tag} and ${twin} both reload as ${style}`);
      seen.set(style, def.tag);
    }
  }
});

/** The channels a player reads, each brought to roughly 0..1 so one difference weighs like another. */
const READ_CHANNELS: Readonly<Record<string, (pose: ReloadPose) => number>> = {
  tilt: (p) => p.tilt,
  dip: (p) => p.dip,
  magDrop: (p) => p.magDrop,
  magPitch: (p) => p.magPitch,
  spareLift: (p) => p.spareLift,
  sparePitch: (p) => p.sparePitch,
  spareSide: (p) => p.spareSide / 8,
  spareForward: (p) => p.spareForward / 8,
  boltPull: (p) => p.boltPull,
  boltLift: (p) => p.boltLift,
  boltHand: (p) => p.boltHand,
  supportBolt: (p) => p.supportBolt,
  hand: (p) => p.hand,
  cover: (p) => p.cover,
};

/** How far apart two guns of a category must read at some moment of their reloads (tuning value, a third of a channel). */
const TELL_APART = 0.33;

function samples(weapon: WeaponId): ReloadPose[] {
  const def = WEAPONS[weapon];
  const timing = def.reloadTiming;
  if (!timing) return [];
  const shells = timing.kind === 'shells' ? def.mag : 0;
  // Sampled by share of the reload, not by tick, so guns with different reload times are compared at the same moment.
  return Array.from({ length: 40 }, (_, i) => {
    const total = timing.kind === 'magazine'
      ? timing.outTicks + timing.inTicks + timing.boltTicks
      : timing.startTicks + shells * timing.shellTicks + timing.pumpTicks;
    return reloadPose(reloadCursor(timing, total * i / 40, shells), def.id, shells);
  });
}

test('two guns of a category look different while they reload, not only in the table', () => {
  for (const [category, guns] of byCategory()) {
    const list = guns;
    for (let a = 0; a < list.length; a++) {
      for (let b = a + 1; b < list.length; b++) {
        const left = samples(list[a].id);
        const right = samples(list[b].id);
        let apart = 0;
        let channel = '';
        for (let i = 0; i < left.length; i++) {
          for (const [name, read] of Object.entries(READ_CHANNELS)) {
            const gap = Math.abs(read(left[i]) - read(right[i]));
            if (gap > apart) [apart, channel] = [gap, name];
          }
        }
        assert.ok(apart >= TELL_APART,
          `${category}: ${list[a].tag} and ${list[b].tag} reload alike (closest they get apart is ${apart.toFixed(2)} of ${channel})`);
      }
    }
  }
});

test('every seating tap ends inside the in phase, so the clack is never cut off by the bolt phase', () => {
  for (const def of WEAPONS) {
    const mechanism = reloadMechanism(def.id);
    if (mechanism.kind !== 'magazine') continue;
    const [from, to] = seatingWindow(mechanism);
    assert.ok(from > 0, `${def.tag}: the slap starts ${(-from).toFixed(2)} of the phase before the phase does`);
    assert.ok(to <= 1, `${def.tag}: the last of its ${mechanism.seatTaps} taps runs ${(to - 1).toFixed(2)} past the phase`);
  }
});

test('the seating kick is spent before the bolt phase opens, on every gun', () => {
  // Tuning value: a kick this small moves the gun by a fraction of a unit, so it reads as settled, not as a snap.
  const SPENT = 0.02;
  for (const def of WEAPONS) {
    const timing = def.reloadTiming;
    if (timing?.kind !== 'magazine' || reloadMechanism(def.id).kind !== 'magazine') continue;
    const ending = reloadPose({ phase: 'in', t: 1, shell: 0 }, def.id).seatKick;
    const opening = reloadPose({ phase: 'bolt', t: 0, shell: 0 }, def.id).seatKick;
    assert.equal(opening, 0, `${def.tag}: the bolt phase starts with a kick already on the gun`);
    assert.ok(ending <= SPENT, `${def.tag}: the kick is still ${ending.toFixed(2)} when the in phase hands over`);
  }
});
