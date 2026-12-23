import { mkdirSync } from 'node:fs'
import type { Message } from './types.ts'
// Records a scripted Christmas match on a throwaway server (port 7462): three players in festive kits on shopping-natal.
// node record-natal.ts -> tools/video/out/novidades-upstream/match-xnatal.json, rows [ms, message] in the format film.ts replays.
// Players drop, switch to the hammer (its swing reaches 80 units), then walk to the stand line one at a time, each walk
// picked so its straight path keeps 100 units from the players already standing. Then they raise their guns and stay still.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = 7462, SECS = 300;
const OUT = 'tools/video/out/novidades-upstream/match-xnatal.json';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), kids: import('node:child_process').ChildProcess[] = [];
const PLAYERS = [
{ name: 'Noel', color: 3 },  // Santa hat and beard
{ name: 'Comet', color: 5 }, // reindeer antlers and red nose
{ name: 'Bia', color: 7 },   // elf hat and scarf
];
const CAM = { x: 0, y: 60, z: 330 };
const SPOTS = [-180, -120, -60, 0, 60, 120, 180].map(x => [x, 250]);
const env = { ...process.env, HOST: '127.0.0.1', PORT: '' + PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'ffa', GAME_MAPS: 'shopping-natal', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '0' };
for (let i = 0; i < 100; i++) {
  try {
    await fetch('http://127.0.0.1:' + PORT + '/health');
    await sleep(200);
  } catch { break;
  } }
kids.push(spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: 'ignore' }));
const url = 'ws://127.0.0.1:' + PORT + '/ws';
for (let i = 0; i < 600; i++) {
  try {
    if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break;
  } catch {}
  await sleep(100);
}
const rows: [number, Message][] = [];
let t0 = 0;
const keep = (m: Message) => {
  const now = performance.now(); t0 ||= now;
  if (m.t !== 'pong') rows.push([Math.round((now - t0) * 10) / 10, m]);
};
function stop(msg: string): never {
  writeFileSync(OUT, JSON.stringify(rows));
  console.log('natal', msg, 'rows', rows.length, 'snaps', rows.filter(([, m]) => m.t === 'snap').length);
  for (const k of kids) k.kill();
  process.exit(msg === 'error' || msg === 'time' ? 1 : 0);
};
setTimeout(() => stop('time'), SECS * 1000);
const mk = () => new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => new WebSocket(u, { headers: { Origin: o } }) });
// A spectator feed, not a player's: a player's own feed leaves that player out of its snapshot list (the client draws no avatar for itself).
const cam = new WebSocket(url, { headers: { Origin: ORIGIN } });
cam.onopen = () => cam.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }));
cam.onmessage = e => {
  const m = JSON.parse(String(e.data));
  keep(m);
  if (m.t === 'welcome' && m.spectator?.kind === 'choosing') cam.send(JSON.stringify({ t: 'watch', team: 0 }));
};
setInterval(() => cam.readyState === 1 && cam.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000);
const self = (s: GameSession) => s.requirePlaying().view?.self;
const landed = async (s: GameSession) => {
  for (let i = 0; i < 3000; i++) {
    const me = self(s);
    if (me && !me.dropping) return me;
    await sleep(20);
  }
  throw new Error('no landed self');
};
const segDist = ([px, pz]: number[], [ax, az]: number[], [bx, bz]: number[]) => {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
  let u = L ? ((px - ax) * dx + (pz - az) * dz) / L : 0;
  u = Math.max(0, Math.min(1, u));
  return Math.hypot(px - (ax + u * dx), pz - (az + u * dz));
};
async function walk(s: GameSession, [x, z]: number[]) {
  await s.setIntentWhenReady({ kind: 'moveTo', x, z }).catch(() => {});
  for (let i = 0; i < 5000; i++) {
    const me = self(s);
    if (me && !me.dropping && Math.hypot(me.x - x, me.z - z) < 40) return;
    await sleep(20);
  }
  throw new Error('never arrived ' + x + ',' + z);
}
try {
  const actors: [GameSession, typeof PLAYERS[number]][] = [];
  for (const p of PLAYERS) {
    const s = mk();
    await s.join({ name: p.name, color: p.color, primary: 2, code: '' });
    setInterval(() => {
      try {
        s.markPresent();
      } catch {} }, 3000);
    actors.push([s, p]);
  }
  // The hammer from the drop on: a gun in hand fires at anyone in sight while walking.
  for (const [s] of actors) for (let i = 0; i < 300; i++) {
    try {
      s.switchWeapon('hammer'); break;
    } catch {
      await sleep(100);
    } }
  const standing: number[][] = [];
  for (const [s, p] of actors) {
    const me = await landed(s);
    const free = SPOTS.filter(([x, z]) => standing.every(([qx, qz]) => Math.hypot(qx - x, qz - z) >= 120));
    let best = null, score = -1;
    for (const spot of free) {
      const clear = Math.min(Infinity, ...standing.map(q => segDist([q[0], q[1]], [me.x, me.z], spot)));
      const s2 = Math.min(clear, Infinity);
      if (s2 > score) {
        score = s2;
        best = spot;
      } }
    if (!best) best = free[0];
    console.log(p.name, 'lands at', Math.round(me.x), Math.round(me.z), 'walks to', best, 'clear', Math.round(score));
    try {
      await walk(s, best);
    } catch (e) {
      console.log(String(e));
    }
    standing.push(best);
    s.setIntent({ kind: 'idle' });
    s.aim({ x: CAM.x, y: CAM.y, z: CAM.z });
    console.log(p.name, 'stands at', self(s)?.x, self(s)?.z);
  }
  for (const [s] of actors) {
    try {
      s.switchWeapon('primary');
    } catch (e) {
      console.log('switch failed', String(e));
    } }
  await sleep(8000);
  stop('ok');
} catch (e) {
  console.log(e);
  stop('error');
}
