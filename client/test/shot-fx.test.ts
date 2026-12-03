import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, weaponDef } from '@calindra-strike/shared';
import { BURST_ROUND_GAP_MS, SUPPRESSED_TRACER, TRACER } from '../src/game/render/fx-tuning.ts';
import { Vector3 } from 'three';
import { remoteShotOrigin, ShotFx } from '../src/game/render/shot-fx.ts';
import { renderSpec } from '../src/game/render/weapon-render-spec.ts';

test('burst presentation emits one round immediately and the rest at fixed offsets', () => {
  const fx = new ShotFx();
  const rounds: number[][] = [];
  fx.play(weaponDef(WEAPON.SKULD), 9, 100, (start, end) => rounds.push([start, end]));
  fx.update(100 + BURST_ROUND_GAP_MS - 1);
  assert.deepEqual(rounds, [[0, 3]]);
  fx.update(100 + BURST_ROUND_GAP_MS);
  assert.deepEqual(rounds, [[0, 3], [3, 6]]);
  fx.update(100 + BURST_ROUND_GAP_MS * 2);
  assert.deepEqual(rounds, [[0, 3], [3, 6], [6, 9]]);
});

test('partial bursts only present the rounds fired and shotgun pellets stay together', () => {
  const fx = new ShotFx();
  const rounds: number[][] = [];
  const record = (start: number, end: number) => rounds.push([start, end]);
  fx.play(weaponDef(WEAPON.FREYR), 3, 100, record);
  fx.play(weaponDef(WEAPON.FREYR), 6, 100, record);
  const pellets = weaponDef(WEAPON.SHOTGUN).pellets * 3;
  fx.play(weaponDef(WEAPON.SHOTGUN), pellets, 100, record);
  fx.update(500);
  assert.deepEqual(rounds, [[0, 3], [0, 3], [0, pellets], [3, 6]]);
  fx.play(weaponDef(WEAPON.FREYR), 9, 500, record);
  fx.clear();
  fx.update(1000);
  assert.equal(rounds.length, 5);
});

test('suppressed render specs keep casings but reduce flash, smoke, tracer and voice', () => {
  for (const [suppressed, comparison] of [[WEAPON.HEL, WEAPON.LOKI], [WEAPON.HEIMDALL, WEAPON.RIFLE]]) {
    assert.equal(weaponDef(suppressed).suppressed, true);
    const spec = renderSpec(suppressed);
    const normal = renderSpec(comparison);
    assert.ok(spec.casing);
    assert.equal(spec.smoke, null);
    assert.ok(normal.smoke);
    assert.equal(spec.tracer.standard.style, SUPPRESSED_TRACER);
    assert.ok(spec.tracer.standard.style.opacity < TRACER.opacity);
    assert.ok((spec.flashSize ?? 14) < (normal.flashSize ?? 14));
    assert.ok(spec.voice && normal.voice && spec.voice.gain < normal.voice.gain);
  }
});

test('the last Freyr burst round uses the shot origin after the remote equips a pistol', () => {
  const fx = new ShotFx();
  const weapon: number = WEAPON.FREYR;
  const avatar: { equippedWeapon: number; muzzleWorld(out: Vector3): Vector3 } = {
    equippedWeapon: weapon,
    muzzleWorld: (out: Vector3) => out.set(4, 5, 6),
  };
  const out = new Vector3();
  const origins: number[][] = [];
  const round = () => origins.push(remoteShotOrigin(out.set(1, 2, 3), weapon, avatar).toArray());
  fx.play(weaponDef(weapon), 9, 0, round);
  fx.update(BURST_ROUND_GAP_MS);
  avatar.equippedWeapon = WEAPON.PISTOL;
  fx.update(BURST_ROUND_GAP_MS * 2);
  assert.deepEqual(origins, [[4, 5, 6], [4, 5, 6], [1, 2, 3]]);
  assert.deepEqual(remoteShotOrigin(out.set(1, 2, 3), weapon, undefined).toArray(), [1, 2, 3]);
});
