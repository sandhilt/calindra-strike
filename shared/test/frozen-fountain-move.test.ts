import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BTN, CollisionWorld, STANCE, WEAPON, applyCmd, createPlayerState, getMaps, spawnState, type MapDef, type PlayerState, NO_JAMS } from '../src/index.ts';

/** Floors of the Christmas fountain (units): the lower ice, the top of the ring walls round it, and the upper ice on the platform. */
const LOWER_ICE = 28;
const RING_TOP = 36;
const UPPER_ICE = 108;
const PLATFORM = 106;
/** Feet rest a hair above a floor (the hull's standing offset), so floors are compared within a tenth of a unit. */
const onFloor = (y: number, floor: number): boolean => Math.abs(y - floor) < 0.1;
/** Facing: yaw 0 looks along -z, so these turn the player to walk the way named. */
const WEST = Math.PI / 2;
const EAST = -Math.PI / 2;

const natal = getMaps().find((m) => m.id === 'shopping-natal') as MapDef;
const world = new CollisionWorld(natal);
let seq = 0;

function tick(s: PlayerState, buttons = 0, yaw = 0): void {
  applyCmd(world, s, { seq: seq++, buttons, yaw, pitch: 0, weapon: 0, interp: 0 }, 1, NO_JAMS);
}

function run(s: PlayerState, ticks: number, buttons = 0, yaw = 0): void {
  for (let i = 0; i < ticks; i++) tick(s, buttons, yaw);
}

/** A player let go over (x, y, z) and settled on whatever is under it. */
function fall(x: number, y: number, z: number): PlayerState {
  const s = createPlayerState();
  spawnState(s, x, y, z, 0, WEAPON.RIFLE);
  s.dropping = false;
  s.pitch = 0;
  run(s, 180);
  return s;
}

/** A player standing still at (x, y, z), with no fall to wait out. */
function standing(x: number, y: number, z: number): PlayerState {
  const s = fall(x, y + 0.5, z);
  assert.equal(s.onGround, true);
  return s;
}

describe('the frozen fountain is a hard floor', () => {
  it('a player dropped onto the lower basin stands on the ice and never sinks into it', () => {
    const s = fall(-100, 200, -100);
    assert.ok(onFloor(s.y, LOWER_ICE), `feet at y=${s.y}`);
    assert.equal(world.slippery(s.x, s.y, s.z), true);
    assert.equal(s.onGround, true);
    run(s, 120);
    assert.ok(onFloor(s.y, LOWER_ICE), `feet at y=${s.y}`);
    assert.equal(s.onGround, true);
  });

  it('a player dropped onto the platform stands on the upper ice', () => {
    const s = fall(0, 300, 0);
    assert.ok(onFloor(s.y, UPPER_ICE), `feet at y=${s.y}`);
    assert.equal(s.onGround, true);
    assert.equal(world.slippery(s.x, s.y, s.z), true);
    assert.equal(world.slippery(s.x, s.y + 1, s.z), false);
    assert.equal(world.slippery(80, s.y, s.z), false);
  });

  it('a player walking across the lower basin keeps their feet on the ice until the rim', () => {
    const s = standing(-120, LOWER_ICE, -100);
    for (let i = 0; i < 200 && s.x < 100; i++) {
      tick(s, BTN.FWD, EAST);
      assert.ok(onFloor(s.y, LOWER_ICE), `feet at x=${s.x.toFixed(1)}, y=${s.y}`);
    }
    assert.ok(s.x >= 100, `walked to x=${s.x}`);
  });

  it('walking off the ice over the rim climbs onto the ring top and drops to the floor outside', () => {
    const s = standing(-120, LOWER_ICE, -100);
    let onRing = false;
    for (let i = 0; i < 400; i++) {
      tick(s, BTN.FWD, WEST);
      if (onFloor(s.y, RING_TOP) && s.onGround) onRing = true;
    }
    assert.equal(onRing, true, 'stood on the ring top');
    assert.ok(s.x < -160, `got past the ring to x=${s.x}`);
    assert.ok(onFloor(s.y, 0), 'down on the atrium floor outside');
  });

  it('a jump from the ring top lands back on the lower ice', () => {
    const s = standing(-148, RING_TOP, -100);
    let apex = s.y;
    tick(s, BTN.JUMP | BTN.FWD, EAST);
    for (let i = 0; i < 200 && s.onGround === false; i++) {
      tick(s, BTN.FWD, EAST);
      apex = Math.max(apex, s.y);
    }
    assert.ok(apex > RING_TOP + 10, `the jump left the rim (apex ${apex})`);
    run(s, 60, BTN.FWD, EAST);
    assert.ok(onFloor(s.y, LOWER_ICE), `feet at y=${s.y}`);
    assert.ok(s.x > -136, `landed inside the ring at x=${s.x}`);
  });

  it('crouching and lying down work on the ice, with the feet still on its top', () => {
    const s = standing(-100, LOWER_ICE, -100);
    run(s, 40, BTN.DUCK);
    assert.equal(s.stance, STANCE.CROUCH);
    assert.ok(onFloor(s.y, LOWER_ICE), `feet at y=${s.y}`);
    assert.equal(s.onGround, true);
    run(s, 40, 0);
    run(s, 80, BTN.PRONE);
    assert.equal(s.stance, STANCE.PRONE);
    assert.ok(onFloor(s.y, LOWER_ICE), `feet at y=${s.y}`);
    assert.equal(s.onGround, true);
  });

  it('walking off the upper ice onto the platform drops two units, not into the pool', () => {
    const s = standing(0, UPPER_ICE, -40);
    // The hull keeps its footing until its trailing edge clears the ice at x=76.
    for (let i = 0; i < 300 && s.x < 96; i++) tick(s, BTN.FWD, EAST);
    assert.ok(s.x >= 96, `reached the platform edge at x=${s.x}`);
    assert.ok(onFloor(s.y, PLATFORM), `feet at y=${s.y}`);
    assert.equal(s.onGround, true);
  });

  for (const side of [-1, 1]) {
    it(`jumps from the lower ice to the upper ice via both presents on side ${side}`, () => {
      const s = standing(side * 117, LOWER_ICE, side * -80);
      const alongSteps = side === 1 ? Math.PI : 0;
      const towardTop = side === 1 ? WEST : EAST;
      for (const [floor, yaw, approachTicks, brakeTicks] of [
        [58, alongSteps, 12, 3],
        [82, alongSteps, 9, 4],
        [UPPER_ICE, towardTop, 9, 0],
      ]) {
        run(s, approachTicks, BTN.FWD, yaw);
        tick(s, BTN.JUMP | BTN.FWD, yaw);
        assert.equal(s.onGround, false, 'left the surface with a jump');
        for (let i = 0; i < 60 && !s.onGround; i++) tick(s, BTN.FWD, yaw);
        assert.equal(s.onGround, true, `landed at y=${s.y}`);
        assert.equal(s.stance, STANCE.STAND);
        assert.ok(onFloor(s.y, floor), `expected to land at y=${floor}, got y=${s.y}`);
        // Brake on each present to leave room for the next takeoff.
        run(s, brakeTicks, BTN.BACK, yaw);
        run(s, 15);
      }
      run(s, 12, BTN.FWD, towardTop);
      assert.ok(Math.abs(s.x) < 76 && onFloor(s.y, UPPER_ICE), 'walked in from the edge of the upper ice');
    });
  }
});
