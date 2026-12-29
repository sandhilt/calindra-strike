import assert from 'node:assert/strict';
import { it } from 'node:test';
import { CollisionWorld, PLAYER_RADIUS, STAND_HEIGHT, getMaps, inSupplyReach } from '../src/index.ts';

// The gift-box stands are Shopping Valhalla features. The two maps of processo zumbi have a pair each.
for (const map of getMaps()) {
  if (!map.id.startsWith('shopping') && map.id !== 'servidores' && map.id !== 'base') {
    it(`${map.id} has no supply stands`, () => {
      assert.deepEqual(map.supplies, []);
    });
    continue;
  }
  it(`places two mirrored supply stands with a walkable spot in reach in ${map.id}`, () => {
    assert.equal(map.supplies.length, 2);
    const [north, south] = map.supplies;
    assert.ok(south.x === -north.x && south.y === north.y && south.z === -north.z, 'mirrored through the centre (0 and -0 are equal here)');

    const world = new CollisionWorld(map);
    for (const stand of map.supplies) {
      // The stand's floor is the deck; the dais under it lifts a player standing on it onto its top.
      const standing = world.groundBelow(stand.x, stand.y + 16, stand.z, PLAYER_RADIUS);
      assert.ok(standing >= stand.y && standing <= stand.y + 16, `standing height ${standing}`);
      assert.equal(world.hullOverlaps(stand.x, standing, stand.z, STAND_HEIGHT), false);
      assert.equal(inSupplyReach({ x: stand.x, y: standing, z: stand.z }, stand), true);
    }
  });
}
