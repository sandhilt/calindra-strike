import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, CollisionWorld, DEAL_EXIT_RADIUS_UNITS, DEAL_NO_LANDING_RADIUS_UNITS, DEAL_SIGN_MS, DEAL_VIP_VEST_PEN, DROP_AIR_SPEED, DROP_DIVE_SPEED,
  DROP_FALL_SPEED, PLAYER_RADIUS, STEP_SIZE, TICK_DT, WEAPON, createPlayerState, ctfBases, cycleWeaponSlot, dealField,
  dealArmorPen, dealOutcome, exitCandidates, getMaps, inNoLanding, inSigningRoom, pickExit, pickVip, playerMove, spawnState,
  absorbArmor, weaponDamage, weaponDef,
} from '../src/index.ts';

test('human escorts rotate before bots by fewest turns then lowest current id, even after reconnect', () => {
  const list = [
    { id: 1, bot: true, identity: 1 },
    { id: 9, bot: false, identity: 'returning' },
    { id: 5, bot: false, identity: 'other' },
  ];
  assert.equal(pickVip(list, new Map()).id, 5);
  assert.equal(pickVip(list, new Map([['other', 2], ['returning', 1]])).id, 9);
  assert.equal(pickVip(list.slice(0, 1), new Map()).id, 1);
});

test('only the VIP gets the reduced armor penetration, including head-hit weapon penetration', () => {
  assert.equal(dealArmorPen(0.8, true), 0.8 * DEAL_VIP_VEST_PEN);
  assert.equal(dealArmorPen(0.8, false), 0.8);
  assert.equal(dealArmorPen(0.8, true, 0.25), 0.2);
});

test('the VIP vest drains across repeated body hits and the chosen tuning stays inside the kill guard', () => {
  const pen = 0.6;
  const rifle = weaponDef(WEAPON.RIFLE);
  let armor = 200;
  for (let hit = 0; hit < 21; hit++) armor = Math.max(0, armor - absorbArmor(rifle.damage, armor, dealArmorPen(rifle.armorPen, true, pen)).armorLoss);
  assert.equal(armor, 0);
  assert.equal(absorbArmor(rifle.damage, armor, dealArmorPen(rifle.armorPen, true, pen)).hp, rifle.damage);

  const shotsToKill = (weapon: number) => {
    const def = weaponDef(weapon);
    let health = 100;
    let vest = 200;
    let shots = 0;
    while (health > 0 && shots < 20) {
      const hit = absorbArmor(weaponDamage(def, false, false), vest, dealArmorPen(def.armorPen, true, pen));
      health -= hit.hp;
      vest = Math.max(0, vest - hit.armorLoss);
      shots++;
    }
    return shots;
  };
  assert.ok(shotsToKill(WEAPON.RIFLE) <= 8);
  assert.ok(shotsToKill(WEAPON.SNIPER) <= 3);
});

test('the exit draw includes the 75% boundary, skips the last pick and covers equal intervals', () => {
  const map = { deliveries: [74, 75, 80, 100].map(x => ({ x, y: 384, z: 0, name: 'room' })) };
  const base = { x: 0, z: 0 };
  assert.deepEqual(exitCandidates(map, base), [1, 2, 3]);
  assert.deepEqual([0, 0.49, 0.5, 0.999].map(r => pickExit(map, base, r, 2)), [1, 1, 3, 3]);
  assert.equal(pickExit({ deliveries: map.deliveries.slice(-1) }, base, 0, 0), 0);
});

test('one outcome per tick in priority order, and the signing hold counts from the room only', () => {
  const exit = { x: 0, y: 192, z: 0 };
  const state = { x: DEAL_EXIT_RADIUS_UNITS, y: exit.y + STEP_SIZE, z: 0, dropping: false, onGround: true };
  const vip = { alive: true, state };
  const held = DEAL_SIGN_MS;
  assert.deepEqual(dealOutcome(0, undefined, exit, false, true, held), { what: 'void', winner: null });
  assert.deepEqual(dealOutcome(0, { alive: false, state }, exit, false, true, held), { what: 'lost', winner: 1 });
  assert.deepEqual(dealOutcome(0, vip, exit, false, true, held), { what: 'signed', winner: 0 });
  assert.equal(dealOutcome(0, vip, exit, true, false, held - 1), undefined);
  assert.deepEqual(dealOutcome(1, vip, exit, false, true, 0), { what: 'secured', winner: 1 });
  assert.deepEqual(dealOutcome(1, vip, exit, true, true, 0), { what: 'late', winner: 0 });
  assert.deepEqual(dealOutcome(1, vip, exit, true, true, held), { what: 'signed', winner: 1 });
});

