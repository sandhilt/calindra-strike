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
import { judgeMoveTo } from '../mcp/session.ts';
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
