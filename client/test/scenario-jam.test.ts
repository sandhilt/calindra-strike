import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BTN, CollisionWorld, JAM_RAPS_TO_CLEAR, JAM_RAP_MIN_TICKS, MapBuilder, NO_JAMS, WEAPON, applyCmd, createPlayerState, getMaps, spawnState, weaponDef, type Cmd, type PlayerState, type WeaponId } from '@calindra-strike/shared';
import { spawnWalker } from '../src/debug/scenario-walk.ts';
import { canJam, forceJam, jamCue, jamPull, jamRules, jamStateOf, pullWouldFire, type JamState } from '../src/debug/scenario-jam.ts';

/** A flat floor under the origin, enough room for a walker to stand. */
function floor(): CollisionWorld {
  const b = new MapBuilder();
  b.add(-200, -20, -200, 200, 0, 200, 'ground');
  return new CollisionWorld({ ...getMaps()[0], boxes: b.boxes });
}

/** One simulated command with no look and no weapon request; the rules are the walker's own. */
function step(world: CollisionWorld, p: PlayerState, buttons: number): boolean {
  const cmd: Cmd = { seq: p.tick, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 };
  return applyCmd(world, p, cmd, 1, NO_JAMS) !== null;
}

function state(jam: number[], jamRapAt = 0, weapon = WEAPON.RIFLE): JamState {
  return { weapon, jam, jamRapAt };
}

test('the random mode is the match rule, never is no jams at all, and always runs the match rule under its forced pulls', () => {
  assert.deepEqual(jamRules('random'), { weaponJam: true });
  assert.deepEqual(jamRules('never'), { weaponJam: false });
  assert.deepEqual(jamRules('always'), { weaponJam: true });
});

test('the hammer and the MGL never jam, and the other guns can', () => {
  assert.equal(canJam(WEAPON.RIFLE), true);
  assert.equal(canJam(WEAPON.PISTOL), true);
  assert.equal(canJam(WEAPON.HAMMER), false);
  assert.equal(canJam(WEAPON.MGL), false);
});

