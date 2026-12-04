import { it } from 'node:test';
import assert from 'node:assert/strict';
import { allBombSites, BOMB_SITE_HEIGHT_UNITS, BOMB_SITE_RADIUS_UNITS, inSiteReach, stepBomb, siteAt, bombPlaces, defuseBases, practiceRound, bombSpawnScore, otherVariant, blackFridayDue, blackFridayMarked, startBlackFriday, bombStandBox, standExit, inBombReach, dropBomb, applyCmd, createPlayerState, CollisionWorld, getMaps, BTN, type BombActor, type BombPlaces, type BombState, NO_JAMS } from '../src/index.ts';
import { BLACK_FRIDAY_FUSE_TICKS, BOMB_SPAWN_KEEPOUT_UNITS, BLACK_FRIDAY_GUARANTEE_ROUND, BOMB_CRATE_HEIGHT_UNITS, BOMB_CRATE_SIZE_UNITS, BOMB_DESK_HEIGHT_UNITS, BOMB_DESK_SIZE_UNITS, BOMB_DROPPED_TICKS, CTF_PICKUP_RADIUS_UNITS, DEFUSE_RADIUS_UNITS, DEFUSE_TICKS, FUSE_TICKS, PLANT_TICKS, PLAYER_RADIUS, STAND_HEIGHT } from '../src/constants.ts';

it('uses authored defuse heights and resolves both flag bases on maps without them', () => {
  const flagBases = [{ x: -10, z: -20 }, { x: 10, z: 20 }] as const;
  const explicit = [{ x: -30, y: 384, z: -40 }, { x: 30, y: 384, z: 40 }] as const;
  assert.strictEqual(defuseBases({ flagBases, defuseBases: explicit }, () => assert.fail('unexpected ground lookup')), explicit);
  assert.deepEqual(defuseBases({ flagBases }, (x, z) => x + z + 30), [
    { x: -10, y: 0, z: -20 }, { x: 10, y: 60, z: 20 },
  ]);
});

const site = { x: 0, y: 0, z: 1000 };
const places: BombPlaces = { home: { x: 0, y: 0, z: -1000 }, sites: [{ ...site, radius: BOMB_SITE_RADIUS_UNITS, label: 'A' }], attackers: 0 };
const actor = (team: number, at: { x: number; y: number; z: number }, extra: Partial<BombActor> = {}): BombActor =>
  ({ id: team === 0 ? 7 : 9, team, alive: true, dropping: false, using: false, ...at, ...extra });
const home: BombState = { kind: 'home' };
const planted = (extra: Partial<Extract<BombState, { kind: 'planted' }>> = {}): BombState =>
  ({ kind: 'planted', siteLabel: 'A', ...site, explodeAtTick: 1000, variant: 3, defuse: null, ...extra });

it('only living attackers take the home or dropped bomb', () => {
  assert.deepEqual(stepBomb(home, places, [actor(0, places.home)], 1, { variant: 0, blackFriday: false }).bomb, { kind: 'carried', carrier: 7 });
  assert.deepEqual(stepBomb(home, places, [actor(0, places.home)], 1, { variant: 0, blackFriday: false }).events, [{ k: 'bomb', what: 'take', team: 0, by: 7 }]);
  for (const blocked of [actor(1, places.home), actor(0, places.home, { alive: false }), actor(0, places.home, { dropping: true }), actor(0, site)]) {
    assert.deepEqual(stepBomb(home, places, [blocked], 1, { variant: 0, blackFriday: false }).bomb, home);
  }
  const dropped: BombState = { kind: 'dropped', x: 5, y: 0, z: 6, returnAtTick: 99 };
  assert.deepEqual(stepBomb(dropped, places, [actor(0, { x: 5, y: 0, z: 6 })], 1, { variant: 0, blackFriday: false }).bomb, { kind: 'carried', carrier: 7 });
  assert.deepEqual(stepBomb(dropped, places, [actor(1, { x: 5, y: 0, z: 6 })], 1, { variant: 0, blackFriday: false }).bomb, dropped);
});

