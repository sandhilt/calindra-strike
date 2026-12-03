import { describe, it, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN, CollisionWorld, MapBuilder, SLIDE_MIN_SPEED, SLIDE_STAMINA_COST, STAMINA_MAX, STANCE, TICK_MS, WEAPON,
  applyCmd, createPlayerState, getMaps, spawnState,
  type Cmd, type MapDef, type WeaponId, NO_JAMS,
  JAM_CHANCE_PER_SHOT, JAM_RAPS_TO_CLEAR, JAM_RAP_MIN_TICKS, jamRoll,
} from '../../shared/src/index.ts';
import { ActionOverlay } from '../mcp/actions.ts';
import * as actions from '../mcp/actions.ts';

const cmd = (buttons = 0, seq = 1): Cmd => ({ seq, buttons, yaw: 0, pitch: 0, weapon: 0, interp: 0 });
function player(weapon: WeaponId = WEAPON.SNIPER) {
  const s = createPlayerState();
  s.weapon = weapon;
  s.onGround = true;
  return s;
}
const pressed = (c: Cmd, b: number) => (c.buttons & b) !== 0;

test('crouch is latched on every cmd, even without a player snapshot', () => {
  const o = new ActionOverlay();
  o.crouch = true;
  assert.ok(pressed(o.apply(cmd(), null), BTN.DUCK));
  assert.ok(pressed(o.apply(cmd(), player()), BTN.DUCK));
  o.crouch = false;
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.DUCK));
  assert.ok(pressed(o.apply(cmd(BTN.DUCK), player()), BTN.DUCK), 'keeps the brain duck');
});

test('apply does not mutate the incoming cmd', () => {
  const o = new ActionOverlay();
  o.crouch = true;
  const input = cmd();
  o.apply(input, player());
  assert.equal(input.buttons, 0);
});

test('jump pulses JUMP on exactly one apply', () => {
  const o = new ActionOverlay();
  o.requestJump();
  assert.ok(pressed(o.apply(cmd(), player()), BTN.JUMP));
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.JUMP));
});

test('jump is dropped, not queued, when airborne', () => {
  const o = new ActionOverlay();
  const s = player();
  s.onGround = false;
  o.requestJump();
  assert.ok(!pressed(o.apply(cmd(), s), BTN.JUMP));
  s.onGround = true;
  assert.ok(!pressed(o.apply(cmd(), s), BTN.JUMP));
});

test('zoom presses once and only presses again after the server acknowledged that press', () => {
  const o = new ActionOverlay();
  const s = player();
  o.zoom = 1;
  assert.ok(pressed(o.apply(cmd(0, 1), s), BTN.ATTACK2));
  // high latency: no snapshot has caught up for a long time, so never repeat on a timer
  for (let seq = 2; seq <= 200; seq++) assert.ok(!pressed(o.apply(cmd(0, seq), s), BTN.ATTACK2), 'seq ' + seq);
  o.ack = 0;
  assert.ok(!pressed(o.apply(cmd(0, 201), s), BTN.ATTACK2));
  o.ack = 1; // snapshot now reflects the press; scope still not at 1, so press again
  assert.ok(pressed(o.apply(cmd(0, 202), s), BTN.ATTACK2));
  assert.ok(!pressed(o.apply(cmd(0, 203), s), BTN.ATTACK2));
});

test('zoom never presses once the snapshot shows the wanted level', () => {
  const o = new ActionOverlay();
  const s = player();
  s.zoom = 1;
  o.zoom = 1;
  for (let i = 0; i < 40; i++) assert.ok(!pressed(o.apply(cmd(), s), BTN.ATTACK2));
});

test('zoom cycles 1 to 2 and wraps 2 to 0 with a single press each', () => {
  const up = new ActionOverlay();
  const s = player();
  s.zoom = 1;
  up.zoom = 2;
  assert.ok(pressed(up.apply(cmd(), s), BTN.ATTACK2));
  const off = new ActionOverlay();
  s.zoom = 2;
  off.zoom = 0;
  assert.ok(pressed(off.apply(cmd(), s), BTN.ATTACK2));
});

