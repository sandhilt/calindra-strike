import assert from 'node:assert/strict';
import { it } from 'node:test';
import { applyCmd, BTN, CollisionWorld, createPlayerState, getMaps, mulberry32, NO_JAMS, spawnState, TICK_MS, WEAPON, type PlayerState } from '@calindra-strike/shared';
import { BotBrain, clearCharge, kiteHeading, pickProcessGoal, pickRebooter, type BotAgent, type BotEnv } from '../src/bot.ts';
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

/** The yaw that looks from `from` at `to`, in the game's convention (see `anglesTo`). */
const facing = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(from.x - to.x, from.z - to.z);

/** Zombie process with the first ill rising or not: `calm` is the bots' view of the round before the rise. */
const navGrid = new NavGrid(world, map);
const roundEnv = (players: BotAgent[], tick: number, calm: BotEnv['calm']): BotEnv => ({
  world, nav: navGrid, tick, now: Math.round(tick * TICK_MS), mode: 'zumbi', random: () => 0.5, players, airdrops: [],
  process: { terminal, operator: null, doses: [], infected: new Map() }, calm,
});

it('a calm bot holds fire even at a zombie in plain view, and fires once the outbreak has begun', () => {
  const survivor = agent(2, 0, {});
  spawnState(survivor.state, -864, 0, -672, 0, WEAPON.RIFLE);
  survivor.state.dropping = false;
  const zombie = agent(3, 1, { x: -714, y: 0, z: -672, onGround: true, dropping: false });
  survivor.state.yaw = facing(survivor.state, zombie.state);
  const brain = new BotBrain(0.5);
  const fires = (calm: BotEnv['calm'], from: number, to: number): boolean => {
    let fired = false;
    for (let tick = from; tick < to; tick++) {
      const cmd = brain.think(survivor, roundEnv([survivor, zombie], tick, calm));
      fired ||= (cmd.buttons & BTN.ATTACK) !== 0;
      applyCmd(world, survivor.state, cmd, survivor.id, NO_JAMS);
    }
    return fired;
  };
  assert.equal(fires({}, 1, 300), false, 'calm');
  // The calm roaming walked the bot off; put it back facing the zombie for the fight.
  Object.assign(survivor.state, { x: -864, z: -672, yaw: facing(survivor.state, zombie.state) });
  assert.equal(fires(undefined, 300, 600), true, 'after the rise');
});

it('a calm bot steps away from the first ill, and does not walk back at once', () => {
  const cougher = agent(4, 0, { x: -864, y: 0, z: -672, onGround: true, dropping: false, coughing: true, rooted: true });
  const bot = agent(5, 0, { x: -800, y: 0, z: -672, onGround: true, dropping: false });
  const brain = new BotBrain(0.5);
  const gap = () => Math.hypot(bot.state.x - cougher.state.x, bot.state.z - cougher.state.z);
  const start = gap();
  for (let tick = 1; tick <= 60; tick++) {
    applyCmd(world, bot.state, brain.think(bot, roundEnv([bot, cougher], tick, { cougher: cougher.state })), bot.id, NO_JAMS);
  }
  assert.ok(gap() > start + 60, `${start} then ${gap()}`);
});

it('a rooted bot stands still and decides nothing', () => {
  const bot = agent(6, 0, { x: -864, y: 0, z: -672, onGround: true, dropping: false, rooted: true });
  const zombie = agent(7, 1, { x: -714, y: 0, z: -672, onGround: true, dropping: false });
  const brain = new BotBrain(0.5);
  for (let tick = 1; tick <= 120; tick++) {
    const cmd = brain.think(bot, roundEnv([bot, zombie], tick, undefined));
    assert.equal(cmd.buttons, 0, `tick ${tick}`);
  }
});
