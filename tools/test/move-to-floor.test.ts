import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CollisionWorld,
  INTERP_DELAY_MS,
  NO_JAMS,
  TICK_MS,
  TICK_RATE,
  WEAPON,
  applyCmd,
  createPlayerState,
  getMap,
  getMaps,
  liftClockTick,
  spawnState,
} from '../../shared/src/index.ts';
import { NavGrid } from '../../server/src/nav.ts';
import { Pilot } from '../mcp/pilot.ts';
import { judgeMoveTo, snapToStandable, targetIsSolid } from '../mcp/session.ts';
import { welcome } from '../mcp/view.ts';

const SHOPPING = getMaps().findIndex((m) => m.id === 'shopping');
const map = getMap(SHOPPING);
const world = new CollisionWorld(map);
const nav = new NavGrid(world, map);
const GROUND = { x: -984, y: 0, z: -456 };
const MAX_SECONDS = 60;

/** A move_to as the MCP session accepts it (judgeMoveTo, the same rule as applyIntent), then the real Pilot walks it on the shared sim. */
function moveTo(x: number, z: number, y: number) {
  const start = nav.nearest(GROUND.x, GROUND.y, GROUND.z);
  assert.ok(start, 'a standing spot at the ground start');
  const verdict = judgeMoveTo(nav, world, start, x, z, y, y);
  assert.equal(verdict.kind, 'ok', `move_to ${x},${z} y=${y} is refused: ${verdict.kind}`);
  const view = welcome({
    t: 'welcome', spectators: [], id: 1, time: 0,
    roster: [[1, 'agent', 0, 0, 0]],
    match: { phase: 'live', mode: 'tdm', map: SHOPPING, endsAt: 1e12, teams: [0, 1], limit: 0, weaponJam: false },
    maxPlayers: 16, token: '', spectator: null, ready: { kind: 'confirmed' }, idleKickMs: null, idleKickWarmupMs: null,
  });
  const self = createPlayerState();
  view.self = self;
  spawnState(self, GROUND.x, GROUND.y, GROUND.z, 0, WEAPON.RIFLE);
  self.dropping = false;
  self.onGround = true;
  self.health = 100;
  const pilot = new Pilot(1, () => 0.5);
  const intent = { kind: 'moveTo' as const, x, z, y };
  pilot.setIntent(intent, self.y);
  for (let seq = 1; seq <= MAX_SECONDS * TICK_RATE && !pilot.arrived; seq++) {
    view.time = seq * TICK_MS;
    const cmd = pilot.nextCmd(view, intent, nav, world, seq);
    world.liftTick = liftClockTick(cmd.interp, INTERP_DELAY_MS, seq);
    applyCmd(world, self, cmd, 1, NO_JAMS);
  }
  return { arrived: pilot.arrived, end: { x: self.x, y: self.y, z: self.z } };
}

const mirante = map.features.flatMap((f) => (f.kind === 'landmark' && f.name.endsWith('(Mirante)') ? [f] : []));

test('a move_to to a Mirante landmark of Shopping at y=384 ends on the deck, not the ground below', () => {
  assert.ok(mirante.length >= 2, 'Shopping has at least two Mirante landmarks');
  for (const f of mirante.slice(0, 2)) {
    const walk = moveTo(f.x, f.z, 384);
    assert.ok(walk.arrived, `${f.name}: did not arrive, stopped at ${JSON.stringify(walk.end)}`);
    assert.ok(Math.abs(walk.end.y - 384) <= 24, `${f.name}: arrived at y=${walk.end.y}, asked for 384`);
  }
});

test('a move_to to (-600, -600) at y=192 on Shopping ends on the deck at 192, not the ground at 0', () => {
  const walk = moveTo(-600, -600, 192);
  assert.ok(walk.arrived, `did not arrive, stopped at ${JSON.stringify(walk.end)}`);
  assert.ok(Math.abs(walk.end.y - 192) <= 24, `arrived at y=${walk.end.y}, asked for 192`);
});

/** A landmark on a desk or a kitchen island resolves to its top, which is still that floor. */
const FURNITURE_UNITS = 40;

test('move_to with the y of a landmark resolves to that floor, on every map', () => {
  for (const mapDef of getMaps()) {
    const mapWorld = new CollisionWorld(mapDef);
    const grid = new NavGrid(mapWorld, mapDef);
    const start = grid.nodes.find((node) => node.y === 0);
    assert.ok(start, `${mapDef.id}: a ground floor start`);
    for (const f of mapDef.features) {
      // The Poleiro perches are for skydivers only.
      if (f.kind !== 'landmark' || f.name.startsWith('Poleiro')) continue;
      const verdict = judgeMoveTo(grid, mapWorld, start, f.x, f.z, f.y, f.y);
      // As applyIntent does: only a solid point is moved to a spot beside it, any other verdict refuses the call.
      const solid = targetIsSolid(mapWorld, verdict, f.x, f.z, verdict.kind === 'solid' ? verdict.end.y : f.y);
      const end = solid ? snapToStandable(grid, mapWorld, start, f.x, f.z, f.y, f.y)?.node : verdict.kind === 'ok' ? verdict.end : undefined;
      assert.ok(end, `${mapDef.id}: ${f.name} at y=${f.y} is refused (${verdict.kind})`);
      assert.ok(Math.abs(end.y - f.y) <= FURNITURE_UNITS, `${mapDef.id}: ${f.name} at y=${f.y} resolves to y=${end.y}`);
    }
  }
});

test('the landmarks of the upper floors name their floor', () => {
  const floorOf = (id: string, name: string) => {
    const floors = new Set(getMaps().find((m) => m.id === id)?.features
      .flatMap((f) => (f.kind === 'landmark' && f.name.startsWith(name) ? [f.y] : [])));
    return [...floors];
  };
  for (const id of ['shopping', 'shopping-natal']) {
    const shops = getMaps().find((m) => m.id === id)!.features.flatMap((f) => (f.kind === 'landmark' && f.name.endsWith('(Mirante)') ? [f.y] : []));
    assert.ok(shops.length > 0 && shops.every((y) => y === 384), `${id}: Mirante shops`);
    assert.deepEqual(floorOf(id, 'Suprimentos do Mirante'), [384]);
    assert.deepEqual(floorOf(id, 'Praça de alimentação'), [192]);
    assert.deepEqual(floorOf(id, 'Burguer Rei'), [192]);
    assert.deepEqual(floorOf(id, 'Escada rolante para o Mirante'), [192]);
  }
  assert.deepEqual(floorOf('escritorio', 'Mezanino'), [128]);
});