test('a manual zoom strips the brain auto-scope; null leaves it', () => {
  const manual = new ActionOverlay();
  const s = player();
  s.zoom = 1;
  manual.zoom = 1;
  assert.ok(!pressed(manual.apply(cmd(BTN.ATTACK2), s), BTN.ATTACK2));
  const auto = new ActionOverlay();
  assert.ok(pressed(auto.apply(cmd(BTN.ATTACK2), s), BTN.ATTACK2));
});

test('the hammer never gets ATTACK2 from zoom', () => {
  const o = new ActionOverlay();
  o.zoom = 1;
  for (let i = 0; i < 40; i++) assert.ok(!pressed(o.apply(cmd(), player(WEAPON.HAMMER)), BTN.ATTACK2));
});

test('a heavy swing holds ATTACK2 without ATTACK for its time, dropping the pilot trigger', () => {
  const o = new ActionOverlay();
  o.requestFire(TICK_MS * 2, true);
  for (let seq = 1; seq <= 2; seq++) {
    const c = o.apply(cmd(BTN.ATTACK, seq), player(WEAPON.HAMMER));
    assert.ok(pressed(c, BTN.ATTACK2), 'seq ' + seq);
    assert.ok(!pressed(c, BTN.ATTACK), 'ATTACK would turn it into a light swing');
  }
  assert.ok(!pressed(o.apply(cmd(0, 3), player(WEAPON.HAMMER)), BTN.ATTACK2));
});

test('a heavy swing is cancelled by leaving the hammer, so ATTACK2 never reaches a scope', () => {
  const o = new ActionOverlay();
  o.requestFire(1000, true);
  o.requestWeapon(1);
  const s = player(WEAPON.HAMMER);
  s.primary = WEAPON.SNIPER;
  assert.ok(!pressed(o.apply(cmd(0, 1), s), BTN.ATTACK2));
  assert.ok(!pressed(o.apply(cmd(0, 2), s), BTN.ATTACK2), 'stale snapshot');
  assert.ok(!pressed(o.apply(cmd(0, 3), player(WEAPON.SNIPER)), BTN.ATTACK2));
});

test('a heavy swing asked for after leaving the hammer is dropped until the server acknowledges the switch', () => {
  const o = new ActionOverlay();
  const stale = player(WEAPON.HAMMER);
  o.requestWeapon(1);
  o.apply(cmd(0, 1), stale);
  assert.equal(o.leavingHammer(), true);
  o.requestFire(1000, true);
  assert.ok(!pressed(o.apply(cmd(0, 2), stale), BTN.ATTACK2));
  o.ack = 1;
  assert.equal(o.leavingHammer(), false);
});

test('asking for the hammer already in hand does not drop a heavy swing', () => {
  const o = new ActionOverlay();
  o.requestWeapon(3);
  o.requestFire(1000, true);
  assert.ok(pressed(o.apply(cmd(0, 1), player(WEAPON.HAMMER)), BTN.ATTACK2));
  assert.ok(pressed(o.apply(cmd(0, 2), player(WEAPON.HAMMER)), BTN.ATTACK2));
});

test('a heavy swing presses nothing once the snapshot shows another weapon', () => {
  const o = new ActionOverlay();
  o.requestFire(1000, true);
  assert.ok(!pressed(o.apply(cmd(0, 1), player(WEAPON.RIFLE)), BTN.ATTACK2 | BTN.ATTACK));
  assert.ok(!pressed(o.apply(cmd(0, 2), player(WEAPON.HAMMER)), BTN.ATTACK2), 'cancelled, not queued');
});

test('a plain fire replaces a pending heavy swing', () => {
  const o = new ActionOverlay();
  o.requestFire(1000, true);
  o.requestFire(TICK_MS);
  const c = o.apply(cmd(), player(WEAPON.HAMMER));
  assert.ok(pressed(c, BTN.ATTACK));
  assert.ok(!pressed(c, BTN.ATTACK2));
});

