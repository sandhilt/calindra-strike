import { mkdirSync } from 'node:fs'
import type { Message } from './types.ts'
// Records a corner peek on the own server, port 7468: node act-h15.ts. Outputs both xespiarN and xespiarF.
// Escritorio, free for all. Estagiario (the peeker) stands south of the wall end at (84, -286) facing north, Tech lead
// stands north of the wall at (112, -406), out of its sight. The peeker leans right (east) round the wall end, holds, and
// leans back. Marks are in the recording's own clock; the clip's `from` is the lean mark minus 0.6 s.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = '7468', VIDEO = 'tools/video/out/novidades-upstream';
const outside: [number, Message][] = []
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), kids: import('node:child_process').ChildProcess[] = [];
const env = { ...process.env, HOST: '127.0.0.1', PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'ffa', GAME_MAPS: 'escritorio', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0' };
const server = spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: 'ignore' });
kids.push(server);
const url = 'ws://127.0.0.1:' + PORT + '/ws';
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break;
  } catch {}
  await sleep(100);
}
const rows: [number, Message][] = [], marks: Record<string,number> = {};
let t0 = 0;
const now = () => performance.now(), T = () => Math.round(now() - t0) / 1000;
const keep = (m: Message) => { t0 ||= now();
  if (m.t !== 'pong') rows.push([Math.round((now() - t0) * 10) / 10, m]);
};
function stop(msg: string): never {
  writeFileSync(VIDEO + '/match-xespiarN.json', JSON.stringify(rows));
  writeFileSync(VIDEO + '/match-xespiarF.json', JSON.stringify(outside));
  console.log(msg, 'rows', rows.length, JSON.stringify(marks));
  for (const k of kids) k.kill();
  process.exit(msg === 'error' || msg === 'time' ? 1 : 0);
};
setTimeout(() => stop('time'), 150_000);
const actor = async (name: string, color: number, tee: boolean) => {
  const s = new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => {
      const w = new WebSocket(u, { headers: { Origin: o } });
      if (tee) w.addEventListener('message', e => keep(JSON.parse(String(e.data))));
      return w;
    } });
  await s.join({ name, color, primary: 2, code: '' });
  setInterval(() => {
    try {
      s.markPresent();
    } catch {} }, 3000);
  return s;
};
const self = (a: GameSession) => a.requirePlaying().view.self;
async function go(a: GameSession, x: number, z: number, near: number) {
  await a.setIntentWhenReady({ kind: 'moveTo', x, z });
  for (let i = 0; i < 1200; i++) {
    const s = self(a);
    if (s && Math.hypot(s.x - x, s.z - z) < near) return;
    await sleep(20);
  }
  const s = self(a);
  console.log('never arrived', name2(a), x, z, s?.x, s?.z);
}
const name2 = (a: GameSession) => (a === peek ? 'peek' : 'target');
let peek: GameSession, target: GameSession;
try {
  peek = await actor('Estagiário', 5, true);
  {
    const ws = new WebSocket(url, { headers: { Origin: ORIGIN } });
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }));
    ws.onmessage = e => {
      const m = JSON.parse(String(e.data));
      if (m.t !== 'pong') outside.push([now()-t0, m]);
      if (m.t === 'welcome' && m.spectator?.kind === 'choosing') ws.send(JSON.stringify({ t: 'watch', team: 0 }));
    };
    setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000);
  }
  target = await actor('Tech lead', 3, false);
  for (const a of [peek, target]) for (let i = 0; i < 400 && (self(a)?.dropping ?? true); i++) await sleep(50);
  await sleep(500);
  marks.landed = T();
  peek.sprint(true);
  await Promise.all([go(peek, 84, -286, 4), go(target, 112, -406, 8)]);
  peek.sprint(false);
  marks.arrived = T();
  console.log('arrived peek', self(peek)?.x, self(peek)?.z, 'target', self(target)?.x, self(target)?.z);
  peek.aim({ x: 73, y: 40, z: -420 });
  target.aim({ x: 73, y: 40, z: -279 });
  await sleep(2500);
  marks.out = T();
  peek.setLean('right');
  await sleep(1800);
  marks.back = T();
  peek.setLean('off');
  await sleep(1500);
  console.log('peek at', self(peek)?.x, self(peek)?.z, 'target at', self(target)?.x, self(target)?.z);
  stop('ok');
} catch (e) {
  console.log(e);
  stop('error');
}
