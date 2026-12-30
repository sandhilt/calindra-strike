import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, HELICOPTER_CALL_TICKS, HELICOPTER_LANDING_TICKS, HELICOPTER_LAST_CALL_TICKS, SNAPSHOT_EVERY_TICKS, SURVIVOR_TEAM, WEAPON, ZOMBIE_TEAM,
  TURRET_ARM_TICKS, armAllTurrets, becomeZombie, getMaps, initialTurretsState, readEscape, type BaseEscape, type GameEvent, type MapDef, type ServerMsg, type Vec3,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

type Snap = Extract<ServerMsg, { t: 'snap' }>;
const baseMap = getMaps().find((m) => m.id === 'base') as MapDef;
const rescue = baseMap.rescue as BaseEscape;

/** A round on the base with one survivor and one zombie, past its calm. */
function outbreak() {
  const game = new Game({ maxPlayers: 12, matchMs: 900_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['base', 'servidores'], random: seededRandom(4) });
  const inbox: ServerMsg[] = [];
  const join = (name: string, send: (data: string) => void): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, send);
    assert.ok(typeof p !== 'string');
    return p;
  };
  const survivor = join('S', (data) => inbox.push(JSON.parse(data)));
  const zombieInbox: ServerMsg[] = [];
  const zombie = join('Z', (data) => zombieInbox.push(JSON.parse(data)));
  const run = (n: number): void => { for (let i = 0; i < n; i++) game.update(); };
  run(1);
  zombie.team = ZOMBIE_TEAM;
  becomeZombie(zombie.state);
  game['startOutbreak']();
  const events = (): GameEvent[] => inbox.flatMap((m) => (m.t === 'ev' ? m.e : []));
  const view = () => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.findLast((m): m is Snap => m.t === 'snap');
    assert.ok(last?.es, 'the escape is in the snapshot');
    return readEscape(last.es, rescue);
  };
  const press = (p: ServerPlayer): void => {
    game.input(p, [{ seq: p.lastSeq + 1, buttons: BTN.USE, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
    run(1);
    game.input(p, [{ seq: p.lastSeq + 1, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
    run(1);
  };
  return { game, survivor, zombie, inbox, zombieInbox, run, events, view, press };
}

function stand(p: ServerPlayer, at: Vec3): void {
  Object.assign(p.state, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, dropping: false, protect: 0 });
}

/** Raises Code Red at the first post and waits for the helicopter to stand on its pad. */
function landHelicopter(round: ReturnType<typeof outbreak>): void {
  stand(round.survivor, rescue.codeRedPosts[0]);
  round.press(round.survivor);
  stand(round.survivor, { ...rescue.helicopterPad, x: rescue.helicopterPad.x + 130 });
  round.run(HELICOPTER_CALL_TICKS + HELICOPTER_LANDING_TICKS + 4);
}

describe('the escape by helicopter in a match', () => {
  it('Code Red calls the helicopter, arms the turrets and the parked helicopter blocks the way', () => {
    const round = outbreak();
    const { x, y, z } = rescue.helicopterPad;
    assert.equal(round.game['world'].hullOverlaps(x, y + 2, z, 72), false, 'the pad starts empty');
    landHelicopter(round);
    assert.ok(round.events().some((e) => e.k === 'code-red'));
    assert.ok(round.events().some((e) => e.k === 'heli-landed'), 'it lands');
    const view = round.view();
    assert.equal(view.helicopter.phase, 'ok');
    assert.ok(view.consoles.east.armed && view.consoles.west.armed);
    assert.equal(round.game['world'].hullOverlaps(x, y + 2, z, 72), true, 'the helicopter is solid');
  });

  for (const exit of ['last player leaves', 'match ends', 'map changes'] as const) {
    it('resets the Base directors and collision when the ' + exit, () => {
      const round = outbreak();
      landHelicopter(round);
      const { game, survivor, zombie } = round;
      const { x, y, z } = rescue.helicopterPad;
      const world = game['world'];
      const [base, escape, hazard, rewards] = [game['base'], game['escape'], game['hazard'], game['rewards']];
      assert.ok(base && escape && hazard && rewards);
      assert.ok(world.hullOverlaps(x, y + 2, z, 72));
      base.startBlackout();
      hazard.use({ ...baseMap.hazards!.valve.at, id: survivor.id, zombie: false });
      assert.ok(hazard.snapshot().f);
      const locker = baseMap.rewards!.lockers.find((candidate) => candidate.barracks)!;
      rewards.use({ ...locker.at, id: survivor.id, zombie: false, alive: true, onFoot: true, awake: true, ill: false, pistolOnly: true });
      assert.ok(rewards.snapshot().l);
      if (exit === 'last player leaves') {
        game.leave(survivor.id);
        game.leave(zombie.id);
        assert.equal(game.phase, 'warmup');
      } else if (exit === 'match ends') {
        game['endMatch']();
        assert.equal(game.phase, 'podium');
      } else {
        game['endMatch']();
        const servers = getMaps().findIndex((map) => map.id === 'servidores');
        game['voteWinner'] = () => ({ map: servers, mode: 'zumbi' });
        game['nextMap']();
        assert.equal(game['map'].id, 'servidores');
      }
      assert.equal(world.hullOverlaps(x, y + 2, z, 72), false);
      assert.equal(world.barriers, base.barrierStates);
      assert.equal(world.liftTrips, base.liftTrips);
      assert.equal(base.powered, true);
      assert.equal(escape.state.helicopter.phase, 'gone');
      assert.deepEqual(hazard.snapshot(), {});
      assert.equal(rewards.snapshot().l, undefined);
    });
  }

  it('a turret kills a zombie in the open, and nobody gets the kill', () => {
    const round = outbreak();
    landHelicopter(round);
    const { game, zombie, survivor } = round;
    zombie.state.health = 300;
    for (let i = 0; i < 60 * 20 && zombie.alive; i++) {
      stand(zombie, { ...rescue.turrets[1], y: 0, z: rescue.turrets[1].z - 500 });
      game.update();
    }
    assert.equal(zombie.alive, false, 'the turrets bring it down');
    const kill = round.events().findLast((e) => e.k === 'kill');
    assert.ok(kill?.k === 'kill');
    assert.deepEqual([kill.by, kill.to, kill.env], [zombie.id, zombie.id, 'turret']);
    assert.equal(survivor.kills, 0);
    assert.equal(zombie.kills, 0);
  });

  it('standing on the pad does not win: the round ends when the helicopter takes off with somebody', () => {
    const round = outbreak();
    const { game, survivor } = round;
    game['zombieObjective'] = { phase: 'escape' };
    stand(survivor, { ...rescue.helicopterPad, x: rescue.helicopterPad.x + 130 });
    round.run(30);
    assert.equal(game['elimination'].kind, 'playing', 'the pad alone is not the way out');

    landHelicopter(round);
    const director = game['escape'];
    assert.ok(director);
    const { state } = director;
    director['st'] = {
      ...state,
      supplies: { ...state.supplies, percent: 100 },
      civilians: { ...state.civilians, civilians: state.civilians.civilians.map((c) => ({ ...c, status: 'aboard' })) },
    };
    round.press(survivor);
    assert.ok(round.events().some((e) => e.k === 'last-call'));
    round.run(HELICOPTER_LAST_CALL_TICKS + 2);
    const escaped = round.events().find((e) => e.k === 'escape');
    assert.deepEqual(escaped, { k: 'escape', ids: [survivor.id] });
    assert.deepEqual([game['elimination'].kind, 'winner' in game['elimination'] && game['elimination'].winner], ['pause', SURVIVOR_TEAM]);
  });
});

describe('the console radar', () => {
  it('reaches a living human at a console only while a turret is on, and never a zombie', () => {
    const round = outbreak();
    const latest = (inbox: ServerMsg[]): Snap => inbox.findLast((m): m is Snap => m.t === 'snap')!;
    stand(round.survivor, rescue.consoles[0]!);
    round.run(SNAPSHOT_EVERY_TICKS);
    assert.equal(latest(round.inbox).tr, undefined, 'absent while the turrets are off');

    // A zombie on open ground in the reach and arc of the east-1 turret, which the turrets then arm.
    stand(round.zombie, { x: 1159, y: 0, z: -1039 });
    const escape = round.game['escape']!;
    escape['st'] = { ...escape['st'], turrets: armAllTurrets(escape['st'].turrets).state };
    round.run(TURRET_ARM_TICKS + SNAPSHOT_EVERY_TICKS);
    round.run(SNAPSHOT_EVERY_TICKS);
    assert.deepEqual(latest(round.inbox).tr, [[1159, -1039]]);
    assert.equal(latest(round.zombieInbox).tr, undefined, 'a zombie never gets the radar');

    escape['st'] = { ...escape['st'], turrets: initialTurretsState(rescue.turrets) };
    round.run(SNAPSHOT_EVERY_TICKS);
    assert.equal(latest(round.inbox).tr, undefined, 'absent again once the turrets are off');
  });
});
