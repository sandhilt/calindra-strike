import { DEG, RF_SHIELD, RF_SHIELD_UP, SNAPSHOT_EVERY_TICKS, WEAPON, giveWeapon, type GameEvent, type GameMode, type ServerMsg, type WeaponId } from '@calindra-strike/shared';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { Game, type GameOptions, type ServerPlayer, type ZpcOptions } from '../src/game.ts';

const OPEN: ZpcOptions = { enabled: true, start: 800, cap: 16000, buyWindowMs: 30_000, balanceStepMs: 5000 };

function setup(mode: GameMode = 'ffa', options: Partial<GameOptions> = {}) {
  const game = new Game({ maxPlayers: 16, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: mode, random: () => 0.4, ...options });
  const players: ServerPlayer[] = [];
  for (let i = 0; i < 3; i++) {
    const p = game.join('P' + i, 0, WEAPON.RIFLE, () => {});
    assert.notEqual(typeof p, 'string');
    players.push(p as ServerPlayer);
  }
  return { game, players };
}

/** Puts a player on the floor of the test point, standing still and unprotected. */
function place(game: Game, p: ServerPlayer, x: number, z: number, yaw: number): void {
  const y = game.map.dropHeight + 100;
  Object.assign(p.state, { x, y, z, yaw, dropping: false, protect: 0, armor: 0 });
  p.state.health = 100;
}

/** Fires one shot from (ox, oy, oz) along `dirs` and returns the events it emitted. */
function fire(game: Game, shooter: ServerPlayer, weapon: WeaponId, origin: [number, number, number], dirs: number[], interp = game.now()): GameEvent[] {
  const globals = game['globalEvents'] as { ev: GameEvent }[];
  globals.length = 0;
  const [ox, oy, oz] = origin;
  game['handleShot'](shooter, { weapon, heavy: false, ox, oy, oz, dirs, tick: game.tick }, interp);
  return globals.map(({ ev }) => ev);
}

const blocks = (events: GameEvent[]) => events.filter((e) => e.k === 'block');
/** A hit is reported to its victim and attacker, not as a global event. */
const hitsOn = (p: ServerPlayer) => p.events.filter((e) => e.k === 'hit').length;

/** The shooter stands 100 units in front of the holder, who faces it (yaw 0 faces -z). */
function frontalPair(game: Game, shooter: ServerPlayer, holder: ServerPlayer) {
  const y = game.map.dropHeight + 100;
  place(game, shooter, 0, -100, 0);
  place(game, holder, 0, 0, 0);
  giveWeapon(holder.state, WEAPON.SHIELD);
  return { y, origin: [0, y + 40, -100] as [number, number, number], toHolder: [0, 0, 1] };
}

it('stops a frontal bullet: no damage, one block event for the holder', () => {
  const { game, players: [shooter, holder] } = setup();
  const { origin, toHolder } = frontalPair(game, shooter, holder);
  const events = fire(game, shooter, WEAPON.RIFLE, origin as [number, number, number], toHolder);
  assert.equal(holder.state.health, 100);
  assert.equal(hitsOn(holder), 0);
  assert.deepEqual(blocks(events), [{ k: 'block', id: holder.id, by: shooter.id, w: WEAPON.RIFLE }]);
});

it('lets a bullet from behind hurt the holder', () => {
  const { game, players: [shooter, holder] } = setup();
  const { origin } = frontalPair(game, shooter, holder);
  place(game, shooter, 0, 100, 0);
  const events = fire(game, shooter, WEAPON.RIFLE, [0, origin[1], 100], [0, 0, -1]);
  assert.ok(holder.state.health < 100);
  assert.equal(hitsOn(holder), 1);
  assert.deepEqual(blocks(events), []);
});

it('lets a shot to the legs hurt the frontal holder', () => {
  const { game, players: [shooter, holder] } = setup();
  const y = game.map.dropHeight + 100;
  frontalPair(game, shooter, holder);
  const events = fire(game, shooter, WEAPON.RIFLE, [0, y + 10, -100], [0, 0, 1]);
  assert.ok(holder.state.health < 100);
  assert.deepEqual(blocks(events), []);
});

for (const { label, height, angle } of [
  { label: 'frontal leg shot', height: 10, angle: 0 },
  { label: 'shot from 75 degrees', height: 40, angle: 75 },
]) {
  it(`uses the rewound shield pose for a ${label}`, () => {
    for (const raised of [true, false]) {
      const { game, players: [shooter, holder] } = setup();
      const { y } = frontalPair(game, shooter, holder);
      const x = Math.sin(angle * DEG);
      const z = -Math.cos(angle * DEG);
      place(game, shooter, 100 * x, 100 * z, 0);
      holder.state.weapon = WEAPON.PISTOL;
      holder.state.shieldUp = raised;
      game.tick = 1;
      game['recordHistory']();
      const interp = game.now();
      holder.state.shieldUp = !raised;
      game.tick = 4;
      game['recordHistory']();

      const events = fire(game, shooter, WEAPON.RIFLE, [100 * x, y + height, 100 * z], [-x, 0, -z], interp);
      assert.equal(blocks(events).length, Number(raised));
      assert.equal(holder.state.health === 100, raised);
    }
  });
}