it('carriers plant by holding use inside the site and the plant completes after the plant time', () => {
  const carried: BombState = { kind: 'carried', carrier: 7 };
  assert.deepEqual(stepBomb(carried, places, [actor(0, site)], 1, { variant: 0, blackFriday: false }).bomb, carried);
  assert.deepEqual(stepBomb(carried, places, [actor(0, places.home, { using: true })], 1, { variant: 0, blackFriday: false }).bomb, carried);
  const start = stepBomb(carried, places, [actor(0, site, { using: true })], 10, { variant: 0, blackFriday: false });
  assert.deepEqual(start.bomb, { kind: 'planting', carrier: 7, doneAtTick: 10 + PLANT_TICKS });
  const holding = [actor(0, site, { using: true })];
  assert.equal(stepBomb(start.bomb, places, holding, 9 + PLANT_TICKS, { variant: 4, blackFriday: false }).bomb.kind, 'planting');
  const done = stepBomb(start.bomb, places, holding, 10 + PLANT_TICKS, { variant: 4, blackFriday: false });
  assert.deepEqual(done.bomb, { kind: 'planted', siteLabel: 'A', ...site, explodeAtTick: 10 + PLANT_TICKS + FUSE_TICKS, variant: 4, defuse: null });
  assert.deepEqual(done.events, [{ k: 'bomb', what: 'plant', team: 0, by: 7, siteLabel: 'A' }]);
});

it('releasing use or leaving the site returns a planting carrier to carried', () => {
  const planting: BombState = { kind: 'planting', carrier: 7, doneAtTick: 100 };
  for (const state of [actor(0, site), actor(0, places.home, { using: true })]) {
    assert.deepEqual(stepBomb(planting, places, [state], 50, { variant: 0, blackFriday: false }).bomb, { kind: 'carried', carrier: 7 });
  }
});

it('a vanished or dead carrier sends the bomb home and death drops it where it stood', () => {
  const carried: BombState = { kind: 'carried', carrier: 7 };
  assert.deepEqual(stepBomb(carried, places, [], 1, { variant: 0, blackFriday: false }).bomb, home);
  const drop = dropBomb({ kind: 'planting', carrier: 7, doneAtTick: 5 }, 7, { x: 1, y: 2, z: 3 }, 10, 0);
  assert.deepEqual(drop.bomb, { kind: 'dropped', x: 1, y: 2, z: 3, returnAtTick: 10 + BOMB_DROPPED_TICKS });
  assert.deepEqual(drop.events, [{ k: 'bomb', what: 'drop', team: 0, by: 7 }]);
  assert.deepEqual(dropBomb(carried, 8, { x: 1, y: 2, z: 3 }, 10, 0).bomb, carried);
  assert.deepEqual(dropBomb(home, 7, { x: 1, y: 2, z: 3 }, 10, 0).events, []);
  const dropped = drop.bomb;
  assert.equal(stepBomb(dropped, places, [], 9 + BOMB_DROPPED_TICKS, { variant: 0, blackFriday: false }).bomb.kind, 'dropped');
  const abandoned = stepBomb(dropped, places, [], 10 + BOMB_DROPPED_TICKS, { variant: 0, blackFriday: false });
  assert.deepEqual(abandoned.bomb, home);
  assert.equal(abandoned.outcome, 'expired', 'nobody scores and the sides swap');
  assert.deepEqual(abandoned.events, [{ k: 'bomb', what: 'abandoned', team: 1, by: -1 }], 'the defenders get the laptop');
});

it('the fuse explodes for the attackers exactly at the deadline', () => {
  assert.equal(stepBomb(planted(), places, [], 999, { variant: 0, blackFriday: false }).outcome, undefined);
  const boom = stepBomb(planted(), places, [], 1000, { variant: 0, blackFriday: false });
  assert.equal(boom.outcome, 'exploded');
  assert.deepEqual(boom.bomb, home);
  assert.deepEqual(boom.events, [{ k: 'bomb', what: 'exploded', team: 0, by: -1 }]);
});