test('a forced jam sets the gun in hand to the raps that clear it, and leaves the others alone', () => {
  const p = createPlayerState();
  spawnState(p, 0, 0, 0, 0, WEAPON.RIFLE);
  assert.equal(forceJam(p), null);
  assert.equal(p.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
  assert.equal(p.jam[WEAPON.PISTOL], 0);
});

test('a forced jam is refused with the reason for a gun that cannot jam, and changes nothing', () => {
  const p = createPlayerState();
  spawnState(p, 0, 0, 0, 0, WEAPON.HAMMER);
  assert.equal(forceJam(p), 'esta arma não trava');
  assert.equal(p.jam[WEAPON.HAMMER], 0);
  p.weapon = WEAPON.MGL;
  assert.equal(forceJam(p), 'esta arma não trava');
  assert.equal(p.jam[WEAPON.MGL], 0);
});

test('a forced jam is refused with an empty magazine or during a reload, as the match never rolls then', () => {
  const p = createPlayerState();
  spawnState(p, 0, 0, 0, 0, WEAPON.RIFLE);
  p.mag[WEAPON.RIFLE] = 0;
  assert.notEqual(forceJam(p), null);
  assert.equal(p.jam[WEAPON.RIFLE], 0);
  p.mag[WEAPON.RIFLE] = 10;
  p.reload = 5;
  assert.notEqual(forceJam(p), null);
  assert.equal(p.jam[WEAPON.RIFLE], 0);
});

test('a gun that just jammed plays the jam, its last rap the clear', () => {
  assert.equal(jamCue(state([0, 0, 0]), state([0, 0, JAM_RAPS_TO_CLEAR])), 'jam');
  assert.equal(jamCue(state([0, 0, 1]), state([0, 0, 0], 9)), 'jamClear');
});

test('a rap that leaves the gun jammed plays a rap, and a command that changes no jam plays nothing', () => {
  assert.equal(jamCue(state([0, 0, 3], 0), state([0, 0, 2], 12)), 'rap');
  assert.equal(jamCue(state([0, 0, 3], 0), state([0, 0, 3], 0)), null, 'no change, no sound');
  assert.equal(jamCue(state([0, 0, 0], 0), state([0, 0, 0], 12)), null, 'a rap on a working gun is not a jam rap');
});

test('a forced jam holds the trigger, each rap spends no round, and the sixth clears it before the gun fires again', () => {
  const world = floor();
  const p = spawnWalker(world, 0, 0, 0, WEAPON.RIFLE, 60);
  for (let i = 0; i < 120; i++) step(world, p, 0); // the deploy after the spawn runs out
  const rounds = p.mag[WEAPON.RIFLE];
  assert.equal(forceJam(p), null);

  const cues: (string | null)[] = [];
  for (let rap = 0; rap < JAM_RAPS_TO_CLEAR; rap++) {
    for (let i = 0; i < JAM_RAP_MIN_TICKS; i++) step(world, p, 0);
    const before = jamStateOf(p);
    assert.equal(step(world, p, BTN.ATTACK), false, 'a press on a jammed gun fires nothing');
    cues.push(jamCue(before, p));
    assert.equal(p.mag[WEAPON.RIFLE], rounds, 'no round is spent while it is jammed');
  }
  assert.deepEqual(cues, [...Array(JAM_RAPS_TO_CLEAR - 1).fill('rap'), 'jamClear']);
  assert.equal(p.jam[WEAPON.RIFLE], 0);

  step(world, p, 0);
  assert.equal(step(world, p, BTN.ATTACK), true, 'the cleared gun fires on the next press');
  assert.equal(p.mag[WEAPON.RIFLE], rounds - 1);
});

/** A walker standing on the floor with the first deploy done, ready to pull the trigger. */
function readyWalker(world: CollisionWorld, weapon: WeaponId = WEAPON.RIFLE): PlayerState {
  const p = spawnWalker(world, 0, 0, 0, weapon, 60);
  for (let i = 0; i < 120; i++) step(world, p, 0);
  return p;
}

/** One command as the explorer runs it in sempre: the forced jam first, then the command. Returns the shot and the sound. */
function pullAlways(world: CollisionWorld, p: PlayerState): { fired: boolean; cue: string | null } {
  const before = jamStateOf(p);
  const cmd: Cmd = { seq: p.tick, buttons: BTN.ATTACK, yaw: 0, pitch: 0, weapon: 0, interp: 0 };
  jamPull('always', p, cmd);
  const shot = applyCmd(world, p, cmd, 1, jamRules('always'));
  return { fired: shot !== null, cue: jamCue(before, p) };
}

test('in sempre a trigger pull of a ready gun jams it instead of firing, and plays the jam', () => {
  const world = floor();
  const p = readyWalker(world);
  const rounds = p.mag[WEAPON.RIFLE];
  step(world, p, 0);
  assert.deepEqual(pullAlways(world, p), { fired: false, cue: 'jam' });
  assert.equal(p.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR, 'the pull that jams is not also a rap');
  assert.equal(p.mag[WEAPON.RIFLE], rounds, 'and it spends no round');
});

test('in sempre the raps clear the jam, and the next ready pull jams again', () => {
  const world = floor();
  const p = readyWalker(world);
  step(world, p, 0);
  const cues: (string | null)[] = [pullAlways(world, p).cue];
  for (let rap = 0; rap < JAM_RAPS_TO_CLEAR; rap++) {
    for (let i = 0; i < JAM_RAP_MIN_TICKS; i++) step(world, p, 0);
    const before = jamStateOf(p);
    // a rap is a fresh press on a jammed gun, so jamPull leaves it alone
    assert.equal(jamPull('always', p, { buttons: BTN.ATTACK, weapon: 0 }), false);
    applyCmd(world, p, { seq: p.tick, buttons: BTN.ATTACK, yaw: 0, pitch: 0, weapon: 0, interp: 0 }, 1, jamRules('always'));
    cues.push(jamCue(before, p));
  }
  assert.deepEqual(cues, ['jam', ...Array(JAM_RAPS_TO_CLEAR - 1).fill('rap'), 'jamClear']);
  assert.equal(p.jam[WEAPON.RIFLE], 0);
  for (let i = 0; i < JAM_RAP_MIN_TICKS; i++) step(world, p, 0);
  assert.deepEqual(pullAlways(world, p), { fired: false, cue: 'jam' });
});

test('sempre jams only the pulls that would fire: not during cooldown, a reload, an empty magazine, a pull that is held, or the hammer', () => {
  const world = floor();
  const p = readyWalker(world);
  p.nextFire = p.tick + 50;
  assert.equal(pullWouldFire(p, true), false, 'cooldown');
  assert.equal(jamPull('always', p, { buttons: BTN.ATTACK, weapon: 0 }), false);
  assert.equal(p.jam[WEAPON.RIFLE], 0);

  p.nextFire = 0;
  p.reload = 3;
  assert.equal(jamPull('always', p, { buttons: BTN.ATTACK, weapon: 0 }), false, 'reloading');
  p.reload = 0;
  p.mag[WEAPON.RIFLE] = 0;
  assert.equal(jamPull('always', p, { buttons: BTN.ATTACK, weapon: 0 }), false, 'empty magazine');
  p.mag[WEAPON.RIFLE] = 10;
  const pistol = readyWalker(floor(), WEAPON.PISTOL);
  assert.equal(weaponDef(WEAPON.PISTOL).auto, false, 'the pistol is semi-automatic');
  pistol.attackHeld = true;
  assert.equal(pullWouldFire(pistol, true), false, 'a held pull on a semi-automatic gun is no new pull');

  const hammer = readyWalker(floor(), WEAPON.HAMMER);
  assert.equal(jamPull('always', hammer, { buttons: BTN.ATTACK, weapon: 0 }), false, 'the hammer never jams');
  assert.equal(hammer.jam[WEAPON.HAMMER], 0);
});

test('the random and never modes never force a jam on a pull', () => {
  const world = floor();
  const p = readyWalker(world);
  assert.equal(jamPull('random', p, { buttons: BTN.ATTACK, weapon: 0 }), false);
  assert.equal(jamPull('never', p, { buttons: BTN.ATTACK, weapon: 0 }), false);
  assert.equal(p.jam[WEAPON.RIFLE], 0);
});

test('without the attack button a command forces nothing in sempre', () => {
  const world = floor();
  const p = readyWalker(world);
  assert.equal(jamPull('always', p, { buttons: 0, weapon: 0 }), false);
  assert.equal(p.jam[WEAPON.RIFLE], 0);
});

test('sempre lets a simultaneous reload and attack start the reload', () => {
  const world = floor();
  const p = readyWalker(world);
  p.mag[p.weapon]--;
  const cmd: Cmd = { seq: p.tick, buttons: BTN.RELOAD | BTN.ATTACK, yaw: 0, pitch: 0, weapon: 0, interp: 0 };
  assert.equal(jamPull('always', p, cmd), false);
  assert.equal(applyCmd(world, p, cmd, 1, jamRules('always')), null);
  assert.ok(p.reload > 0);
  assert.equal(p.jam[p.weapon], 0);
});

test('sempre leaves the outgoing gun clear on an attack with a weapon switch', () => {
  const world = floor();
  const p = readyWalker(world);
  const cmd: Cmd = { seq: p.tick, buttons: BTN.ATTACK, yaw: 0, pitch: 0, weapon: 2, interp: 0 };
  assert.equal(jamPull('always', p, cmd), false);
  assert.equal(applyCmd(world, p, cmd, 1, jamRules('always')), null);
  assert.equal(p.weapon, WEAPON.PISTOL);
  assert.equal(p.jam[WEAPON.RIFLE], 0);
  assert.equal(p.jam[WEAPON.PISTOL], 0);
});
