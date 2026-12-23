import { present } from './types.ts'
import { mkdirSync } from 'node:fs'
import type { Message, Point } from './types.ts'
// Records a golden buy on the own server, port 7467: node act-h14.ts. Output tools/video/out/novidades-upstream/match-xgold.json (film.ts replay format).
// The player lands on a shopping CTF match with a wallet big enough for a golden rifle, buys the Forja R7 golden (G flip on the
// buy menu, Enter) and fires a short burst. Prints the marks in the recording's own clock, which the clip's `from` is taken from.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION, WEAPONS } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = '7467', VIDEO = 'tools/video/out/novidades-upstream';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), kids: import('node:child_process').ChildProcess[] = [];
const RIFLE = WEAPONS.findIndex(w => w.tag.toLowerCase() === 'r7');
const env = { ...process.env, HOST: '127.0.0.1', PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'ctf', GAME_MAPS: 'shopping', WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '1', ZPC_START: '9000', ZPC_CAP: '16000', ZPC_BUY_WINDOW_SECONDS: '600' };
kids.push(spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: 'ignore' }));
const url = 'ws://127.0.0.1:' + PORT + '/ws';
for (let i = 0; i < 100; i++) {
  try {
    if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break;
  } catch {}
  await sleep(100);
}
const rows: [number, Message][] = [], marks: Record<string,number> = {};
let t0 = 0;
const now = () => performance.now(), T = () => Math.round((now() - t0)) / 1000;
const keep = (m: Message) => { t0 ||= now();
  if (m.t !== 'pong') rows.push([Math.round((now() - t0) * 10) / 10, m]);
};
function stop(msg: string): never {
  writeFileSync(VIDEO + '/match-xgold.json', JSON.stringify(rows));
  console.log(msg, 'rows', rows.length, JSON.stringify(marks));
  for (const k of kids) k.kill();
  process.exit(msg === 'error' || msg === 'time' ? 1 : 0);
};
setTimeout(() => stop('time'), 120_000);
const a = new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => {
    const w = new WebSocket(u, { headers: { Origin: o } });
    w.addEventListener('message', e => keep(JSON.parse(String(e.data))));
    return w;
  } });
try {
  await a.join({ name: 'Estagiário', color: 4, primary: 2, code: '' });
  setInterval(() => {
    try {
      a.markPresent();
    } catch {} }, 3000);
  const v = () => a.requirePlaying().view;
  for (let i = 0; i < 400 && (v()?.self?.dropping ?? true); i++) await sleep(50);
  marks.landed = T();
  // The drop lands on a roof the client does not walk on (the HUD shows a fall), so the player walks to the nearest floor spot first.
  const s0 = present(v().self), { nav } = a.requirePlaying(), start = nav.nearest(s0.x, s0.y, s0.z);
  const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.z - q.z);
  const spots = nav.reachableFrom(present(start)).filter(n => dist(n, s0) > 25 && dist(n, s0) < 60).toSorted((p, q) => p.y - q.y);
  if (spots.length === 0) {
    console.log('no floor spot from', Math.round(s0.x), Math.round(s0.y), Math.round(s0.z));
    stop('no spot');
  }
  const spot = spots[0];
  console.log('walk to', Math.round(spot.x), Math.round(spot.y), Math.round(spot.z));
  await a.setIntentWhenReady({ kind: 'moveTo', x: spot.x, z: spot.z });
  for (let i = 0; i < 500 && dist(present(v().self), spot) > 20; i++) await sleep(50);
  a.setIntent({ kind: 'idle' });
  marks.arrive = T();
  console.log('arrived', JSON.stringify(v().self).slice(0, 200));
  await sleep(4600);
  console.log('rifle index', RIFLE, WEAPONS[RIFLE].name);
  marks.buy = T();
  const ans = await a.buy(WEAPONS[RIFLE].id, true);
  marks.bought = T();
  console.log('buy', JSON.stringify(ans));
  await sleep(700);
  marks.fire = T();
  a.fire(700);
  await sleep(1500);
  marks.fired = T();
  console.log('weapon', v()?.self?.weapon, 'zpc', v()?.wallet ?? '?');
  await sleep(2500);
  writeFileSync(VIDEO + '/gold-marks.json', JSON.stringify(marks));
  stop('ok');
} catch (e) {
  console.log(e);
  stop('error');
}