test('the sim reads the overlay command as the heavy swing', () => {
  const world = new CollisionWorld(getMaps()[0]);
  const s = createPlayerState();
  spawnState(s, 0, 0.1, 0, 0, WEAPON.RIFLE);
  s.dropping = false;
  s.weapon = WEAPON.HAMMER;
  s.deploy = 0;
  const o = new ActionOverlay();
  o.requestFire(TICK_MS, true);
  assert.equal(applyCmd(world, s, o.apply(cmd(0, 1), s), 1, NO_JAMS)?.heavy, true);
});

test('ADS holds through commands while deploying and reloading and yields to objective use', () => {
  const o = new ActionOverlay();
  const s = player(WEAPON.RIFLE);
  o.adsZoom = 1;
  s.deploy = 1;
  assert.ok(pressed(o.apply(cmd(0, 1), s), BTN.ATTACK2));
  s.deploy = 0;
  s.reload = 2;
  assert.ok(pressed(o.apply(cmd(0, 2), s), BTN.ATTACK2));
  o.use = true;
  assert.equal(o.apply(cmd(0, 3), s).buttons, BTN.USE);
  o.use = false;
  s.reload = 0;
  assert.ok(pressed(o.apply(cmd(0, 4), s), BTN.ATTACK2));
  o.adsZoom = 0;
  assert.equal(o.apply(cmd(0, 5), s).buttons, 0);
});

test('weapon switch commands clear ADS before a secondary swing can fire', () => {
  const o = new ActionOverlay();
  const s = player(WEAPON.RIFLE);
  o.adsZoom = 1;
  o.requestWeapon(3);
  const switched = o.apply(cmd(0, 1), s);
  assert.equal(switched.weapon, 3);
  assert.equal(switched.buttons & BTN.ATTACK2, 0);
  assert.equal(o.echo(s.weapon).zoom, null);
  assert.equal(o.apply(cmd(0, 2), s).buttons & BTN.ATTACK2, 0);
  o.adsZoom = 1;
  assert.equal(o.apply(cmd(0, 3), s).buttons & BTN.ATTACK2, 0);
});

test('requesting the slot already equipped keeps the ADS request', () => {
  const o = new ActionOverlay();
  const s = player(WEAPON.RIFLE);
  s.primary = WEAPON.RIFLE;
  o.adsZoom = 1;
  o.requestWeapon(1);
  const request = o.apply(cmd(0, 1), s);
  assert.equal(request.weapon, 1);
  assert.ok(pressed(request, BTN.ATTACK2));
  assert.ok(pressed(o.apply(cmd(0, 2), s), BTN.ATTACK2));
  assert.equal(o.echo(s.weapon).zoom, 1);
});

test('during the AWP bolt cycle zoom 0 cancels the re-scope and a positive level waits', () => {
  const s = player();
  s.resumeZoom = 1;
  const off = new ActionOverlay();
  off.zoom = 0;
  assert.ok(pressed(off.apply(cmd(), s), BTN.ATTACK2));
  const on = new ActionOverlay();
  on.zoom = 1;
  assert.ok(!pressed(on.apply(cmd(), s), BTN.ATTACK2));
});

test('reset forgets an unacknowledged scope press', () => {
  const o = new ActionOverlay();
  const s = player();
  o.zoom = 1;
  assert.ok(pressed(o.apply(cmd(0, 5), s), BTN.ATTACK2));
  o.reset();
  o.zoom = 1;
  assert.ok(pressed(o.apply(cmd(0, 6), s), BTN.ATTACK2));
});

test('reset clears crouch, zoom and a pending jump', () => {
  const o = new ActionOverlay();
  o.crouch = true;
  o.zoom = 2;
  o.requestJump();
  o.reset();
  const out = o.apply(cmd(), player());
  assert.equal(out.buttons, 0);
  assert.equal(o.crouch, false);
  assert.equal(o.zoom, null);
});

test('walk latches on every apply, releases on off and resets', () => {
  const o = new ActionOverlay();
  o.walk = true;
  assert.ok(pressed(o.apply(cmd(), null), BTN.WALK));
  assert.ok(pressed(o.apply(cmd(), player()), BTN.WALK));
  o.walk = false;
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.WALK));
  assert.ok(pressed(o.apply(cmd(BTN.WALK), player()), BTN.WALK));
  o.walk = true;
  o.reset();
  assert.equal(o.walk, false);
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.WALK));
});

