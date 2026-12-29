import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CollisionWorld, STAND_HEIGHT, getMaps, wrapAngle, type Vec3 } from '@calindra-strike/shared';
import { CALL_UNITS } from '../../shared/src/base/civilians.ts';
import { findCodeRedPost } from '../../shared/src/base/code-red.ts';
import { PAD_REACH_UNITS, PICKUP_UNITS, TANK_REACH_UNITS, withinReach } from '../../shared/src/base/helicopter-supplies.ts';
import { inSatelliteReach } from '../../shared/src/base/satellite.ts';
import { TURRET_AIM_HEIGHT_UNITS, inTurretConsoleReach, type TurretDef } from '../../shared/src/base/turrets.ts';
import { BASE_ESCAPE } from '../../shared/src/maps/base/escape.ts';
import { NavGrid, type NavNode } from '../src/nav.ts';

const map = getMaps().find((m) => m.id === 'base');
assert.ok(map, 'the base map is registered');
const world = new CollisionWorld(map);
const nav = new NavGrid(world, map);

assert.ok(map.terminal, 'the base has a terminal');
const start = nav.nearestOnFloor(map.terminal.x, map.terminal.y, map.terminal.z);
assert.ok(start, 'the terminal has a standing spot');
const reachable: readonly NavNode[] = nav.reachableFrom(start);

const position = ({ x, y, z }: Vec3): string => `${x}, ${y}, ${z}`;
const inSolid = (at: Vec3): boolean => world.hullOverlaps(at.x, at.y + 0.1, at.z, STAND_HEIGHT);

/** Whether a turret covers a zombie on `node` (in range and arc), and whether nothing stands between them. */
function shotAt(turret: TurretDef, node: NavNode): 'uncovered' | 'blocked' | 'clear' {
  const dx = node.x - turret.x;
  const dy = node.y + TURRET_AIM_HEIGHT_UNITS - turret.y;
  const dz = node.z - turret.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist > turret.range) return 'uncovered';
  if (Math.abs(wrapAngle(Math.atan2(-dx, -dz) - turret.homeYaw)) > turret.halfArc) return 'uncovered';
  // The ray stops a unit short of the aim point so the target itself is not counted as a blocker.
  return world.trace(turret.x, turret.y, turret.z, dx / dist, dy / dist, dz / dist, dist - 1) === null ? 'clear' : 'blocked';
}

test('every place a player must use has a spot on foot from the terminal within its reach and on its floor', () => {
  const usable: ReadonlyArray<readonly [string, Vec3, (node: NavNode) => boolean]> = [
    ...BASE_ESCAPE.consoles.map((c): [string, Vec3, (node: NavNode) => boolean] =>
      [`turret console ${c.side}`, c, (node) => inTurretConsoleReach(c, node)]),
    ...BASE_ESCAPE.codeRedPosts.map((post): [string, Vec3, (node: NavNode) => boolean] =>
      [`Code Red post ${post.id}`, post, (node) => findCodeRedPost([post], node) !== null]),
    ['satellite dish', BASE_ESCAPE.satellite, (node) => inSatelliteReach(BASE_ESCAPE.satellite, node)],
    ...BASE_ESCAPE.fuelTanks.map((tank): [string, Vec3, (node: NavNode) => boolean] =>
      ['fuel tank', tank, (node) => withinReach(tank, node, TANK_REACH_UNITS)]),
    ['helicopter pad', BASE_ESCAPE.helicopterPad, (node) => withinReach(BASE_ESCAPE.helicopterPad, node, PAD_REACH_UNITS)],
    ...Object.values(BASE_ESCAPE.partSpots).flat().map((spot): [string, Vec3, (node: NavNode) => boolean] =>
      ['spare part', spot, (node) => withinReach(spot, node, PICKUP_UNITS)]),
    ...BASE_ESCAPE.civilians.map((civilian): [string, Vec3, (node: NavNode) => boolean] =>
      ['civilian', civilian, (node) => withinReach(node, civilian, CALL_UNITS)]),
  ];
  for (const [name, at, canUse] of usable) {
    assert.ok(reachable.some(canUse), `no spot on foot from the terminal can use the ${name} at ${position(at)}`);
  }
});

test('every turret head is outside solids and sees at least half of the ground it covers', () => {
  const aboveGround = reachable.filter((node) => node.y >= 0);
  for (const turret of BASE_ESCAPE.turrets) {
    assert.ok(!world.overlaps(turret.x, turret.y, turret.z, turret.x, turret.y, turret.z), `${turret.id} head is inside a solid`);
    const covered = aboveGround.map((node) => shotAt(turret, node)).filter((shot) => shot !== 'uncovered');
    const clear = covered.filter((shot) => shot === 'clear').length;
    assert.ok(covered.length > 50 && clear >= covered.length / 2, `${turret.id} sees ${clear} of ${covered.length} spots`);
  }
});

test('no spare part or civilian stands inside a solid', () => {
  for (const spot of [...Object.values(BASE_ESCAPE.partSpots).flat(), ...BASE_ESCAPE.civilians]) {
    assert.ok(!inSolid(spot), `a part or civilian stands inside a solid at ${position(spot)}`);
  }
});

test('the table agrees with the map: the pad is the map escape point and the crash box is the walled base', () => {
  assert.deepEqual(BASE_ESCAPE.helicopterPad, map.escape);
  const { minX, maxX, minZ, maxZ } = map.bounds;
  const { crashBounds } = BASE_ESCAPE;
  for (const [got, want] of [[crashBounds.minX, minX], [crashBounds.maxX, maxX], [crashBounds.minZ, minZ], [crashBounds.maxZ, maxZ]]) {
    assert.ok(Math.abs(got - want) < 1e-9, `crash box ${got} differs from the base bounds ${want}`);
  }
});
