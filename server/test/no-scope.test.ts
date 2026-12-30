import { BTN, CollisionWorld, type GameEvent, type GameMode, MapBuilder, WEAPON, type WeaponId, getMaps, giveWeapon } from '@calindra-strike/shared';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Game, type ServerPlayer } from '../src/game.ts';

function flatWorld(): CollisionWorld {
  const b = new MapBuilder();
  b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  return new CollisionWorld({ ...getMaps()[0], boxes: b.boxes });
}

/** One shot at a target right in front, after the given button presses. Returns the kill event the match was sent. */
function killWith(weapon: WeaponId, before: number[] = [], { mode = 'ffa' as GameMode, sameTeam = false } = {}) {
  const game = new Game({ maxPlayers: 8, matchMs: 60_000, podiumMs: 5_000, warmupMinPlayers: 2, modes: mode, friendlyFire: sameTeam, random: () => 0.5 });
  const box: { t: string; e: GameEvent[] }[] = [];
  const join = (name: string) => {
    const p = game.join(name, 0, WEAPON.RIFLE, (d) => { if (name === 'Shooter') box.push(JSON.parse(d)); });
    assert.ok(typeof p !== 'string');
    return p;
  };
  const shooter = join('Shooter');
  const target = join('Target');
  if (sameTeam) target.team = shooter.team;
  game.world = flatWorld();
  const place = (p: ServerPlayer, z: number) =>
    Object.assign(p.state, { x: 0, y: 0.05, z, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0 });
  place(shooter, 80);
  place(target, 0);
  target.state.health = 1;
  target.state.armor = 0;
  giveWeapon(shooter.state, weapon);
  shooter.state.deploy = 0;
  for (let i = 0; i < 5; i++) game.update();
  let seq = 1;
  for (const buttons of [...before, BTN.ATTACK]) {
    game.input(shooter, [{ seq: seq++, buttons, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
    game.update();
  }
  const kill = box.filter((m) => m.t === 'ev').flatMap((m) => m.e).find((e) => e.k === 'kill');
  assert.ok(kill?.k === 'kill', 'the shot killed');
  return kill;
}

describe('no-scope kills', () => {
  it('marks a Mjölnir kill without the scope', () => {
    assert.equal(killWith(WEAPON.SNIPER).ns, 1);
  });

  it('does not mark one through the scope, though the scope drops as it fires', () => {
    assert.equal('ns' in killWith(WEAPON.SNIPER, [BTN.ATTACK2, 0]), false);
  });

  it('does not mark a rifle kill', () => {
    assert.equal('ns' in killWith(WEAPON.RIFLE), false);
  });

  it('does not mark a teamkill', () => {
    assert.equal('ns' in killWith(WEAPON.SNIPER, [], { mode: 'tdm', sameTeam: true }), false);
  });
});
