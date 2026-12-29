import assert from 'node:assert/strict';
import { it } from 'node:test';
import { BTN, CollisionWorld, createPlayerState, getMaps, playerMove, TICK_DT } from '../src/index.ts';

const natal = getMaps().find((m) => m.id === 'shopping-natal') ?? assert.fail();
const shopping = getMaps().find((m) => m.id === 'shopping') ?? assert.fail();
const world = new CollisionWorld(natal);

it('adds a mirrored pair of ground-floor skating rinks only at Christmas', () => {
  assert.ok(!shopping.boxes.some((b) => b.mat === 'ice'));
  assert.ok(!shopping.props.some((p) => p.kind === 'plaque' && p.text === 'ice-rink'));
  const slabs = natal.boxes.filter((b) => b.mat === 'ice' && b.solid && b.max.y === 4);
  assert.deepEqual(slabs.map(({ min, max }) => [min.x, min.z, max.x, max.z]), [
    [362, -1102, 662, -882], [-662, 882, -362, 1102],
  ]);
});

for (const side of [-1, 1]) {
  const x = 512 * side, z = -992 * side;
  it(`coasts on the rink at ${x} but stops on the adjacent tile`, () => {
    function coast(start: number, y: number) {
      const state = Object.assign(createPlayerState(), { x: start, y, z, onGround: true, vz: 120 });
      for (let i = 0; i < 30; i++) playerMove(world, state, 0, TICK_DT);
      return state.vz;
    }
    assert.equal(coast(x + 200, 0), 0);
    assert.ok(coast(x, 4) > 0);
  });

  for (const dir of [-1, 1]) {
    it(`walks through the rink at ${x} in direction ${dir} without jumping`, () => {
      const state = Object.assign(createPlayerState(), { x: x - dir * 200, z, onGround: true });
      for (let i = 0; i < 120; i++) {
        playerMove(world, state, dir > 0 ? BTN.RIGHT : BTN.LEFT, TICK_DT);
        if (i === 60) assert.equal(Math.round(state.y), 4);
      }
      assert.ok((state.x - x) * dir > 170);
      assert.equal(Math.round(state.y), 0);
    });
  }
}