test('reload is consumed on exactly one apply and reset clears a pending reload', () => {
  const o = new ActionOverlay();
  o.requestReload();
  assert.ok(pressed(o.apply(cmd(), player()), BTN.RELOAD));
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.RELOAD));
  o.requestReload();
  o.reset();
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.RELOAD));
});

test('weapon requests override the brain on one apply without mutating its command', () => {
  for (const request of [1, 2, 3, 4] as const) {
    const o = new ActionOverlay();
    const input = { ...cmd(), weapon: 2 };
    o.requestWeapon(request);
    assert.equal(o.apply(input, player()).weapon, request);
    assert.equal(input.weapon, 2);
    o.ack = input.seq;
    assert.equal(o.apply(input, player()).weapon, 2);
    o.requestWeapon(request);
    o.reset();
    assert.equal(o.apply(cmd(), player()).weapon, 0);
  }
});

test('weapon request suppresses stale brain switches until acknowledged and reset clears it', () => {
  const overlay = new ActionOverlay();
  overlay.requestWeapon(3);
  const brain = { ...cmd(0, 5), weapon: 2 };
  assert.equal(overlay.apply(brain, player()).weapon, 3);
  assert.equal(overlay.apply({ ...brain, seq: 6 }, player()).weapon, 0);
  overlay.ack = 5;
  assert.equal(overlay.apply({ ...brain, seq: 7 }, player()).weapon, 2);
  overlay.requestWeapon(3);
  overlay.apply({ ...brain, seq: 8 }, player());
  overlay.reset();
  assert.equal(overlay.apply(brain, player()).weapon, 2);
});

test('weaponSlots returns available slots', () => {
  const self = player(WEAPON.RIFLE);
  self.primary = WEAPON.RIFLE;
  self.lastWeapon = WEAPON.PISTOL;
  assert.deepEqual(actions.weaponSlots(self), {
    primary: WEAPON.RIFLE, secondary: WEAPON.PISTOL, hammer: WEAPON.HAMMER, last: WEAPON.PISTOL,
  });
});

test('weaponSlots hides the current weapon from last', () => {
  const self = player(WEAPON.PISTOL);
  self.lastWeapon = self.weapon;
  assert.equal(actions.weaponSlots(self).last, null);
});

test('weaponSlots hides a primary replaced by an airdrop', () => {
  const self = player(WEAPON.SNIPER);
  self.primary = WEAPON.SNIPER;
  self.lastWeapon = WEAPON.RIFLE;
  assert.equal(actions.weaponSlots(self).last, null);
});

test('manual use holds through both commands, stops movement and fire, and resets', () => {
  const o = new ActionOverlay();
  o.use = true;
  for (let seq = 1; seq <= 2; seq++) {
    const result = o.apply(cmd(BTN.FWD | BTN.RIGHT | BTN.JUMP | BTN.ATTACK | BTN.ATTACK2, seq), player());
    assert.equal(result.buttons, BTN.USE);
  }
  assert.equal(o.apply(cmd(), null).buttons & BTN.USE, 0);
  o.reset();
  assert.equal(o.apply(cmd(), player()).buttons & BTN.USE, 0);
});

/** What the server's last snapshot would show for a player running flat out. */
function sprinter() {
  const s = player(WEAPON.RIFLE);
  Object.assign(s, { sprinting: true, vx: SLIDE_MIN_SPEED + 60, stamina: STAMINA_MAX });
  return s;
}

test('sprint latches SPRINT on every cmd, even without a player snapshot, and releases', () => {
  const o = new ActionOverlay();
  o.sprint = true;
  assert.ok(pressed(o.apply(cmd(), null), BTN.SPRINT));
  assert.ok(pressed(o.apply(cmd(BTN.FWD), player()), BTN.SPRINT | BTN.FWD));
  o.sprint = false;
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.SPRINT));
});

