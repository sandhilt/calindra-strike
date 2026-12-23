import { mkdirSync } from 'node:fs'
import type { Message } from './types.ts'
// Records a scripted kill streak on a throwaway FFA server (port 7464): node act-streak.ts
// Output tools/video/out/novidades-upstream/match-xstreak.json, rows [ms, message] of the player's own connection, replayed by film.ts with player: true.
import { spawn } from 'node:child_process';
import { openSync, writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = 7464, OUT = 'tools/video/out/novidades-upstream/match-xstreak.json', LOG = 'tools/video/out/novidades-upstream/server-streak.log';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), kids: import('node:child_process').ChildProcess[] = [];
const env = { ...process.env, HOST: '127.0.0.1', PORT: '' + PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'ffa', GAME_MAPS: 'escritorio', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '0' };
const fd = openSync(LOG, 'w');
kids.push(spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: ['ignore', fd, fd] }));
const url = 'ws://127.0.0.1:' + PORT + '/ws';
for (let i = 0; i < 150; i++) {
  try {
    if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break;
  } catch {}
  await sleep(100);
}
const rows: [number, Message][] = [], marks: Record<string,unknown> = {};
let t0 = 0;
const now = () => performance.now();
const keep = (m: Message) => {
  const n = now(); t0 ||= n;
  if (m.t !== 'pong') rows.push([Math.round((n - t0) * 10) / 10, m]);
};
const T = () => Math.round((now() - t0)) / 1000;
function stop(msg: string): never {
  writeFileSync(OUT, JSON.stringify(rows));
  console.log(msg, 'rows', rows.length, JSON.stringify(marks));
  for (const k of kids) k.kill();
  process.exit(msg === 'error' || msg === 'time' ? 1 : 0);
};
const mk = (tee: boolean) => new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval },
  connect: (u, o) => {
    const w = new WebSocket(u, { headers: { Origin: o } });
    if (tee) w.addEventListener('message', e => keep(JSON.parse(String(e.data))));
    return w;
  } });
const A = mk(true), B = mk(false), C = mk(false), D = mk(false);
const view = (s: GameSession) => s.requirePlaying().view;
const alive = (s: GameSession) => (view(s).self?.health ?? 0) > 0;
async function until<T>(fn: () => T, ms: number, label: string) {
  for (let t = 0; t < ms; t += 50) {
    const v = fn();
    if (v) return v;
    await sleep(50);
  }
  throw new Error('timeout ' + label);
}
const killsBy = (id: number) => rows.filter(([, m]) => m.t === 'ev' && m.e.some(e => e.k === 'kill' && e.by === id));
setTimeout(() => stop('time'), 150_000);
try {
  await B.join({ name: 'Alvo', color: 3, primary: 3, code: '' });
  await C.join({ name: 'Parado', color: 7, primary: 2, code: '' });
  await D.join({ name: 'Boneco', color: 9, primary: 2, code: '' });
  await A.join({ name: 'Estagiário', color: 5, primary: 3, code: '' });
  setInterval(() => {
    for (const s of [A, B, C, D]) try {
      s.markPresent();
    } catch {} }, 3000);
  await until(() => alive(A), 60_000, 'alive');
  const aid = view(A).id;
  marks.start = T();
  A.setIntent({ kind: 'hunt' });
  for (let k = 1; k <= 3; k++) {
    await until(() => {
      if (!alive(A)) throw new Error('A died');
      return killsBy(aid).length >= k;
    }, 90_000, 'kill' + k);
    marks['kill' + k] = T();
  }
  await sleep(4500);
  A.setIntent({ kind: 'idle' });
  stop('ok');
} catch (e) {
  console.log(e);
  stop('error');
}
