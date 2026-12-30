// Run from studio with VIDEO_STUDIO_MEDIA set. --check plays every match without sockets or files.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Game } from '../../../../server/src/game.ts';
import { BTN, RF_GROUND, TICK_RATE, WEAPON, mulberry32 } from '../../../../shared/src/index.ts';
import { media } from '../paths.ts';

const scenes = { replay: 'ctf', scope: 'ffa', round: 'gincana', drop: 'lms', team: 'tdm', lava: 'ctf' };
const at = seconds => seconds * TICK_RATE;

function record(id) {
  const lava = id === 'lava';
  const game = new Game({
    maxPlayers: 24, matchMs: 150000, podiumMs: 5000, warmupMinPlayers: lava ? 2 : 8,
    maps: [lava ? 'forja-vulcao' : 'forja'], modes: scenes[id], random: mulberry32(4),
    botFill: lava ? 10 : 0, botSkill: 0.5,
    ...(!lava && { zpc: { enabled: false, start: 0, cap: 0, buyWindowMs: 0, balanceStepMs: 0 } }),
  });
  const rows = [];
  const keep = data => rows.push([game.now(), JSON.parse(data)]);
  const join = (name, color, weapon, send = () => {}) => {
    const p = game.join(name, color, weapon, send);
    assert.equal(typeof p, 'object');
    return p;
  };
  const spectator = () => {
    const cam = game.spectate('Camera', keep);
    assert.equal(typeof cam, 'object');
    if (cam.view.kind === 'choosing') game.watch(cam, 0);
  };
  if (lava) {
    join('Observer', 0, WEAPON.RIFLE);
    spectator();
    while (game.tick < at(18)) game.update();
    game.eruptionQueue = [game.tick + 1];
    while (game.tick < at(30)) game.update();
  } else {
    const pov = join('Lia', 1, id === 'scope' ? WEAPON.SNIPER : WEAPON.RIFLE, id === 'drop' ? undefined : keep);
    const cast = [join('Caio', 2, WEAPON.RIFLE)];
    if (['team', 'drop', 'scope'].includes(id)) cast.push(join('Bia', 3, WEAPON.SMG));
    game.startMatch();
    game.update();
    if (id === 'drop') spectator();
    if (id === 'team') assert.equal(cast.filter(p => p.team === pov.team).length, 1);
    const rival = cast.find(p => p.team !== pov.team) ?? cast[0];
    const other = cast.find(p => p !== rival);
    // Set the opening marks before the first snapshot. Movement, hits, falls and loot use live server rules.
    function mark(p, x, z) {
      Object.assign(p.state, { x, y: 0, z, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0 });
    }
    mark(pov, 0, 760);
    mark(rival, id === 'team' ? 42 : 0, id === 'team' ? 548 : 605);
    if (other) mark(other, id === 'team' ? -42 : 0, id === 'team' ? 548 : id === 'scope' ? 676 : 1150);
    const drive = (p, buttons, yaw) => game.input(p, [{
      seq: game.tick, buttons, yaw, pitch: 0, weapon: 0, interp: game.now(),
    }]);
    while (game.tick < at(id === 'drop' ? 32 : 28)) {
      const t = game.tick / TICK_RATE;
      const walk = BTN.FWD | BTN.WALK;
      const fire = t >= 20 && t < 20.65;
      drive(pov, (id === 'scope' && t === 12) || (fire && ['round', 'scope', 'drop'].includes(id)) ? BTN.ATTACK : 0, 0);
      let action = 0;
      if (id === 'team' && t >= 18 && rival.state.z < 633) action = walk;
      if (['replay', 'scope', 'round'].includes(id) && t >= 19 && rival.state.z < 660) action = walk;
      if (id === 'replay' && fire) action = BTN.ATTACK;
      drive(rival, action, Math.PI);
      if (other) drive(other, id === 'team' && t >= 18.3 && other.state.z < 645 ? walk : 0, Math.PI);
      game.update();
    }
  }
  assert.equal(rows[0][1].t, 'welcome');
  verify(id, rows);
  console.log(id, rows.length, 'rows OK');
  return rows;
}

// Reject takes if a change to weapons, bot routing or timing moves a cue.
function verify(id, rows) {
  const snaps = rows.filter(([, m]) => m.t === 'snap');
  const snap = ms => snaps.find(([t]) => t === ms)[1];
  const actor = (ms, n) => snap(ms).ps.find(([player]) => player === n);
  if (id === 'lava') {
    for (const [bot, takeoff, landing] of [[4, 19600, 20250], [2, 20300, 20750]]) {
      assert.equal(actor(takeoff, bot)[2], 0);
      assert.equal(actor(takeoff + 200, bot)[6] & RF_GROUND, 0);
      assert.ok(actor(landing, bot)[6] & RF_GROUND);
      assert.equal(actor(landing, bot)[2], 40);
      assert.equal(actor(28050, bot)[2], 40);
    }
    return;
  }
  if (id === 'team') {
    assert.deepEqual(snap(20000).ps.slice(1).map(p => p[1]), [42, -42]);
    return;
  }
  const kill = rows.find(([t, m]) => t >= 20000 && t < 20100 && m.t === 'ev' && m.e.some(e => e.k === 'kill'));
  assert.ok(kill, id + ': expected a kill at 20 s');
  const event = kill[1].e.find(e => e.k === 'kill');
  if (id === 'replay') {
    assert.equal(event.to, 1);
    assert.ok(snap(17000).me && !snap(26000).me);
  }
  if (id === 'scope') {
    assert.equal(event.by, 1);
    assert.equal(event.ns, 1);
    assert.equal(event.fb, undefined);
  }
  if (id === 'round') {
    assert.equal(snap(20000).el.kind, 'playing');
    assert.equal(snap(20050).el.kind, 'pause');
    assert.equal(snap(20050).el.winner, rows.filter(([, m]) => m.t === 'roster').at(-1)[1].roster[0][3]);
  }
  if (id === 'drop') {
    const bag = [1, 0, 0, 605, WEAPON.RIFLE];
    for (const [t, m] of snaps) assert.deepEqual(m.lb, t > 20000 && t <= 30000 ? [bag] : []);
  }
}

// Serve a fresh deterministic Game per request, in simulation time. Bind before connecting so an occupied
// port can never redirect a take to another operator's server.
async function listen() {
  for (let port = 7461; port <= 7469; port++) {
    const server = createServer((req, res) => {
      const id = req.url.slice(1);
      if (!Object.hasOwn(scenes, id)) return res.writeHead(404).end();
      try { res.end(JSON.stringify(record(id))); }
      catch (error) { res.writeHead(500).end(error.stack); }
    });
    try {
      server.listen(port, '127.0.0.1');
      await once(server, 'listening');
      return server;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw Error('No free port in 7461–7469');
}

if (process.argv.includes('--check')) {
  for (const id of Object.keys(scenes)) record(id);
} else {
  const server = await listen();
  try {
    mkdirSync(media + '/probe', { recursive: true });
    for (const id of Object.keys(scenes)) {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/' + id);
      if (!response.ok) throw Error(await response.text());
      writeFileSync(media + '/probe/match-v14b' + id + '.json', await response.text());
    }
  } finally { server.close(); }
}