test('lean maps each side to its own button and off releases both', () => {
  const o = new ActionOverlay();
  o.lean = 'left';
  assert.equal(o.apply(cmd(), player()).buttons, BTN.LEAN_LEFT);
  o.lean = 'right';
  assert.equal(o.apply(cmd(), player()).buttons, BTN.LEAN_RIGHT);
  o.lean = 'off';
  assert.equal(o.apply(cmd(), player()).buttons, 0);
});

test('prone latches PRONE on every cmd and releases', () => {
  const o = new ActionOverlay();
  o.prone = true;
  assert.ok(pressed(o.apply(cmd(), null), BTN.PRONE));
  assert.ok(pressed(o.apply(cmd(), player()), BTN.PRONE));
  o.prone = false;
  assert.ok(!pressed(o.apply(cmd(), player()), BTN.PRONE));
});

test('reset releases sprint, lean, prone and a pending slide', () => {
  const o = new ActionOverlay();
  o.sprint = true;
  o.lean = 'left';
  o.prone = true;
  o.requestSlide();
  o.reset();
  assert.equal(o.apply(cmd(), sprinter()).buttons, 0);
  assert.deepEqual(o.echo(), { crouch: false, walk: false, zoom: null, sprint: false, lean: 'off', prone: false });
});

test('slide presses DUCK on exactly one apply and does not mutate the incoming cmd', () => {
  const o = new ActionOverlay();
  const input = cmd(BTN.FWD | BTN.SPRINT);
  o.requestSlide();
  assert.ok(pressed(o.apply(input, sprinter()), BTN.DUCK));
  assert.equal(input.buttons, BTN.FWD | BTN.SPRINT);
  assert.ok(!pressed(o.apply(input, sprinter()), BTN.DUCK));
});

test('a slide request is dropped, not queued, when the state no longer allows it', () => {
  const o = new ActionOverlay();
  const slow = sprinter();
  slow.vx = 10;
  o.requestSlide();
  assert.ok(!pressed(o.apply(cmd(), slow), BTN.DUCK));
  assert.ok(!pressed(o.apply(cmd(), sprinter()), BTN.DUCK), 'the request is gone once the state recovers');
  o.requestSlide();
  assert.ok(!pressed(o.apply(cmd(), null), BTN.DUCK), 'no snapshot, no press');
});

test('slideBlocker names what stops a slide, and is null when it would start', () => {
  const o = new ActionOverlay();
  assert.equal(o.slideBlocker(sprinter()), null);
  const blocked = (mutate: (s: ReturnType<typeof sprinter>) => void) => {
    const s = sprinter();
    mutate(s);
    return o.slideBlocker(s);
  };
  assert.match(blocked((s) => { s.sprinting = false; }) ?? '', /Not sprinting/);
  assert.match(blocked((s) => { s.onGround = false; }) ?? '', /Not on the ground/);
  assert.match(blocked((s) => { s.slide = 5; }) ?? '', /Already sliding/);
  assert.match(blocked((s) => { s.vx = SLIDE_MIN_SPEED - 1; }) ?? '', /Too slow/);
  assert.match(blocked((s) => { s.stamina = SLIDE_STAMINA_COST - 1; }) ?? '', /Not enough stamina/);
  assert.match(blocked((s) => { s.dropping = true; }) ?? '', /dropping/);
  o.crouch = true;
  assert.match(o.slideBlocker(sprinter()) ?? '', /crouch\(false\)/);
  o.crouch = false;
  o.prone = true;
  assert.match(o.slideBlocker(sprinter()) ?? '', /prone\(false\)/);
});

test('sprintBlockers lists the latched actions that stop a sprint', () => {
  const o = new ActionOverlay();
  assert.deepEqual(o.sprintBlockers(WEAPON.RIFLE), []);
  o.walk = true;
  o.prone = true;
  assert.deepEqual(o.sprintBlockers(WEAPON.RIFLE), ['walk', 'prone']);
  o.adsZoom = 1;
  assert.deepEqual(o.sprintBlockers(WEAPON.RIFLE), ['walk', 'prone', 'zoom']);
  assert.deepEqual(o.sprintBlockers(WEAPON.SNIPER), ['walk', 'prone']);
});

