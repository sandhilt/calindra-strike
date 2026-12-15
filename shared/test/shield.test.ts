import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BTN, CollisionWorld, bagFromPlayer, DEG, MapBuilder, NO_JAMS, SHIELD_RULES, WEAPON, ZONE_BODY, ZONE_HEAD, ZONE_LEGS, applyCmd, cloneState, createPlayerState, getMaps, holdsShield, maxSpeedFor, shieldBlocks, shieldCoverage, shieldRaised, shieldSpeedMult, spawnState, giveWeapon, packState, unpackState, weaponDef, type Cmd, type PlayerState, type WeaponId } from '../src/index.ts';

const floor = new MapBuilder();
floor.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
const world = new CollisionWorld({ ...getMaps()[0], boxes: floor.boxes });

/** A holder facing `yaw`, with the shot coming from `angleDeg` off its facing (0 is straight ahead). */
function frontal(yaw: number, angleDeg: number, zone = ZONE_BODY, raised = false): boolean {
  const a = angleDeg * DEG;
  // facing is (-sin yaw, -cos yaw); turn it by `a` toward the holder's right, (cos yaw, -sin yaw)
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const dx = fx * Math.cos(a) + rx * Math.sin(a);
  const dz = fz * Math.cos(a) + rz * Math.sin(a);
  return shieldBlocks(yaw, dx * 50, dz * 50, zone, shieldCoverage(raised));
}

test('the shield row is a primary that never fires, reloads or stocks rounds', () => {
  const def = weaponDef(WEAPON.SHIELD);
  assert.equal(def.key, 'shield');
  assert.equal(def.price, 1800);
  assert.equal(def.loadout, false);
  assert.equal(def.mag, 0);
  assert.equal(def.reserve, 0);
  assert.equal(def.reloadTiming, null);
  assert.equal(def.special, undefined);
  assert.deepEqual(def.shield, SHIELD_RULES);
  assert.equal(weaponDef(WEAPON.RIFLE).shield, undefined, 'only the shield sets shield rules');
});

test('a frontal arc of 60 degrees either side of the facing', () => {
  assert.equal(frontal(0, 0), true);
  assert.equal(frontal(0, 30), true);
  assert.equal(frontal(0, -59), true);
  assert.equal(frontal(0, 59), true);
  assert.equal(frontal(0, 61), false);
  assert.equal(frontal(0, -61), false);
  assert.equal(frontal(0, 90), false, 'from the side');
  assert.equal(frontal(0, 180), false, 'from behind');
});

test('the arc turns with the holder yaw', () => {
  // yaw 90 degrees faces -x, so a shooter at -x is in front and one at +x is behind
  assert.equal(shieldBlocks(Math.PI / 2, -10, 0, ZONE_BODY, SHIELD_RULES), true);
  assert.equal(shieldBlocks(Math.PI / 2, 10, 0, ZONE_BODY, SHIELD_RULES), false);
  for (const yaw of [0.3, 2.1, -1.4]) {
    assert.equal(frontal(yaw, 59), true);
    assert.equal(frontal(yaw, 61), false);
  }
});

test('a shot from straight above has no horizontal direction and is not stopped', () => {
  assert.equal(shieldBlocks(0, 0, 0, ZONE_BODY, SHIELD_RULES), false);
});

test('head and body are stopped, legs are not', () => {
  assert.equal(shieldBlocks(0, 0, -50, ZONE_HEAD, SHIELD_RULES), true);
  assert.equal(shieldBlocks(0, 0, -50, ZONE_BODY, SHIELD_RULES), true);
  assert.equal(shieldBlocks(0, 0, -50, ZONE_LEGS, SHIELD_RULES), false);
});

test('a holder counts only while the shield is the primary and the holder lives', () => {
  const holding = { primary: WEAPON.SHIELD, health: 100, shieldUp: false };
  assert.equal(holdsShield(holding), true);
  assert.equal(holdsShield({ primary: WEAPON.RIFLE, health: 100 }), false);
  assert.equal(holdsShield({ primary: WEAPON.SHIELD, health: 0 }), false);
  assert.equal(shieldSpeedMult(holding), SHIELD_RULES.speedMult);
  assert.equal(shieldSpeedMult({ ...holding, primary: WEAPON.RIFLE }), 1);
});

function holder(weapon: WeaponId = WEAPON.PISTOL, primary: WeaponId = WEAPON.SHIELD): PlayerState {
  const s = createPlayerState();
  spawnState(s, 0, 0, 0, 0, primary);
  Object.assign(s, { weapon, dropping: false, onGround: true, deploy: 0 });
  return s;
}

function walk(s: PlayerState, ticks: number): void {
  const cmd = (seq: number): Cmd => ({ seq, buttons: BTN.FWD, yaw: 0, pitch: 0, weapon: 0, interp: 0 });
  for (let i = 1; i <= ticks; i++) applyCmd(world, s, cmd(s.tick + i), 9, NO_JAMS);
}

