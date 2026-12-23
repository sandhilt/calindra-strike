import { mkdirSync } from 'node:fs'
import type { Message, Point } from './types.ts'
// Alternate match for the clips y26a, y26b and y26c: the Carrapeta holder stands still where it was taken, the other four
// walk to a ring around it and shoot it, the top falls at the ring's centre, the survivors shoot each other around it, and
// the survivor nearest the top walks over it. Own server on port 7465 (forja, carrapeta mode only).
// node act-h10.ts  → writes tools/video/out/novidades-upstream/match-xloose.json and prints the marks in seconds on the recording clock.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION, WEAPONS } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = '7465', VIDEO = 'tools/video/out/novidades-upstream';
const EYE = 50, R7 = WEAPONS.findIndex(w => w.tag === 'R7');
const NAMES = ['Estagiário', 'Tech lead', 'PO', 'Dev júnior', 'Designer'];
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let t0 = 0, started = false;
const rel = () => performance.now() - t0, sec = () => +(rel() / 1000).toFixed(2);
const rows: [number, Message][] = [], marks: Record<string,unknown> = {}, dead = new Set(), latest = new Map(), kills: [number, number, number, number[] | null][] = [], takes: [number,number,string][] = [], kids: import('node:child_process').ChildProcess[] = [];
const drop: { top?: Point } = {}
const names = new Map<GameSession, string>()
const idOf = (a: GameSession) => a.requirePlaying().view.id;
function stop(msg: string): never {
  writeFileSync(VIDEO + '/match-xloose.json', JSON.stringify(rows));
  console.log('xloose', msg, rows.length, 'marks', JSON.stringify(marks), 'kills', JSON.stringify(kills), 'takes', JSON.stringify(takes));
  for (const k of kids) k.kill();
  process.exit(msg === 'ok' ? 0 : 2);
};
const keep = (m: Message) => {
  if (!started) {
    started = true;
    t0 = performance.now();
  }
  if (m.t !== 'pong') rows.push([Math.round(rel() * 10) / 10, m]);
  if (m.t === 'snap') for (const p of m.ps) latest.set(p[0], [p[1], p[2], p[3]]);
  if (m.t !== 'ev') return;
  for (const e of m.e) {
    if (e.k === 'kill') {
      dead.add(e.to);
      kills.push([sec(), e.by, e.to, latest.get(e.to) ?? null]);
    }
    if (e.k === 'carrapeta' && (e.what === 'take' || e.what === 'reroll')) takes.push([sec(), e.by, e.what]);
    if (e.k === 'carrapeta' && e.what === 'lose') { drop.top = e.at;
      marks.lose = sec();
      marks.loseBy = e.by;
    }
  }
};
const url = 'ws://127.0.0.1:' + PORT + '/ws';
const env = { ...process.env, HOST: '127.0.0.1', PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'carrapeta', GAME_MAPS: 'forja', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '1200', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '0' };
kids.push(spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: 'ignore' }));
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break;
  } catch {}
  await sleep(100);
}
setTimeout(() => stop('time'), 200000);
const spec = new WebSocket(url, { headers: { Origin: ORIGIN } });
spec.onopen = () => spec.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }));
spec.onmessage = e => {
  const m = JSON.parse(String(e.data));
  keep(m);
  if (m.t === 'welcome' && m.spectator?.kind === 'choosing') spec.send(JSON.stringify({ t: 'watch', team: 0 }));
};
setInterval(() => spec.readyState === 1 && spec.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000);
const dist = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[2] - q[2]);
const ready = async (a: GameSession) => {
  for (let i = 0; i < 600; i++) {
    const s = a.requirePlaying().view.self;
    if (s && !s.dropping && s.health > 0) return;
    await sleep(50);
  }
  throw new Error('never ready ' + names.get(a));
};
const go = async (a: GameSession, x: number, z: number, near: number, maxMs = 30000) => {
  await a.setIntentWhenReady({ kind: 'moveTo', x, z });
  for (let i = 0; i < maxMs / 20; i++) {
    const s = a.requirePlaying().view.self;
    if (s && Math.hypot(s.x - x, s.z - z) < near) return true;
    await sleep(20);
  }
  console.log('never arrived', names.get(a), x, z);
  return false;
};
const join = async (name: string) => {
  const s = new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => new WebSocket(u, { headers: { Origin: o } }) });
  await s.join({ name, color: 2 + NAMES.indexOf(name), primary: WEAPONS[R7].id, code: '' });
  names.set(s,name);
  setInterval(() => {
    try {
      s.markPresent();
    } catch {} }, 3000);
  return s;
};
const actors = [];
for (const n of NAMES) actors.push(await join(n));
for (const a of actors) await ready(a);
console.log('ids', JSON.stringify(actors.map(a => [names.get(a), idOf(a)])));
for (let i = 0; i < 400 && takes.length === 0; i++) await sleep(50);
if (takes.length === 0) stop('no take');
const holderId = takes[0][1];
const H = actors.find(a => idOf(a) === holderId);
if (!H) stop('holder not among actors ' + holderId);
let others = actors.filter(a => a !== H);
marks.holderIndex = actors.indexOf(H);
H.setIntent({ kind: 'idle' });
await sleep(800);
const hp = latest.get(holderId);
if (!hp) stop('no holder position');
const nav = others[0].requirePlaying().nav;
const holderNode = nav.nearest(hp[0], hp[1], hp[2]);
if (!holderNode) stop('holder off the nav grid');
// Only the walkers that can reach the holder's region take part; the rest stand still and sit the fight out.
others = others.filter(a => {
  const s = latest.get(idOf(a));
  if (dist(s, hp) > 700) return false;
  const st = nav.nearest(s[0], s[1], s[2]);
  return !!st && nav.reachableFrom(st).some(n => n.id === holderNode.id);
});
marks.fighters = others.map(a => names.get(a));
if (others.length < 3) stop('only ' + others.length + ' walkers reach the holder');
marks.holderAt = hp.map((v: number) => Math.round(v));
// Walk toward the holder and stop about 150 units short; the pilots shoot it on the way. Walking is not interrupted:
// aim() would cancel the move.
const walks = Promise.all(others.map(a => go(a, hp[0], hp[2], 150, 25000)));
let walked = false;
walks.then(() => {
  walked = true;
});
for (let i = 0; i < 250 && !drop.top && !walked; i++) await sleep(100);
marks.walked = walked;
marks.walkEnd = sec();
const t1 = sec();
while (!drop.top && sec() - t1 < 8) {
  const p = latest.get(holderId);
  if (p) for (const a of others) if (!dead.has(idOf(a)) && (a.requirePlaying().view.self?.health ?? 0) > 0) {
    try {
      a.aim({ x: p[0], y: p[1] + EYE, z: p[2] });
      a.fire(300);
    } catch {} }
  await sleep(120);
}
const top = drop.top;
if (!top) stop('holder survived');
// The drop is T. The others fire at the nearest player until two of them die at least 3 s after the drop, so the
// deaths land after the clip 1 window; then the survivor nearest the top walks over it.
const T = Number(marks.lose);
marks.posAtLose = Object.fromEntries(actors.map(a => [names.get(a), latest.get(idOf(a)) ?? null]));
const alive = () => others.filter(a => !dead.has(idOf(a)));
const fightKills = () => kills.filter(k => k[2] !== holderId && k[0] >= T + 3 && k[3] && dist(k[3], [top.x, top.y, top.z]) < 350).length;
while (sec() < T + 3) await sleep(50);
marks.fight = sec();
while (fightKills() < 2 && sec() < T + 15) {
  const live = alive();
  for (const a of live) {
    const q = latest.get(idOf(a));
    let best = null, bd = Infinity;
    for (const b of live) if (b !== a) {
      const p = latest.get(idOf(b));
      if (p && q && dist(p, q) < bd) {
        bd = dist(p, q);
        best = p;
      } }
    if (best) {
      try {
        a.aim({ x: best[0], y: best[1] + EYE, z: best[2] });
        a.fire(300);
      } catch {} }
  }
  await sleep(120);
}
marks.fightEnd = sec();
marks.fightKills = fightKills();
if (fightKills() < 2) stop('fight too quiet');
const survivors = alive();
const topNode = nav.nearest(top.x, top.y, top.z);
const reachTop = (a: GameSession) => {
  const s = latest.get(idOf(a));
  const st = nav.nearest(s[0], s[1], s[2]);
  return !!st && !!topNode && nav.reachableFrom(st).some(n => n.id === topNode.id);
};
const reachable = survivors.filter(reachTop);
if (reachable.length === 0) stop('no survivor can reach the top');
const S = reachable.map(a => ({ a, d: dist(latest.get(idOf(a)), [top.x, top.y, top.z]) })).sort((p, q) => p.d - q.d)[0].a;
for (const a of survivors) try {
  a.setIntent({ kind: 'idle' });
} catch {}
marks.walk = sec();
go(S, top.x, top.z, 20, 12000).catch(() => {});
const w0 = sec();
const walkedIn = () => takes.find(t => t[0] >= Number(marks.walk) && t[1] === idOf(S) && t[2] === 'take');
while (!walkedIn() && sec() - w0 < 8) await sleep(30);
marks.pickup = walkedIn()?.[0] ?? null;
marks.pickupBy = !!walkedIn();
marks.posAtEnd = Object.fromEntries(actors.map(a => [names.get(a), latest.get(idOf(a)) ?? null]));
await sleep(4000);
stop(marks.pickupBy ? 'ok' : 'no pickup');
