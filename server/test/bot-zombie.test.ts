import assert from 'node:assert/strict';
import { it } from 'node:test';
import { CollisionWorld, createPlayerState, getMaps, mulberry32, WEAPON, type PlayerState } from '@calindra-strike/shared';
import { clearCharge, kiteHeading, pickProcessGoal, pickRebooter, type BotAgent, type BotEnv } from '../src/bot.ts';
import { Game } from '../src/game.ts';
import { NavGrid } from '../src/nav.ts';

const map = getMaps().find((m) => m.id === 'servidores')!;
const world = new CollisionWorld(map);
const terminal = map.terminal!;
const agent = (id: number, team: number, state: Partial<PlayerState>): BotAgent => ({ id, team, alive: true, state: { ...createPlayerState(), ...state } });
const env = (players: BotAgent[], operator: number | null = null, process: Partial<NonNullable<BotEnv['process']>> = {}): BotEnv => ({
  world, nav: new NavGrid(world, map), tick: 0, now: 0, mode: 'zumbi', random: () => 0.5, players, airdrops: [],
  process: { terminal, operator, doses: [], infected: new Map(), ...process },
});

it('sends a zombie after the nearest survivor who is not coughing yet', () => {
  const zombie = agent(1, 1, {});
  const coughing = agent(2, 0, { x: 100, coughing: true });
  const fallen = agent(3, 0, { x: 50, fallen: true });
  const healthy = agent(4, 0, { x: 600 });
  assert.partialDeepStrictEqual(pickProcessGoal(zombie, env([zombie, coughing, fallen, healthy])), { x: 600 });
  assert.partialDeepStrictEqual(pickProcessGoal(zombie, env([zombie, coughing, fallen])), { x: 100 });
  assert.equal(pickProcessGoal(zombie, env([zombie, fallen])), null);
});

it('keeps survivors around the terminal and sends one to hold it', () => {
  const guard = agent(1, 0, { x: 100 });
  const operator = agent(2, 0, { x: 200 });
  const goal = pickProcessGoal(guard, env([guard, operator], 2));
  assert.ok(goal && goal.holdRadiusUnits === null);
  const ring = Math.hypot(goal.x, goal.z);
  assert.ok(ring > 80 && ring < 170, `guards ${ring} units out`);
  assert.partialDeepStrictEqual(pickProcessGoal(operator, env([guard, operator], 2)), { ...terminal, holdRadiusUnits: 84 });
});

it('sends a well infected survivor to the nearest cabinet that holds a dose', () => {
  const cabinet = map.antidotes![0];
  const clean = agent(1, 0, { x: 100 });
  const touched = agent(2, 0, { x: 100 });
  const full = agent(3, 0, { x: 100, coughing: true });
  const doses = [cabinet];
  const withMeter = (self: BotAgent, percent: number, operator: number | null = null) =>
    pickProcessGoal(self, env([self], operator, { doses, infected: new Map([[self.id, percent]]) }));
  assert.equal(withMeter(clean, 18)?.holdRadiusUnits, null, 'one claw is not worth the walk');
  assert.partialDeepStrictEqual(withMeter(touched, 54), { x: cabinet.x, z: cabinet.z, holdRadiusUnits: 56 });
  assert.equal(withMeter(full, 100)?.holdRadiusUnits, null, 'the cough is past curing');
  assert.partialDeepStrictEqual(withMeter(touched, 54, touched.id), { ...terminal }, 'the reboot comes first');
  assert.equal(pickProcessGoal(touched, env([touched], null, { infected: new Map([[touched.id, 54]]) }))?.holdRadiusUnits, null, 'no cabinet holds a dose');
});

it('picks the nearest survivor for the terminal, a healthy one first', () => {
  const near = agent(1, 0, { x: 100, coughing: true });
  const far = agent(2, 0, { x: 700 });
  assert.equal(pickRebooter([near, far], terminal), 2);
  assert.equal(pickRebooter([near], terminal), 1);
  assert.equal(pickRebooter([agent(3, 0, { fallen: true })], terminal), null);
});

it('charges straight only over clear floor', () => {
  assert.equal(clearCharge(world, { x: -864, y: 0, z: -672 }, { x: -592, y: 0, z: -672 }), true);
  assert.equal(clearCharge(world, { x: 0, y: 0, z: 100 }, { x: 0, y: 0, z: -100 }), false, 'the desk is in the way');
  assert.equal(clearCharge(world, { x: -864, y: 0, z: -672 }, { x: -864, y: 96, z: -600 }), false, 'another floor');
});

it('backs away from the zombie, and never into a wall', () => {
  const heading = kiteHeading(world, { x: -700, y: 0, z: -700 }, [{ x: -600, y: 0, z: -700 }]);
  assert.ok(heading !== null);
  assert.ok(-Math.sin(heading) * -1 > 0 || Math.abs(Math.cos(heading)) > 0.9, 'it runs away or along, not at the zombie');
});

it('takes some zombies through the ducts when a walk inside costs less', () => {
  const nav = new NavGrid(world, map);
  const at = (x: number, z: number) => nav.nearest(x, 0, z)!;
  const [from, to] = [at(-1104, 500), at(1104, -500)];
  const inRing = (path: { x: number; z: number }[]) => path.filter((n) => Math.abs(n.x) > 1056 || Math.abs(n.z) > 864).length / path.length;
  const plain = nav.findPath(from, to)!;
  const crawl = nav.findPath(from, to, undefined, 0.4)!;
  assert.ok(inRing(crawl) > 0.9 && inRing(crawl) > inRing(plain), `${inRing(plain)} then ${inRing(crawl)}`);
});

it('plays whole matches with bots on both sides: rounds end, zombies leave the ducts, someone wins', () => {
  const wins = [0, 0];
  let holds = 0;
  let turned = 0;
  for (const seed of [1, 2, 3]) {
    const game = new Game({ maxPlayers: 12, matchMs: 300_000, podiumMs: 5000, warmupMinPlayers: 2, modes: 'zumbi', maps: ['servidores'], botFill: 11, requireReady: true, random: mulberry32(seed) });
    game.join('Observer', 0, WEAPON.RIFLE, () => {});
    while (game.phase !== 'podium') {
      game.update();
      const objective = game['zombieObjective'];
      if (objective.phase === 'reboot' && objective.hold) holds++;
      turned = Math.max(turned, game['risen'].size);
    }
    wins[0] += game.teamScores[0];
    wins[1] += game.teamScores[1];
  }
  assert.ok(wins[0] + wins[1] >= 10, `only ${wins} rounds`);
  assert.ok(wins[0] > 0 && wins[1] > 0, `one side won everything: ${wins}`);
  assert.ok(holds > 0 && turned > 0);
});