test('the shield slows its holder by its speed multiplier, with the pistol in hand', () => {
  const plain = holder(WEAPON.PISTOL, WEAPON.RIFLE);
  const shielded = holder();
  assert.equal(maxSpeedFor(shielded), maxSpeedFor(plain) * SHIELD_RULES.speedMult);
  walk(plain, 120);
  walk(shielded, 120);
  const ratio = Math.hypot(shielded.vx, shielded.vz) / Math.hypot(plain.vx, plain.vz);
  assert.ok(Math.abs(ratio - SHIELD_RULES.speedMult) < 0.01, `walking ratio ${ratio}`);
});

test('the same commands give the same state on a clone, as client prediction needs', () => {
  const a = holder();
  const b = cloneState(a);
  walk(a, 90);
  walk(b, 90);
  assert.deepEqual(b, a);
});

test('a fresh right click toggles the equipped shield and holding it preserves the pose', () => {
  const s = holder(WEAPON.SHIELD);
  const command = (buttons: number) =>
    applyCmd(world, s, { seq: s.tick + 1, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
  assert.equal(shieldSpeedMult(s), 0.85);
  command(BTN.ATTACK2);
  assert.equal(shieldRaised(s), true);
  assert.equal(s.zoom, 0);
  assert.equal(shieldSpeedMult(s), 0.6);
  assert.equal(maxSpeedFor(s), weaponDef(WEAPON.SHIELD).speed * 0.6);
  assert.equal(SHIELD_RULES.raisedArcHalfRad, 85 * DEG);
  assert.equal(frontal(0, 84.9, ZONE_BODY, true), true);
  assert.equal(frontal(0, 85.1, ZONE_BODY, true), false);
  assert.equal(frontal(0, 0, ZONE_LEGS, true), true);
  command(BTN.ATTACK2);
  assert.equal(shieldRaised(s), true);
  command(0);
  assert.equal(shieldRaised(s), true);
  command(BTN.ATTACK2);
  assert.equal(shieldRaised(s), false);
});

test('the shield row cannot fire, however often ATTACK is pulled', () => {
  const s = holder(WEAPON.SHIELD);
  for (let i = 0; i < 60; i++) {
    const shot = applyCmd(world, s, { seq: s.tick + 1, buttons: BTN.ATTACK, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
    assert.equal(shot, null);
    applyCmd(world, s, { seq: s.tick + 1, buttons: 0, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
  }
  applyCmd(world, s, { seq: s.tick + 1, buttons: BTN.RELOAD | BTN.ATTACK2, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
  assert.equal(s.reload, 0);
  assert.equal(s.mag[WEAPON.SHIELD], 0);
  assert.equal(s.reserve[WEAPON.SHIELD], 0);
  assert.equal(s.jam[WEAPON.SHIELD], 0);
});

test('a fallen shield carrier leaves the shield in a loot bag, like any primary', () => {
  const bag = bagFromPlayer(7, holder(), { x: 1, y: 2, z: 3 }, 0);
  assert.equal(bag?.w, WEAPON.SHIELD);
});

test('a carried shield takes over pistol ADS and prevents firing only while raised', () => {
  const s = holder();
  const step = (buttons: number) =>
    applyCmd(world, s, { seq: s.tick + 1, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
  const mag = s.mag[s.weapon];
  assert.equal(step(BTN.ATTACK2 | BTN.ATTACK), null);
  assert.equal(shieldRaised(s), true);
  assert.equal(s.aiming, false);
  assert.equal(s.mag[s.weapon], mag);
  const unpacked = createPlayerState();
  unpackState(packState(s), unpacked);
  assert.equal(shieldRaised(unpacked), true);
  assert.equal(unpacked.attack2Held, true);
  step(0);
  step(BTN.ATTACK2);
  assert.equal(step(BTN.ATTACK)?.weapon, WEAPON.PISTOL);
  assert.equal(s.mag[s.weapon], mag - 1);
});

test('reloading, equipping a two-handed gun, losing the shield and respawning lower it', () => {
  const s = holder();
  s.shieldUp = true;
  s.mag[s.weapon]--;
  applyCmd(world, s, { seq: 1, buttons: BTN.RELOAD, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
  assert.ok(s.reload > 0);
  assert.equal(s.shieldUp, false);

  s.shieldUp = true;
  s.secondary = WEAPON.CORVOS;
  applyCmd(world, s, { seq: 2, buttons: 0, yaw: 0, pitch: 0, weapon: 2, interp: 0 }, 5, NO_JAMS);
  assert.equal(s.weapon, WEAPON.CORVOS);
  assert.equal(s.shieldUp, false);

  s.shieldUp = true;
  giveWeapon(s, WEAPON.RIFLE);
  assert.equal(s.shieldUp, false);

  s.shieldUp = true;
  spawnState(s, 0, 0, 0, 0, WEAPON.SHIELD);
  assert.equal(s.shieldUp, false);
});

test('the shield cannot be raised during the skydive', () => {
  const s = holder(WEAPON.SHIELD);
  s.dropping = true;
  applyCmd(world, s, { seq: s.tick + 1, buttons: BTN.ATTACK2, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 5, NO_JAMS);
  assert.equal(s.shieldUp, false);
  assert.equal(shieldRaised(s), false);
});