/** The overlay drives the real sim, so the blocker and the sim cannot drift apart. */
describe('slide request against the movement sim', () => {
  const flat = () => {
    const b = new MapBuilder();
    b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
    const map: MapDef = { ...getMaps()[0], boxes: b.boxes };
    return new CollisionWorld(map);
  };
  let seq = 0;
  const run = (world: CollisionWorld, o: ActionOverlay, s: ReturnType<typeof createPlayerState>, ticks: number) => {
    for (let i = 0; i < ticks; i++) applyCmd(world, s, o.apply(cmd(BTN.FWD, ++seq), s), 7, NO_JAMS);
  };
  const standing = (world: CollisionWorld) => {
    const s = createPlayerState();
    spawnState(s, 0, 0.1, 0, 0, WEAPON.RIFLE);
    s.dropping = false;
    s.pitch = 0;
    run(world, new ActionOverlay(), s, 10);
    return s;
  };
  /** Requests a slide when the blocker allows it and returns what the sim did with that command. */
  const trySlide = (world: CollisionWorld, o: ActionOverlay, s: ReturnType<typeof createPlayerState>) => {
    const blocker = o.slideBlocker(s);
    if (blocker === null) o.requestSlide();
    run(world, o, s, 1);
    return { blocker, slid: s.slide > 0 };
  };

  type Sim = ReturnType<typeof createPlayerState>;
  const cases: { name: string; ticks: number; tweak?: (s: Sim) => void; slides: boolean }[] = [
    { name: 'running flat out', ticks: 40, slides: true },
    { name: 'too slow', ticks: 2, slides: false },
    { name: 'out of stamina', ticks: 40, tweak: (s) => { s.stamina = SLIDE_STAMINA_COST - 1; }, slides: false },
    { name: 'in the air', ticks: 40, tweak: (s) => { s.y = 200; s.onGround = false; }, slides: false },
  ];
  for (const { name, ticks, tweak, slides } of cases) {
    it(name + ': the blocker is null exactly when the sim starts a slide', () => {
      const world = flat();
      const o = new ActionOverlay();
      o.sprint = true;
      const s = standing(world);
      run(world, o, s, ticks);
      tweak?.(s);
      const { blocker, slid } = trySlide(world, o, s);
      assert.equal(slid, slides, String(blocker));
      assert.equal(blocker === null, slides);
      if (slides) assert.equal(s.stance, STANCE.CROUCH);
    });
  }

  it('a second slide request while sliding is refused and the sim agrees', () => {
    const world = flat();
    const o = new ActionOverlay();
    o.sprint = true;
    const s = standing(world);
    run(world, o, s, 40);
    assert.equal(trySlide(world, o, s).slid, true);
    const again = o.slideBlocker(s);
    assert.match(again ?? '', /Already sliding/);
  });
});

test('a jammed fire taps the trigger every JAM_RAP_MIN_TICKS, and the raps clear the gun before it fires again', () => {
  const b = new MapBuilder();
  b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  const world = new CollisionWorld({ ...getMaps()[0], boxes: b.boxes });
  const s = createPlayerState();
  spawnState(s, 0, 0.1, 0, 0, WEAPON.RIFLE);
  s.dropping = false;
  const rules = { weaponJam: true };
  let seed = 1;
  while (jamRoll(seed, s.tick + 1) >= JAM_CHANCE_PER_SHOT) seed++; // the first pull jams
  const o = new ActionOverlay();
  o.requestFire(2000);
  let seq = 0;
  let jammedAt = -1;
  let clearedAt = -1;
  const shotTicks: number[] = [];
  const taps: number[] = [];
  let tapLast = false;
  for (let i = 0; i < 130; i++) {
    const jammedBefore = s.jam[WEAPON.RIFLE] > 0;
    const c = o.apply(cmd(0, ++seq), s);
    const tap = pressed(c, BTN.ATTACK);
    if (jammedBefore && tap && tapLast) assert.fail('the pilot held fire on a jammed gun, which does not rap');
    if (tap && jammedBefore) taps.push(s.tick + 1);
    tapLast = tap;
    const shot = applyCmd(world, s, c, seed, rules);
    if (shot) shotTicks.push(s.tick);
    if (jammedAt < 0 && s.jam[WEAPON.RIFLE] > 0) jammedAt = s.tick;
    if (jammedAt >= 0 && clearedAt < 0 && s.jam[WEAPON.RIFLE] === 0) clearedAt = s.tick;
  }
  assert.ok(jammedAt >= 0, 'the first pull jammed');
  assert.ok(clearedAt > jammedAt, 'the taps cleared the jam');
  assert.equal(taps.length, JAM_RAPS_TO_CLEAR, 'one tap per rap');
  for (let k = 1; k < taps.length; k++) assert.equal(taps[k] - taps[k - 1], JAM_RAP_MIN_TICKS);
  assert.deepEqual(shotTicks.filter((t) => t > jammedAt && t <= clearedAt), [], 'nothing fires while jammed');
  assert.ok(shotTicks.some((t) => t > clearedAt), 'the gun fires again once cleared');
});