test('only landed feet on the signing floor, inside the radius, count as in the room', () => {
  const exit = { x: 0, y: 192, z: 0 };
  const state = { x: DEAL_EXIT_RADIUS_UNITS, y: exit.y + STEP_SIZE, z: 0, dropping: false, onGround: true };
  assert.equal(inSigningRoom(state, exit), true);
  for (const outside of [{ x: state.x + 1 }, { y: 0 }, { y: 384 }, { y: exit.y - STEP_SIZE - 1 }, { dropping: true }, { onGround: false }]) {
    assert.equal(inSigningRoom({ ...state, ...outside }, exit), false);
  }
});

test('deal snapshots require a side, positive player id and an existing delivery', () => {
  assert.deepEqual(dealField([1, 22, 0], 2), { escort: 1, vip: 22, exit: 0 });
  for (const row of [null, undefined, [], [0, 2], [1, 2, 1, 0], [2, 3, 1], [0, -1, 1], [1, 0, 1], [1, 2, 2], [1, 4.5, 1], [1, 2, -1]]) {
    assert.equal(dealField(row, 2), undefined);
  }
});

const radius = DEAL_NO_LANDING_RADIUS_UNITS;
for (const map of getMaps()) {
  const bases = ctfBases(map, () => 0);
  test(map.id + ' keeps at least half of each landing half free for every candidate', () => {
    const a = map.dropArea;
    for (const base of bases) {
      const choices = exitCandidates(map, base);
      assert.ok(choices.length > 1);
      for (const i of choices) for (const side of [0, 1]) {
        const exit = map.deliveries[i];
        const minZ = side ? 150 : a.minZ;
        const maxZ = side ? a.maxZ : -150;
        // Count only cells whose entire bounding circle clears the column, a lower bound on area.
        const n = 32;
        const dx = (a.maxX - a.minX) / n;
        const dz = (maxZ - minZ) / n;
        let free = 0;
        for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) {
          const distance = Math.hypot(a.minX + (x + 0.5) * dx - exit.x, minZ + (z + 0.5) * dz - exit.z);
          if (distance >= radius + Math.hypot(dx, dz) / 2) free++;
        }
        assert.ok(free >= n * n / 2, exit.name);
      }
    }
  });

  test(map.id + ' rejects vertical-column entry from multiple bearings at both descent speeds on every delivery floor', () => {
    const world = new CollisionWorld(map);
    for (const floor of new Set(map.deliveries.map(p => p.y))) {
      const exit = map.deliveries.find(p => p.y === floor)!;
      world.noLanding = exit;
      for (const dive of [true, false]) for (const offset of [0, 0.4, -0.4]) {
        let headings = 0;
        for (let i = 0; i < 16; i++) {
          const yaw = i * Math.PI / 8;
          const x = exit.x + Math.sin(yaw) * (radius + 3);
          const z = exit.z + Math.cos(yaw) * (radius + 3);
          if (!Number.isFinite(world.groundBelow(x, map.dropHeight, z, PLAYER_RADIUS))) continue;
          const s = createPlayerState();
          spawnState(s, x, map.dropHeight, z, yaw + offset, WEAPON.RIFLE);
          s.vx = -Math.sin(s.yaw) * DROP_AIR_SPEED;
          s.vz = -Math.cos(s.yaw) * DROP_AIR_SPEED;
          s.vy = -(dive ? DROP_DIVE_SPEED : DROP_FALL_SPEED);
          for (let tick = 0; tick < 300 && s.dropping; tick++) {
            playerMove(world, s, BTN.FWD | (dive ? BTN.DUCK : 0), TICK_DT);
            assert.ok(!inNoLanding(exit, s.x, s.z));
          }
          if (s.onGround) headings++;
        }
        assert.ok(headings >= 3, exit.name);
      }
    }
  });
}

test('the column ends on landing and the wheel skips the duplicate pistol slot', () => {
  const world = new CollisionWorld(getMaps()[0]);
  world.noLanding = { x: 0, y: 0, z: -1400 };
  const s = createPlayerState();
  spawnState(s, 0, 0, -1400, 0, WEAPON.PISTOL);
  s.dropping = false;
  s.onGround = true;
  playerMove(world, s, BTN.FWD, TICK_DT);
  assert.ok(s.z < -1400);
  assert.equal(cycleWeaponSlot(s, 'next'), 3);
  assert.equal(cycleWeaponSlot(s, 'previous'), 3);
});
