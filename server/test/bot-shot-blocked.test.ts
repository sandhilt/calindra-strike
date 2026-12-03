import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, getMaps, MapBuilder, type MapDef } from '@calindra-strike/shared';
import { SHOT_BLOCKED_MARGIN_UNITS, shotBlocked } from '../src/bot.ts';

const EYE_UNITS = 64;
const TARGET_UNITS = 600;

function worldWith(build: (b: MapBuilder) => void): CollisionWorld {
  const b = new MapBuilder();
  b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  build(b);
  const map: MapDef = { ...getMaps()[0], boxes: b.boxes };
  return new CollisionWorld(map);
}

/** Yaw 0 looks along -z, so the target stands TARGET_UNITS ahead at z = -TARGET_UNITS. */
const fires = (world: CollisionWorld, pitch = 0) => !shotBlocked(world, 0, EYE_UNITS, 0, 0, pitch, TARGET_UNITS);

describe('bot holds fire into the map', () => {
  it('fires down a clear line', () => {
    assert.equal(fires(worldWith(() => {})), true);
  });

  it('holds fire at a wall between the bot and the target', () => {
    assert.equal(fires(worldWith((b) => b.add(-200, 0, -300, 200, 200, -296, 'white'))), false);
  });

  it('holds fire when the aim is low enough to clip the top of a partition', () => {
    const world = worldWith((b) => b.add(-200, 0, -300, 200, 60, -296, 'tile'));
    assert.equal(fires(world, 0), true, 'level aim clears a 60 unit partition');
    assert.equal(fires(world, -0.05), false, 'aim a few degrees low hits its top');
  });

  it('fires when the only thing hit is the target\'s own cover', () => {
    const world = worldWith((b) => b.add(-200, 0, -TARGET_UNITS + SHOT_BLOCKED_MARGIN_UNITS / 2, 200, 200, -TARGET_UNITS + SHOT_BLOCKED_MARGIN_UNITS / 2 - 4, 'crate'));
    assert.equal(fires(world), true);
  });

  it('ignores a wall behind the target', () => {
    assert.equal(fires(worldWith((b) => b.add(-200, 0, -TARGET_UNITS - 100, 200, 200, -TARGET_UNITS - 104, 'white'))), true);
  });
});
