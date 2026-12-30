import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, SHORT_TIMING, SNAPSHOT_EVERY_TICKS, TICK_RATE, WEAPON, ZOMBIE_TEAM, barrierBlocks, becomeZombie, getMaps, packState, PACKED_STATE_LEN,
  clawInfection, HEALTHY, hazardChoice, readHazards, type BaseHazards, type GameEvent, type MapDef, type ServerMsg, type Vec3,
} from '@calindra-strike/shared';
import { Game, type ServerPlayer } from '../src/game.ts';
import { seededRandom } from './helpers.ts';

type Snap = Extract<ServerMsg, { t: 'snap' }>;
const baseMap = getMaps().find((m) => m.id === 'base') as MapDef;
const places = baseMap.hazards as BaseHazards;
const REACTOR = 0;

/** A round on the base with one survivor and one zombie, past its calm. */
function outbreak(awake = true) {
  const game = new Game({ maxPlayers: 12, matchMs: 900_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['base'], random: seededRandom(4) });
  const inbox: ServerMsg[] = [];
  const join = (name: string, send: (data: string) => void): ServerPlayer => {
    const p = game.join(name, 0, WEAPON.RIFLE, send);
    assert.ok(typeof p !== 'string');
    return p;
  };
  const survivor = join('S', (data) => inbox.push(JSON.parse(data)));
  const zombie = join('Z', () => {});
  const run = (n: number): void => { for (let i = 0; i < n; i++) game.update(); };
  run(1);
  if (awake) {
    zombie.team = ZOMBIE_TEAM;
    becomeZombie(zombie.state);
    game['startOutbreak']();
  }
  const hazard = game['hazard'];
  assert.ok(hazard);
  const hold = (p: ServerPlayer, at: Vec3, ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      stand(p, at);
      run(1);
    }
  };
  const press = (p: ServerPlayer, buttons: number, yaw = 0, pitch = 0): void => {
    game.input(p, [{ seq: p.lastSeq + 1, buttons, yaw, pitch, weapon: 0, interp: game.now() }]);
    run(1);
    game.input(p, [{ seq: p.lastSeq + 1, buttons: 0, yaw, pitch, weapon: 0, interp: game.now() }]);
    run(1);
  };
  const events = (): GameEvent[] => inbox.flatMap((m) => (m.t === 'ev' ? m.e : []));
  const view = () => {
    run(SNAPSHOT_EVERY_TICKS);
    const last = inbox.findLast((m): m is Snap => m.t === 'snap');
    assert.ok(last?.hz, 'the hazards are in the snapshot');
    return readHazards(last.hz, places);
  };
  return { game, hazard, survivor, zombie, run, hold, press, events, view };
}

function stand(p: ServerPlayer, at: Vec3): void {
  Object.assign(p.state, { x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, dropping: false, protect: 0 });
}

const middle = (box: { minX: number; maxX: number; minY: number; minZ: number; maxZ: number }): Vec3 =>
  ({ x: (box.minX + box.maxX) / 2, y: box.minY, z: (box.minZ + box.maxZ) / 2 });