it('one defender holding use near the bomb defuses it after the defuse time; attackers cannot', () => {
  const near = { ...site, x: 40 };
  assert.deepEqual(stepBomb(planted(), places, [actor(0, near, { using: true })], 1, { variant: 0, blackFriday: false }).bomb, planted());
  assert.deepEqual(stepBomb(planted(), places, [actor(1, { ...site, x: 200 }, { using: true })], 1, { variant: 0, blackFriday: false }).bomb, planted());
  const start = stepBomb(planted(), places, [actor(1, near, { using: true })], 20, { variant: 0, blackFriday: false });
  assert.deepEqual(start.bomb, planted({ defuse: { by: 9, doneAtTick: 20 + DEFUSE_TICKS } }));
  assert.deepEqual(start.events, [{ k: 'bomb', what: 'defuse', team: 1, by: 9 }]);
  const second = { ...actor(1, near, { using: true }), id: 11 };
  const holding = [second, actor(1, near, { using: true })];
  assert.equal(stepBomb(start.bomb, places, holding, 21, { variant: 0, blackFriday: false }).events.length, 0);
  assert.equal(stepBomb(start.bomb, places, holding, 19 + DEFUSE_TICKS, { variant: 0, blackFriday: false }).outcome, undefined);
  const done = stepBomb(start.bomb, places, holding, 20 + DEFUSE_TICKS, { variant: 0, blackFriday: false });
  assert.equal(done.outcome, 'defused');
  assert.deepEqual(done.bomb, home);
  assert.deepEqual(done.events, [{ k: 'bomb', what: 'defused', team: 1, by: 9 }]);
});

it('release, death or leaving cancel the defuse and progress starts over', () => {
  const near = { ...site, x: 40 };
  const defusing = planted({ defuse: { by: 9, doneAtTick: 100 } });
  for (const state of [actor(1, near), actor(1, near, { using: true, alive: false }), actor(1, { ...site, x: 300 }, { using: true })]) {
    assert.deepEqual(stepBomb(defusing, places, [state], 50, { variant: 0, blackFriday: false }).bomb, planted());
  }
  const restart = stepBomb(defusing, places, [actor(1, near, { using: true })], 99, { variant: 0, blackFriday: false });
  assert.equal(restart.outcome, undefined);
  const resumed = stepBomb(planted(), places, [actor(1, near, { using: true })], 99, { variant: 0, blackFriday: false });
  assert.deepEqual(resumed.bomb, planted({ defuse: { by: 9, doneAtTick: 99 + DEFUSE_TICKS } }));
});

it('a defuse that cannot finish before the fuse loses to the explosion', () => {
  const near = { ...site, x: 40 };
  const late = planted({ explodeAtTick: 30, defuse: { by: 9, doneAtTick: 20 + DEFUSE_TICKS } });
  assert.equal(stepBomb(late, places, [actor(1, near, { using: true })], 30, { variant: 0, blackFriday: false }).outcome, 'exploded');
});

it('does not mutate its inputs', () => {
  const bomb = planted();
  const frozen = structuredClone(bomb);
  stepBomb(bomb, places, [actor(1, site, { using: true })], 5, { variant: 0, blackFriday: false });
  assert.deepEqual(bomb, frozen);
});