test('a USE hold presses fresh: after a release, and when it restarts with no command in between', () => {
  const o = new ActionOverlay();
  const self = player(WEAPON.RIFLE);
  o.use = true;
  assert.ok(pressed(o.apply(cmd(), self), BTN.USE), 'the first command presses');
  assert.ok(pressed(o.apply(cmd(), self), BTN.USE), 'the hold keeps USE down');
  o.use = false;
  assert.ok(!pressed(o.apply(cmd(), self), BTN.USE));
  o.use = true;
  assert.ok(pressed(o.apply(cmd(), self), BTN.USE), 'a new hold after a released command presses at once');

  const restarted = new ActionOverlay();
  restarted.use = true;
  assert.ok(pressed(restarted.apply(cmd(), self), BTN.USE));
  restarted.use = false;
  restarted.use = true;
  assert.ok(!pressed(restarted.apply(cmd(), self), BTN.USE), 'a restart still down releases USE for one command');
  assert.ok(pressed(restarted.apply(cmd(), self), BTN.USE), 'and then presses fresh');
});

test('a USE hold waits until the player has landed, then presses fresh', () => {
  const o = new ActionOverlay();
  const self = player(WEAPON.RIFLE);
  self.dropping = true;
  o.use = true;
  assert.ok(!pressed(o.apply(cmd(), self), BTN.USE), 'no press while dropping');
  self.dropping = false;
  assert.ok(pressed(o.apply(cmd(), self), BTN.USE));
});

test('duration fire gives burst guns fresh presses and spends multiple bursts', () => {
  const overlay = new ActionOverlay();
  const state = player(WEAPON.FREYR);
  spawnState(state, 0, 0, 0, 0, WEAPON.FREYR);
  Object.assign(state, { dropping: false, onGround: true, deploy: 0 });
  const floor = new MapBuilder();
  floor.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  const world = new CollisionWorld({ ...getMaps()[0], boxes: floor.boxes });
  const startMag = state.mag[WEAPON.FREYR];
  overlay.requestFire(500);
  let shots = 0;
  let previous = false;
  for (let seq = 1; seq <= 31; seq++) {
    const c = overlay.apply(cmd(0, seq), state);
    const attack = pressed(c, BTN.ATTACK);
    assert.ok(!(attack && previous));
    if (seq === 31) assert.equal(attack, false);
    const shot = applyCmd(world, state, c, 1, NO_JAMS);
    if (shot) {
      shots++;
      assert.equal(shot.dirs.length, 9);
    }
    previous = attack;
  }
  assert.equal(shots, 2);
  assert.equal(state.mag[WEAPON.FREYR], startMag - 6);
});

test('a held scope level is clamped to the new scope top level and kept on a gun with no scope', () => {
  assert.equal(actions.scopeRequestOn(2, WEAPON.VIDAR), 1);
  assert.equal(actions.scopeRequestOn(2, WEAPON.ULLR), 2);
  assert.equal(actions.scopeRequestOn(1, WEAPON.PISTOL), 1);
  assert.equal(actions.scopeRequestOn(null, WEAPON.ULLR), null);
});
