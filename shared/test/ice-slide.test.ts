import assert from 'node:assert/strict';
import { it } from 'node:test';
import { BTN, CollisionWorld, getMaps, maxSpeedFor, playerMove, createPlayerState, STANCE, STANCES, TICK_DT, WALK_SPEED_MULT } from '../src/index.ts';

const shopping = getMaps().find((map) => map.id === 'shopping') ?? assert.fail('Shopping map is missing');

function flatWorld(mat: 'ice' | 'tile'): CollisionWorld {
  return new CollisionWorld({
    ...shopping, lifts: [], props: [],
    boxes: [{ min: { x: -1024, y: -16, z: -1024 }, max: { x: 1024, y: 0, z: 1024 }, mat, solid: true, shootThrough: false, visible: true }],
  });
}

const ice = flatWorld('ice');
const tile = flatWorld('tile');

function grounded(x = 0, z = 0) {
  return Object.assign(createPlayerState(), { x, z, onGround: true });
}

function move(world: CollisionWorld, s: ReturnType<typeof grounded>, ticks: number, buttons = 0): void {
  for (let i = 0; i < ticks; i++) playerMove(world, s, buttons, TICK_DT);
}

function coast(world: CollisionWorld, s: ReturnType<typeof grounded>) {
  move(world, s, 60, BTN.FWD);
  const speed = Math.hypot(s.vx, s.vz);
  const start = s.z;
  move(world, s, 180);
  assert.equal(Math.hypot(s.vx, s.vz), 0);
  return { speed, distance: start - s.z };
}

it('coasts two to three times as far on ice at the same top running speed', () => {
  const regular = coast(tile, grounded());
  const frozen = coast(ice, grounded());
  assert.equal(regular.speed, maxSpeedFor(grounded()));
  assert.equal(frozen.speed, regular.speed);
  const ratio = frozen.distance / regular.distance;
  assert.ok(ratio >= 2 && ratio <= 3, `ice: ${frozen.distance}, tile: ${regular.distance}`);
});

for (const [name, buttons, stance] of [
  ['walk', BTN.WALK, STANCE.STAND],
  ['crouch', BTN.DUCK, STANCE.CROUCH],
  ['prone', BTN.PRONE, STANCE.PRONE],
  ['crouch and walk', BTN.DUCK | BTN.WALK, STANCE.CROUCH],
] as const) {
  it(`reaches movement speed and comes to a full stop on ice in ${name}`, () => {
    const s = grounded();
    move(ice, s, 90, buttons | BTN.FWD);
    assert.equal(s.stance, stance);
    const expected = maxSpeedFor(s) * STANCES[stance].speedMult * (buttons & BTN.WALK ? WALK_SPEED_MULT : 1);
    assert.ok(Math.abs(Math.hypot(s.vx, s.vz) - expected) < 0.01, `speed: ${Math.hypot(s.vx, s.vz)}`);
    move(ice, s, 180, buttons);
    assert.equal(Math.hypot(s.vx, s.vz), 0);
  });
}

it('keeps regular ground movement beside the unfrozen Shopping fountain', () => {
  const base = new CollisionWorld(shopping);
  const s = grounded(200, 100);
  const regular = grounded();
  move(base, s, 60, BTN.FWD);
  move(tile, regular, 60, BTN.FWD);
  assert.equal(s.vz, regular.vz);
  move(base, s, 120);
  move(tile, regular, 120);
  assert.ok(Math.abs(s.z - 100 - regular.z) < 0.001);
});

it('jumps from ice with the same airborne motion as tile', () => {
  const frozen = grounded();
  const regular = grounded();
  frozen.vz = regular.vz = -200;
  move(ice, frozen, 1, BTN.FWD | BTN.JUMP);
  move(tile, regular, 1, BTN.FWD | BTN.JUMP);
  assert.equal(frozen.onGround, false);
  assert.ok(frozen.y > 0 && frozen.vy > 0);
  move(ice, frozen, 20, BTN.FWD);
  move(tile, regular, 20, BTN.FWD);
  assert.deepEqual(frozen, regular);
});

it('keeps the sprint slide trajectory on ice and tile identical', () => {
  const frozen = grounded();
  frozen.sprinting = true;
  frozen.vz = -280;
  const regular = { ...frozen };
  move(ice, frozen, 20, BTN.DUCK);
  move(tile, regular, 20, BTN.DUCK);
  assert.ok(frozen.slide > 0);
  assert.equal(frozen.vz, regular.vz);
  assert.equal(frozen.z, regular.z);
});