it('the movement sim ignores the use button', () => {
  const world = new CollisionWorld(getMaps()[0]);
  const a = createPlayerState();
  const b = createPlayerState();
  Object.assign(a, { x: 0, y: 0, z: 0, dropping: false });
  Object.assign(b, { x: 0, y: 0, z: 0, dropping: false });
  for (let seq = 1; seq <= 60; seq++) {
    applyCmd(world, a, { seq, buttons: BTN.FWD, yaw: 0.3, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
    applyCmd(world, b, { seq, buttons: BTN.FWD | BTN.USE, yaw: 0.3, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
  }
  assert.deepEqual(b, a);
});

it('starts the Black Friday fuse when planting completes', () => {
  const tick = PLANT_TICKS + 10;
  const planting = { kind: 'planting', carrier: 7, doneAtTick: tick } as const;
  const result = stepBomb(planting, places, [actor(0, site, { using: true })], tick, { variant: 4, blackFriday: true });
  assert.deepEqual(result.bomb, planted({ explodeAtTick: tick + BLACK_FRIDAY_FUSE_TICKS, variant: 4 }));
});

it('only home and planted bombs create a stand', () => {
  for (const kind of ['carried', 'planting', 'dropped'] as const) {
    assert.equal(bombStandBox(kind, places.home), null);
  }
  for (const [kind, stand, size, height] of [
    ['home', 'crate', BOMB_CRATE_SIZE_UNITS, BOMB_CRATE_HEIGHT_UNITS],
    ['planted', 'desk', BOMB_DESK_SIZE_UNITS, BOMB_DESK_HEIGHT_UNITS],
  ] as const) {
    const at = { x: 100, y: 20, z: -100 };
    const half = size / 2;
    assert.deepEqual(bombStandBox(kind, at), {
      stand,
      min: { x: at.x - half, y: at.y, z: at.z - half },
      max: { x: at.x + half, y: at.y + height, z: at.z + half },
    });
  }
});

it('a hull touching any side or corner of either stand can interact', () => {
  const round = { variant: 0, blackFriday: false };
  for (const [size, radius, at, bomb, team] of [
    [BOMB_CRATE_SIZE_UNITS, CTF_PICKUP_RADIUS_UNITS, places.home, home, 0],
    [BOMB_DESK_SIZE_UNITS, DEFUSE_RADIUS_UNITS, site, planted(), 1],
  ] as const) {
    const contact = size / 2 + PLAYER_RADIUS;
    for (const dx of [-1, 0, 1]) {
      for (const dz of [-1, 0, 1]) {
        if (dx === 0 && dz === 0) continue;
        const position = { x: at.x + dx * contact, y: at.y, z: at.z + dz * contact };
        assert.ok(inBombReach(position, at, radius));
        const result = stepBomb(bomb, places, [actor(team, position, { using: true })], 1, round);
        assert.equal(result.events[0]?.what, team === 0 ? 'take' : 'defuse');
      }
    }
  }
});

it('a movable stand blocks entry, lets a hull leave and clears when removed', () => {
  const map = getMaps()[0];
  const world = new CollisionWorld({ ...map, boxes: [] });
  const at = { x: 0, y: 0, z: 0 };
  const contact = BOMB_DESK_SIZE_UNITS / 2 + PLAYER_RADIUS;
  const stand = bombStandBox('planted', at);
  world.setProp(stand);
  world.setProp(stand);
  assert.equal(world.clipAxis(-contact, 0, 0, STAND_HEIGHT, 0, 1), 0);
  assert.equal(world.clipAxis(0, 0, 0, STAND_HEIGHT, 0, contact + 1), contact + 1);
  world.setProp(null);
  assert.equal(world.clipAxis(-contact, 0, 0, STAND_HEIGHT, 0, 1), 1);
});

it('a stand stops bullets like a map crate and stops nothing once cleared', () => {
  const world = new CollisionWorld({ ...getMaps()[0], boxes: [] });
  const shooterX = -200;
  const aimY = BOMB_DESK_SIZE_UNITS / 4;
  world.setProp(bombStandBox('planted', { x: 0, y: 0, z: 0 }));
  const hit = world.trace(shooterX, aimY, 0, 1, 0, 0, 400);
  assert.equal(hit?.t, -shooterX - BOMB_DESK_SIZE_UNITS / 2);
  assert.equal(hit?.nx, -1);
  world.setProp(null);
  assert.equal(world.trace(shooterX, aimY, 0, 1, 0, 0, 400), null);
});

it('the laptop goes to the other team when the attackers miss the plant window, unless a plant is under way', () => {
  const round = { variant: 0, blackFriday: false, plantByTick: 500 };
  for (const state of [home, { kind: 'carried', carrier: 7 } as BombState, { kind: 'dropped', x: 1, y: 0, z: 2, returnAtTick: 9999 } as BombState]) {
    assert.deepEqual(stepBomb(state, places, [], 499, round).outcome, undefined);
    const late = stepBomb(state, places, [], 500, round);
    assert.equal(late.outcome, 'expired');
    assert.deepEqual(late.bomb, home);
    assert.deepEqual(late.events, [{ k: 'bomb', what: 'expired', team: 1, by: -1 }]);
  }
  const planting: BombState = { kind: 'planting', carrier: 7, doneAtTick: 520 };
  const holding = [actor(0, site, { using: true })];
  assert.equal(stepBomb(planting, places, holding, 510, round).outcome, undefined);
  assert.equal(stepBomb(planting, places, holding, 520, round).bomb.kind, 'planted');
  const cancelled = stepBomb(planting, places, [actor(0, site)], 500, round);
  assert.equal(cancelled.outcome, 'expired', 'letting go of the plant on the deadline tick hands the laptop over at once');
  assert.equal(stepBomb(planting, places, [actor(0, site)], 499, round).bomb.kind, 'carried');
  assert.equal(stepBomb(planted(), places, [], 600, { ...round, plantByTick: 1 }).outcome, undefined, 'a planted bug has no plant window');
  assert.equal(stepBomb(home, places, [], 99999, { variant: 0, blackFriday: false }).outcome, undefined, 'no limit without a deadline');
});

it('picks a scenario other than the ignored one for every roll', () => {
  for (const variant of [0, 3, 5]) {
    const seen = new Set<number>();
    for (let roll = 0; roll < 1; roll += 0.01) {
      const next = otherVariant(variant, roll, 6);
      assert.ok(next >= 0 && next < 6 && next !== variant);
      seen.add(next);
    }
    assert.equal(seen.size, 5);
  }
});

it('Black Friday switches on at its moment or at the plant and shortens a fuse already burning', () => {
  const round = { variant: 0, blackFriday: false, blackFridayAtTick: 300 };
  assert.equal(blackFridayDue({ variant: 0, blackFriday: false }, home, 99999), false, 'a normal round never turns');
  assert.equal(blackFridayDue(round, home, 299), false);
  assert.equal(blackFridayDue(round, home, 300), true);
  assert.equal(blackFridayDue(round, planted(), 10), true, 'a plant before the moment turns it on');
  assert.equal(blackFridayDue({ ...round, blackFriday: true }, planted(), 400), false);
  const long = startBlackFriday(planted({ explodeAtTick: 5000 }), round, 300);
  assert.equal(long.round.blackFriday, true);
  assert.equal((long.bomb as Extract<BombState, { kind: 'planted' }>).explodeAtTick, 300 + BLACK_FRIDAY_FUSE_TICKS);
  const short = startBlackFriday(planted({ explodeAtTick: 310 }), round, 300);
  assert.equal((short.bomb as Extract<BombState, { kind: 'planted' }>).explodeAtTick, 310, 'a fuse shorter than the Black Friday one is kept');
  assert.deepEqual(startBlackFriday(home, round, 300).bomb, home);
});

it('marks a Black Friday round by chance, and always by the guaranteed round when the match had none', () => {
  assert.equal(blackFridayMarked(0.19, 1, false), true);
  assert.equal(blackFridayMarked(0.2, 1, false), false);
  assert.equal(blackFridayMarked(0.99, 2, false), false);
  assert.equal(blackFridayMarked(0.99, BLACK_FRIDAY_GUARANTEE_ROUND, false), true);
  assert.equal(blackFridayMarked(0.99, BLACK_FRIDAY_GUARANTEE_ROUND + 4, false), true);
  assert.equal(blackFridayMarked(0.99, BLACK_FRIDAY_GUARANTEE_ROUND, true), false, 'no pity once the match had one');
});

it('standExit moves a trapped player backwards, fans out around walls and leaves clear players alone', () => {
  const box = { stand: 'desk' as const, min: { x: -25, y: 0, z: -25 }, max: { x: 25, y: 30, z: 25 } };
  const player = { x: 0, y: 0, z: 0, yaw: 0, height: 72 };
  const back = standExit(box, player, () => true);
  assert.ok(back && Math.abs(back.x) < 1e-9 && back.z > 25, 'yaw 0 faces -z, so the back is +z');
  const blockedBehind = standExit(box, player, (_x, z) => z < 25);
  assert.ok(blockedBehind && blockedBehind.z <= 25 && Math.hypot(blockedBehind.x, blockedBehind.z) > 25, 'another side when the back is a wall');
  assert.equal(standExit(box, { ...player, x: 100 }, () => true), null, 'nothing to do away from the desk');
  assert.equal(standExit(box, { ...player, y: 40 }, () => true), null, 'nothing to do standing on top of it');
  assert.equal(standExit(box, player, () => false), null, 'no room anywhere');
});

it('standExit never pushes a player through a thin wall', () => {
  const box = { stand: 'desk' as const, min: { x: -25, y: 0, z: -25 }, max: { x: 25, y: 30, z: 25 } };
  const player = { x: 0, y: 0, z: 0, yaw: 0, height: 72 };
  const wallBehind = (_x: number, z: number) => !(z > 20 && z < 26);
  const exit = standExit(box, player, wallBehind);
  assert.ok(exit && exit.z < 20, 'the wall behind is not crossed, another side is used');
});

it('a respawn spot inside the site keep-out loses to any outside it, and the deeper inside the worse', () => {
  assert.equal(bombSpawnScore(300, BOMB_SPAWN_KEEPOUT_UNITS), 300);
  assert.ok(bombSpawnScore(0, BOMB_SPAWN_KEEPOUT_UNITS + 1) > bombSpawnScore(5000, BOMB_SPAWN_KEEPOUT_UNITS - 1));
  assert.ok(bombSpawnScore(0, 400) > bombSpawnScore(0, 100));
});

it('in practice either team takes, plants and defuses, and the fuse and floor timer never run out', () => {
  const round = practiceRound({ variant: 0, blackFriday: false });
  const defender = actor(1, places.home);
  const taken = stepBomb(home, places, [defender], 1, round);
  assert.deepEqual(taken.bomb, { kind: 'carried', carrier: 9 });
  const carrier = actor(1, site, { using: true });
  const planting = stepBomb(taken.bomb, places, [carrier], 2, round).bomb;
  assert.equal(planting.kind, 'planting');
  const planted = stepBomb(planting, places, [carrier], 2 + PLANT_TICKS, round);
  assert.equal(planted.bomb.kind, 'planted');
  assert.equal(planted.events[0].team, 1);

  const forever = 10 * FUSE_TICKS;
  const idle = stepBomb(planted.bomb, places, [], forever, round);
  assert.equal(idle.outcome, undefined, 'no explosion');
  assert.ok(idle.bomb.kind === 'planted' && idle.bomb.explodeAtTick > forever, 'the clock on the wire stays full');

  const attacker = actor(0, site, { using: true });
  const started = stepBomb(idle.bomb, places, [attacker], forever, round).bomb;
  assert.ok(started.kind === 'planted' && started.defuse?.by === 7, 'the planting side may defuse too');
  const done = stepBomb(started, places, [attacker], forever + DEFUSE_TICKS, round);
  assert.equal(done.outcome, 'defused');

  const dropped: BombState = { kind: 'dropped', x: 5, y: 0, z: 6, returnAtTick: 99 };
  assert.equal(stepBomb(dropped, places, [], 99 + 10 * BOMB_DROPPED_TICKS, round).outcome, undefined, 'the floor timer is off');
});

it('outside practice only defenders defuse and only attackers plant', () => {
  const round = { variant: 0, blackFriday: false };
  assert.deepEqual(stepBomb(home, places, [actor(1, places.home)], 1, round).bomb, home);
  const attacker = actor(0, site, { using: true });
  assert.equal(stepBomb(planted(), places, [attacker], 5, round).bomb.kind, 'planted');
  assert.equal((stepBomb(planted(), places, [attacker], 5, round).bomb as Extract<BombState, { kind: 'planted' }>).defuse, null);
});

it('a trace reports the material it hit: the map box, or a crate for the bug stand', () => {
  const box = (mat: 'metal' | 'concrete', x: number) => ({ min: { x, y: 0, z: -50 }, max: { x: x + 20, y: 100, z: 50 }, mat, solid: true, shootThrough: false, visible: true });
  const world = new CollisionWorld({ ...getMaps()[0], boxes: [box('metal', 100), box('concrete', 300)] });
  assert.equal(world.trace(0, 50, 0, 1, 0, 0, 500)?.mat, 'metal');
  assert.equal(world.trace(200, 50, 0, 1, 0, 0, 500)?.mat, 'concrete');
  world.setProp(bombStandBox('planted', { x: -150, y: 0, z: 0 }));
  assert.equal(world.trace(-400, 10, 0, 1, 0, 0, 500)?.mat, 'crate');
  world.setProp(null);
  assert.equal(world.trace(0, 50, 0, 1, 0, 0, 500)?.mat, 'metal');
});


it('resolves a fixed plant site for either side and falls back to the opposing base', () => {
  const bases = [{ x: -10, y: 384, z: -20 }, { x: 10, y: 384, z: 20 }] as const;
  const sites = [{ x: 0, y: 0, z: 0, radius: 136, label: 'A' }] as const;
  for (const attackers of [0, 1] as const) {
    assert.deepEqual(bombPlaces({ defuseSites: [sites, sites] }, bases, attackers), {
      home: bases[attackers], sites, attackers,
    });
    assert.deepEqual(bombPlaces({}, bases, attackers), {
      home: bases[attackers], sites: [{ ...bases[1 - attackers], radius: BOMB_SITE_RADIUS_UNITS, label: 'A' }], attackers,
    });
  }
});

it('lists the sites of both teams for the respawn keep-out, and the two bases when the map has no sites', () => {
  const bases = [{ x: -10, y: 384, z: -20 }, { x: 10, y: 384, z: 20 }] as const;
  const mine = [{ x: 1, y: 0, z: 2, radius: 136, label: 'A' }, { x: 3, y: 0, z: 4, radius: 136, label: 'B' }] as const;
  const theirs = [{ x: -1, y: 0, z: -2, radius: 136, label: 'A' }] as const;
  assert.deepEqual(allBombSites({ defuseSites: [mine, theirs] }, bases), [...theirs, ...mine]);
  assert.deepEqual(allBombSites({}, bases).map(({ x, z }) => ({ x, z })), [{ x: 10, z: 20 }, { x: -10, z: -20 }]);
  for (const map of getMaps().filter(m => m.defuseSites)) {
    const mapBases = defuseBases(map, () => 0);
    assert.equal(allBombSites(map, mapBases).length, map.defuseSites![0].length + map.defuseSites![1].length, map.id);
  }
});

it('uses independent inclusive horizontal and vertical limits when planting', () => {
  const [{ radius: siteRadius }] = places.sites;
  for (const [dx, dy, accepted] of [
    [siteRadius, BOMB_SITE_HEIGHT_UNITS, true],
    [siteRadius + 1, 0, false],
    [0, BOMB_SITE_HEIGHT_UNITS + 1, false],
    [0, -BOMB_SITE_HEIGHT_UNITS, true],
    [0, -BOMB_SITE_HEIGHT_UNITS - 1, false],
  ] as const) {
    const feet = { ...site, x: site.x + dx, y: site.y + dy };
    assert.equal(inSiteReach(site, siteRadius, feet), accepted);
    const carrier = { ...feet, id: 1, team: 0, alive: true, dropping: false, using: true };
    const result = stepBomb({ kind: 'carried', carrier: 1 }, places, [carrier], 0, { variant: 0, blackFriday: false });
    assert.equal(result.bomb.kind, accepted ? 'planting' : 'carried');
  }
});

it('plants in either disc and refuses a plant between them', () => {
  const a = places.sites[0];
  const b = { ...a, x: 800, label: 'B' } as const;
  const twoSites = { ...places, sites: [a, b] };
  const round = { variant: 0, blackFriday: false };
  const carried = { kind: 'carried', carrier: 7 } as const;
  const between = { x: 400, y: a.y, z: a.z };
  assert.equal(siteAt(twoSites, between), undefined);
  assert.equal(stepBomb(carried, twoSites, [actor(0, between, { using: true })], 0, round).bomb.kind, 'carried');
  for (const site of [a, b]) {
    const actors = [actor(0, site, { using: true })];
    const start = stepBomb(carried, twoSites, actors, 0, round);
    assert.equal(start.bomb.kind, 'planting');
    const finish = stepBomb(start.bomb, twoSites, actors, PLANT_TICKS, round);
    assert.partialDeepStrictEqual(finish.bomb, { kind: 'planted', siteLabel: site.label });
    assert.partialDeepStrictEqual(finish.events[0], { what: 'plant', siteLabel: site.label });
  }
});