it('blocks only the pellets that reach the frontal holder in a blast', () => {
  const { game, players: [shooter, holder, other] } = setup();
  const { origin, toHolder } = frontalPair(game, shooter, holder);
  place(game, other, 200, 0, 0);
  const len = Math.hypot(200, 100);
  const toOther = [200 / len, 0, 100 / len];
  const events = fire(game, shooter, WEAPON.SHOTGUN, origin as [number, number, number], [...toHolder, ...toOther]);
  assert.equal(holder.state.health, 100, 'the frontal pellet stopped');
  assert.ok(other.state.health < 100, 'the pellet to the side hurt the bystander');
  assert.deepEqual(blocks(events), [{ k: 'block', id: holder.id, by: shooter.id, w: WEAPON.SHOTGUN }]);
});

it('does not stop an explosion', () => {
  const { game, players: [shooter, holder] } = setup();
  const { origin, toHolder } = frontalPair(game, shooter, holder);
  holder.state.shieldUp = true;
  const events = fire(game, shooter, WEAPON.MGL, origin as [number, number, number], toHolder);
  assert.ok(holder.state.health < 100, 'the blast reached the holder');
  assert.equal(events.some((e) => e.k === 'blast'), true);
  assert.deepEqual(blocks(events), []);
});

it('keeps friendly fire as it was: a teammate is not a target unless friendly fire is on', () => {
  const off = setup('tdm');
  const teammate = off.players[0];
  const holderOff = off.players[1];
  holderOff.team = teammate.team;
  const { origin, toHolder } = frontalPair(off.game, teammate, holderOff);
  assert.deepEqual(blocks(fire(off.game, teammate, WEAPON.RIFLE, origin as [number, number, number], toHolder)), []);

  const on = setup('tdm', { friendlyFire: true });
  const mate = on.players[0];
  const holderOn = on.players[1];
  holderOn.team = mate.team;
  const frontal = frontalPair(on.game, mate, holderOn);
  const events = fire(on.game, mate, WEAPON.RIFLE, frontal.origin as [number, number, number], frontal.toHolder);
  assert.deepEqual(blocks(events), [{ k: 'block', id: holderOn.id, by: mate.id, w: WEAPON.RIFLE }]);
});

it('a player without the shield dies to a frontal shot as before', () => {
  const { game, players: [shooter, holder] } = setup();
  const { origin, toHolder } = frontalPair(game, shooter, holder);
  giveWeapon(holder.state, WEAPON.RIFLE);
  holder.state.health = 1;
  const events = fire(game, shooter, WEAPON.RIFLE, origin as [number, number, number], toHolder);
  assert.equal(holder.alive, false);
  assert.equal(events.some((e) => e.k === 'kill' && e.to === holder.id), true);
  assert.deepEqual(blocks(events), []);
});

it('sells the shield in an economy match, in the primary slot, with no golden offer', () => {
  const { game, players: [p] } = setup('ctf', { zpc: OPEN });
  p.state.dropping = false;
  p.wallet = 16000;
  game.buy(p, WEAPON.SHIELD, true);
  assert.deepEqual(p.events.at(-1), { k: 'buy', w: WEAPON.SHIELD, ok: 0, why: 'not-for-sale' });
  assert.equal(p.state.primary, WEAPON.RIFLE);
  game.buy(p, WEAPON.SHIELD);
  assert.deepEqual(p.events.at(-1), { k: 'buy', w: WEAPON.SHIELD, ok: 1 });
  assert.equal(p.state.primary, WEAPON.SHIELD);
  assert.equal(p.state.weapon, WEAPON.SHIELD);
});

it('marks the carrier on the wire whatever gun is in hand, so everyone sees the shield pose', () => {
  const messages: ServerMsg[] = [];
  const game = new Game({ maxPlayers: 16, matchMs: 120_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'ffa', random: () => 0.4 });
  const carrier = game.join('A', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
  const watcher = game.join('B', 0, WEAPON.RIFLE, (data) => messages.push(JSON.parse(data))) as ServerPlayer;
  carrier.state.dropping = false;
  watcher.state.dropping = false;
  const flags = () => {
    for (let i = 0; i < SNAPSHOT_EVERY_TICKS; i++) game.update();
    const snap = messages.findLast((m) => m.t === 'snap');
    assert.ok(snap?.t === 'snap');
    return snap.ps.find((row) => row[0] === carrier.id)?.[6] ?? 0;
  };
  assert.equal(flags() & RF_SHIELD, 0, 'no shield, no flag');
  giveWeapon(carrier.state, WEAPON.SHIELD);
  assert.equal(flags() & RF_SHIELD, RF_SHIELD, 'the shield in hand');
  carrier.state.weapon = carrier.state.secondary;
  assert.equal(flags() & RF_SHIELD, RF_SHIELD, 'the pistol in hand, the shield still carried');
  assert.equal(flags() & RF_SHIELD_UP, 0);
  carrier.state.shieldUp = true;
  assert.equal(flags() & RF_SHIELD_UP, RF_SHIELD_UP);
});
