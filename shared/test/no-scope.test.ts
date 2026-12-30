import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, CollisionWorld, MapBuilder, NO_JAMS, WEAPON, WEAPONS, applyCmd, createPlayerState, getMaps, giveWeapon, spawnState, weaponDef,
  type PlayerState, type ShotInfo, type WeaponId,
} from '../src/index.ts';

function setup(weapon: WeaponId) {
  const b = new MapBuilder();
  b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  const world = new CollisionWorld({ ...getMaps()[0], boxes: b.boxes });
  const s: PlayerState = createPlayerState();
  let seq = 0;
  /** Holds the buttons for n commands and returns the shots fired. */
  const hold = (buttons: number, n = 1): ShotInfo[] => {
    const shots: ShotInfo[] = [];
    for (let i = 0; i < n; i++) {
      const shot = applyCmd(world, s, { seq: seq++, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 9, NO_JAMS);
      if (shot) shots.push(shot);
    }
    return shots;
  };
  spawnState(s, 0, 0.1, 0, 0, WEAPON.RIFLE);
  s.dropping = false;
  hold(0, 10);
  giveWeapon(s, weapon);
  hold(0, weaponDef(weapon).deployTicks + 2);
  return { s, hold };
}

const snipers = WEAPONS.filter((def) => def.category === 'sniper');

describe('no-scope shots', () => {
  it('marks a shot from every sniper rifle fired without the scope, and none fired through it', () => {
    assert.ok(snipers.length > 0);
    for (const def of snipers) {
      const hip = setup(def.id);
      assert.deepEqual(hip.hold(BTN.ATTACK).map((shot) => shot.noScope), [true], def.name);
      const scoped = setup(def.id);
      scoped.hold(BTN.ATTACK2);
      scoped.hold(0);
      assert.deepEqual(scoped.hold(BTN.ATTACK).map((shot) => shot.noScope), [undefined], def.name);
    }
  });

  it('does not mark the next Mjölnir shot taken as the scope comes back after the bolt', () => {
    const { s, hold } = setup(WEAPON.SNIPER);
    hold(BTN.ATTACK2);
    hold(0);
    hold(BTN.ATTACK);
    assert.equal(s.zoom, 0, 'the scope drops with the shot');
    while (s.tick < s.nextFire - 1) hold(0);
    const shots = [...hold(BTN.ATTACK), ...hold(0), ...hold(BTN.ATTACK)];
    assert.deepEqual(shots.map((shot) => shot.noScope), [undefined]);
  });

  it('leaves out the other guns, a scoped rifle at the hip included', () => {
    for (const weapon of [WEAPON.RIFLE, WEAPON.SHOTGUN, WEAPONS.find((def) => def.key === 'vidar')!.id]) {
      const shots = setup(weapon).hold(BTN.ATTACK);
      assert.equal(shots.length, 1);
      assert.equal(shots[0].noScope, undefined);
    }
  });
});