describe('the hazards of the base in a match', () => {
  it('open radioactive rain raises survivor dose and exposed hail hits, while a roof stops both', () => {
    const { hazard, survivor } = outbreak();
    const body = { id: survivor.id, x: survivor.state.x, y: survivor.state.y, z: survivor.state.z, zombie: false, awake: true, onFoot: true, crouched: false, sheltered: false, healthy: true };
    const step = (roofed: boolean) => hazard.step({
      active: true, powered: true, storm: false, weatherRadiation: 0.5, weatherHail: 1, bodies: [body],
      roofed: () => roofed, solidAbove: () => false,
    });
    const exposed = step(false);
    assert.ok(exposed.harm.some((harm) => harm.target === survivor.id && harm.cause === 'hail' && harm.damage === 5));
    let hits = exposed.harm.filter((harm) => harm.target === survivor.id && harm.cause === 'hail').length;
    for (let tick = 1; tick < 4 * TICK_RATE; tick++) {
      const result = hazard.step({ active: true, powered: true, storm: false, weatherRadiation: 0.5, weatherHail: 1, bodies: [body], roofed: () => false, solidAbove: () => false });
      hits += result.harm.filter((harm) => harm.target === survivor.id && harm.cause === 'hail').length;
    }
    assert.ok(hits >= 4 && hits <= 8, `four seconds of hail produce hits at the preview's 0.55–1.25 second pace (${hits})`);
    const exposedDose = hazard['bodies'].get(survivor.id)?.dose ?? 0;
    assert.ok(exposedDose > 0, 'radioactive rain feeds the existing dose meter');
    const sheltered = step(true);
    assert.ok(!sheltered.harm.some((harm) => harm.target === survivor.id && harm.cause === 'hail'));
    assert.ok((hazard['bodies'].get(survivor.id)?.dose ?? 0) < exposedDose, 'the dose falls under the roof');
  });

  it('a shot at a fuse box seals its room, the fire hurts whoever stayed, and the room opens again', () => {
    const { game, survivor, run, events, view, hazard, hold } = outbreak();
    const box = places.breakers.findIndex((b) => b.room === REACTOR);
    const { at } = places.breakers[box];
    const inside = { x: at.x - 90, y: 0, z: at.z };
    stand(survivor, inside);
    run(2);
    // Aim at the box from the middle of the room: yaw 0 looks at -z, and -90 degrees looks at +x.
    stand(survivor, inside);
    game.input(survivor, [{ seq: survivor.lastSeq + 1, buttons: BTN.ATTACK, yaw: -Math.PI / 2, pitch: 0, weapon: 0, interp: game.now() }]);
    run(1);
    assert.equal(view().short.phase, 'warning', 'the bullet starts the short circuit');
    const ways = [1, 2, 3, 4];
    hold(survivor, inside, SHORT_TIMING.warnTicks + 2 * TICK_RATE);
    assert.equal(hazard['short'].phase, 'sealed');
    const base = game['base'];
    assert.ok(base);
    for (const i of ways) assert.ok(base.barrierStates[i].sealed && barrierBlocks(baseMap.barriers![i], base.barrierStates[i], game['tick']), `door ${i} is sealed shut`);
    hold(survivor, inside, 6 * TICK_RATE);
    assert.ok(events().some((e) => e.k === 'harm' && e.cause === 'fire'), 'the one inside is told what burns them');
    run(SHORT_TIMING.endTicks);
    assert.ok(ways.every((i) => !base.barrierStates[i].sealed), 'the doors work again');
  });

  it('cold water slows a person, and the pace reaches their own state', () => {
    const { survivor, hazard, hold } = outbreak();
    const zone = places.water.findIndex((z) => z.speed < 1 && z.rise > 60);
    const { box } = places.water[zone];
    hazard['flood'] = { level: 1, filling: true };
    hold(survivor, { ...middle(box), y: places.water[zone].floor }, 2);
    assert.ok(survivor.state.pace > 0 && survivor.state.pace < 1, `pace ${survivor.state.pace}`);
    const packed = packState(survivor.state);
    assert.equal(packed.length, PACKED_STATE_LEN);
    assert.ok(packed.includes(survivor.state.pace));
  });

  it('a frozen zombie does nothing until it thaws', () => {
    const { zombie, game, hazard, run } = outbreak();
    stand(zombie, { x: 0, y: 0, z: 1000 });
    run(1);
    hazard['bodies'].set(zombie.id, { id: zombie.id, dose: 0, cold: 0, air: 720, ice: 30, stun: 0, slow: 0 });
    run(1);
    const from = zombie.state.x;
    const walk = (n: number): void => {
      for (let i = 0; i < n; i++) {
        game.input(zombie, [{ seq: zombie.lastSeq + 1, buttons: BTN.RIGHT, yaw: 0, pitch: 0, weapon: 0, interp: game.now() }]);
        run(1);
      }
    };
    walk(15);
    assert.ok(Math.abs(zombie.state.x - from) < 0.5, 'it stays where it froze');
    walk(60);
    assert.ok(Math.abs(zombie.state.x - from) > 20, 'it walks once it thaws');
  });

  it('too much radiation makes a survivor cough, and nobody infected them', () => {
    const { game, survivor, events } = outbreak();
    game['obeyHazard']({ kind: 'contaminate', target: survivor.id });
    game.update();
    assert.equal(survivor.state.coughing, true);
    assert.equal(survivor.state.rooted, false, 'only the first ill is rooted');
    assert.deepEqual(events().findLast((e) => e.k === 'infection'), { k: 'infection', what: 'cough', id: survivor.id, by: null });
  });

  it('landed rubble blocks the passage and leaves with the last dig', () => {
    const { game, hazard, survivor, press, run } = outbreak();
    const at = middle(places.rubble[0]);
    const blocked = (): boolean => game['world'].hullOverlaps(at.x, at.y + 2, at.z, 40);
    assert.equal(blocked(), false);
    hazard['quake'] = { ...hazard['quake'], rubble: { site: 0, fallAge: 60, solid: true, digs: 0 } };
    run(1);
    assert.equal(blocked(), true);
    for (let i = 0; i < 20 && blocked(); i++) {
      stand(survivor, { x: places.rubble[0].minX - 24, y: -200, z: at.z });
      press(survivor, BTN.USE);
    }
    assert.equal(blocked(), false, 'digging opens it');
  });

  it('base harm cannot kill a fallen survivor or cancel their rise', () => {
    const { game, survivor, zombie, run, events } = outbreak();
    const other = game.join('O', 0, WEAPON.RIFLE, () => {});
    assert.ok(typeof other !== 'string');
    other.team = survivor.team;
    game['spawn'](other); // a second survivor keeps the round open until the rise
    const risesAtTick = game['tick'] + 10;
    game['infections'].set(survivor.id, { kind: 'fallen', by: zombie.id, risesAtTick });
    survivor.state.fallen = true;
    survivor.state.protect = 0;
    const hp = survivor.state.health;
    for (const cause of ['explosion', 'air', 'turret', 'cave-in'] as const) {
      game['hurtByBase'](survivor.id, Infinity, cause);
      assert.equal(survivor.alive, true, cause);
      assert.equal(survivor.state.health, hp, cause);
    }
    run(10);
    assert.equal(survivor.team, ZOMBIE_TEAM);
    assert.ok(events().some((e) => e.k === 'infection' && e.what === 'rise' && e.id === survivor.id));
  });

  it('a frozen zombie cannot claw or pry a grille, bite a civilian, or attack a survivor', () => {
    const { game, zombie, survivor, hazard, press, run } = outbreak();
    const base = game['base']!;
    const rescue = baseMap.rescue!;
    const grille = baseMap.barriers!.findIndex((door) => door.kind === 'grille');
    const door = baseMap.barriers![grille];
    hazard['bodies'].set(zombie.id, { id: zombie.id, dose: 0, cold: 0, air: 720, ice: 300, stun: 0, slow: 0 });
    stand(zombie, door);
    run(1);
    assert.equal(zombie.state.pace, 0);
    const hp = base.barrierStates[grille].health;
    press(zombie, BTN.ATTACK | BTN.USE);
    assert.equal(base.barrierStates[grille].health, hp);

    stand(zombie, rescue.civilians[0]);
    stand(survivor, { ...rescue.civilians[0], z: rescue.civilians[0].z - 35 });
    const survivorHP = survivor.state.health;
    press(zombie, BTN.ATTACK);
    assert.equal(survivor.state.health, survivorHP);
    run(150);
    const civilian = game['escape']!.state.civilians.civilians[0];
    assert.equal(civilian.status, 'wait');
    assert.equal(civilian.bite, 0);
  });

  it('the cabinet cures radiation cough immediately but refuses a bite cough', () => {
    const { game, survivor, zombie, run } = outbreak();
    stand(survivor, baseMap.antidotes![0]);
    survivor.state.onGround = true;
    survivor.using = true;
    let infection = HEALTHY;
    for (let i = 0; i < 6; i++) infection = clawInfection(infection, zombie.id, game['tick']);
    game['infections'].set(survivor.id, infection);
    survivor.state.coughing = true;
    run(1);
    assert.equal(game['infections'].get(survivor.id)?.kind, 'cough');
    assert.equal(game['antidoteReadyAt'][0], 0);
    game['infections'].delete(survivor.id);
    game['obeyHazard']({ kind: 'contaminate', target: survivor.id });
    run(1);
    assert.equal(game['infections'].has(survivor.id), false);
    assert.equal(survivor.state.coughing, false);
    assert.ok(game['antidoteReadyAt'][0] > game['tick']);
  });

  it('the valve rejects USE and gives no shared choice before the outbreak', () => {
    const { game, survivor, zombie, press, view, events } = outbreak(false);
    const at = places.valve.at;
    const user = { ...at, zombie: false };
    stand(survivor, at);
    press(survivor, BTN.USE);
    const calm = view();
    assert.equal(calm.flood.filling, false);
    assert.equal(hazardChoice(places, calm, user), null);
    assert.ok(!events().some((e) => e.k === 'hazard' && e.ev.kind === 'flood'));
    zombie.team = ZOMBIE_TEAM;
    becomeZombie(zombie.state);
    game['startOutbreak']();
    assert.deepEqual(hazardChoice(places, view(), user)?.answer, { kind: 'valve' });
    stand(survivor, at);
    press(survivor, BTN.USE);
    assert.equal(view().flood.filling, true);
  });

  it('drowning kills, and the kill names the water', () => {
    const { game, survivor, events, run } = outbreak();
    survivor.state.protect = 0;
    game['hurtByBase'](survivor.id, Infinity, 'air');
    run(1);
    assert.equal(survivor.alive, false);
    const kill = events().findLast((e) => e.k === 'kill');
    assert.ok(kill?.k === 'kill');
    assert.equal(kill.env, 'air');
  });

  it('nothing of it happens in the calm', () => {
    const game = new Game({ maxPlayers: 12, matchMs: 900_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['base'], random: seededRandom(4) });
    for (const name of ['A', 'B']) game.join(name, 0, WEAPON.RIFLE, () => {});
    for (let i = 0; i < 5 * TICK_RATE; i++) game.update();
    assert.equal(game['zombieObjective'].phase, 'calm');
    assert.deepEqual(game['hazard']?.snapshot(), {});
  });
});
