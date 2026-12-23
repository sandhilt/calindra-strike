import { mkdirSync } from 'node:fs'
import type { Message } from './types.ts'
// Records a scripted pick-up on a throwaway LMS server: node act-pick.ts. Output tools/video/out/novidades-upstream/match-xpick.json, rows [ms, message] like act.ts.
// The scripted player A hunts a stationary dummy B (no bots: they shoot back and would kill A), B dies and leaves a bag,
// A walks to it, stands and takes it with one press of USE. C is a second stationary dummy so the round outlives B.
import { spawn } from 'node:child_process';
import { openSync, writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = 7461, OUT = 'tools/video/out/novidades-upstream/match-xpick.json', LOG = 'tools/video/out/novidades-upstream/server-pick.log';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), kids: import('node:child_process').ChildProcess[] = [];
const env = { ...process.env, HOST: '127.0.0.1', PORT: '' + PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'lms', GAME_MAPS: 'escritorio', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '0' };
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
const T = () => Math.round(now() - t0) / 1000;
function stop(msg: string): never {
  writeFileSync(OUT, JSON.stringify(rows));
  const kinds: Record<string, number> = {};
  for (const [, m] of rows) kinds[m.t] = (kinds[m.t] ?? 0) + 1;
  const lbs = rows.filter(([, m]) => m.t === 'snap').map(([t, m]) => [t, (m.lb ?? []).map(b => b[0])] as const);
  console.log(msg, 'rows', rows.length, JSON.stringify(kinds), 'marks', JSON.stringify(marks), 'bagSeen', lbs.find(([, ids]) => ids.length)?.[0], 'bagLast', lbs.findLast(([, ids]) => ids.length)?.[0]);
  for (const k of kids) k.kill();
  process.exit(msg === 'error' || msg === 'time' ? 1 : 0);
};
const ws = new WebSocket(url, { headers: { Origin: ORIGIN } });
ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }));
ws.onmessage = e => {
  const m = JSON.parse(String(e.data));
  keep(m);
  if (m.t === 'welcome' && m.spectator?.kind === 'choosing') ws.send(JSON.stringify({ t: 'watch', team: 0 }));
};
setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000);
const mk = () => new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => new WebSocket(u, { headers: { Origin: o } }) });
const A = mk(), B = mk(), C = mk();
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
setTimeout(() => stop('time'), 170_000);
try {
  await B.join({ name: 'Alvo', color: 3, primary: 3, code: '' });
  await C.join({ name: 'Parado', color: 7, primary: 2, code: '' });
  await A.join({ name: 'Estagiário', color: 5, primary: 2, code: '' });
  setInterval(() => {
    for (const s of [A, B, C]) try {
      s.markPresent();
    } catch {} }, 3000);
  await until(() => view(A)?.elimination?.kind === 'playing' && alive(A), 90_000, 'round');
  marks.round = T();
  const bid = view(B).id;
  A.setIntent({ kind: 'hunt' });
  await until(() => alive(A) && view(A).peers.some(p => p.id === bid), 90_000, 'perceive');
  marks.perceived = T();
  const pre = new Set(view(A).loot.map(b => b.id));
  A.setIntent({ kind: 'attack', targetId: bid });
  marks.attack = T();
  const bag = await until(() => {
    if (!alive(A)) throw new Error('player A died');
    return view(A).loot.find(b => !pre.has(b.id));
  }, 90_000, 'bag');
  marks.bagAppears = T();
  marks.bagAt = [bag.x, bag.y, bag.z];
  A.setIntent({ kind: 'idle' });
  await A.setIntentWhenReady({ kind: 'moveTo', x: bag.x, z: bag.z });
  await until(() => {
    const s = view(A)?.self;
    if (!alive(A)) throw new Error('player A died on the way');
    return s && Math.hypot(s.x - bag.x, s.z - bag.z) < 30;
  }, 60_000, 'arrive');
  marks.arrive = T();
  await sleep(900);
  marks.useStart = T();
  const res = await A.use(1000);
  marks.take = T();
  console.log('use', JSON.stringify(res), 'round', view(A).elimination?.number, 'alive', view(A).elimination?.alive);
  await sleep(2500);
  stop('outcome' in res ? String(res.outcome) : 'done');
} catch (e) {
  console.log(e);
  stop('error');
}
