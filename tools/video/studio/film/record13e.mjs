// unit E copy of record13.mjs with scene Y (golden buy). node record13e.mjs Y
// node record13.mjs <scene>: records one v13 match to <media>/probe/match-v13<scene>.json (rows [ms, message], as film-port replays them).
// Spectator scenes keep the feed of a camera that watches the server (record8's way). Player scenes (player: true) keep the stream of one
// GameSession player instead, so the film shows that player's own view; act-h2 did the same for the jam scene.
// Ports 7461-7469 (one scene per port at a time). The client origin is the v13 vite on 7503.
import { spawn } from 'node:child_process'; import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION, WEAPONS } from '/home/sandhilt/workspace/calindra-strike-v13/shared/src/index.ts';
import { GameSession } from '/home/sandhilt/workspace/calindra-strike-v13/tools/mcp/session.ts';

const VM = '/home/sandhilt/workspace/calindra-strike-v13', MEDIA = process.env.VIDEO_STUDIO_MEDIA ?? '/home/sandhilt/workspace/calindra-strike-video/daniel/v13';
const ORIGIN = 'http://127.0.0.1:7503', sleep = ms => new Promise(r => setTimeout(r, ms));
const ECON = { ZPC_START: '200000', ZPC_CAP: '1000000', ZPC_BUY_WINDOW_SECONDS: '600' };
const gun = tag => WEAPONS.findIndex(w => w.tag.toLowerCase() === tag);
const SHOP = { x: -876, z: -116 };

// the staged five-player buy (xbuy-bots): five of one team buy in turn where they spawn. No moveTo here or in the player scenes:
// a GameSession client that walks is dropped by the server's heartbeat within seconds, so the scenes stand still.
async function buyRun(h) {
  const W = { P: 8, S: 3, H: 4, R: 19, N: 5, L: 6, X: 27 }; // Skuld G18, Brokkr SMG, Trovao 12, Heimdall M4, Mjolnir, Ragnarok, Svalinn Firewall
  const SEQ = { Ana: ['P', 'S', 'H', 'X'], Bruno: ['N', 'L', 'R', 'P'], Caio: ['S', 'N', 'X', 'H'], Duda: ['L', 'H', 'P', 'R'], Edu: ['X', 'R', 'L', 'S'] };
  const NAMES = Object.keys(SEQ);
  // CTF balances on join: ten placeholders (five per side), the side of the first is emptied, then the five players join it
  const rivals = [];
  for (let i = 0; i < 10; i++) rivals.push({ n: 'Rival ' + (i + 1), s: await h.actor('Rival ' + (i + 1), i % 12, 2) });
  await sleep(1500);
  const side = h.teamOf(rivals[0].s, rivals[0].n);
  for (const r of rivals) if (h.teamOf(r.s, r.n) === side) r.s.close();
  await sleep(1500);
  const S = {};
  for (const [i, n] of NAMES.entries()) S[n] = await h.actor(n, i % 12, 2);
  for (const n of NAMES) await h.ready(S[n]);
  const pos = n => { const s = h.self(S[n]); return { x: s.x, z: s.z }; };
  const C = { x: NAMES.reduce((a, n) => a + pos(n).x, 0) / 5, z: NAMES.reduce((a, n) => a + pos(n).z, 0) / 5 };
  NAMES.forEach((n, i) => { const s = h.self(S[n]); S[n].aim({ x: C.x, y: s.y + 60, z: C.z }); });
  // four buys each, staggered, then a shuffle until the run-off
  const buys = NAMES.map(async (n, i) => { let t = 0.3 + i * 0.3; for (const k of SEQ[n]) { await sleep(t * 1000); const a = await S[n].buy(W[k]); console.log('buy', n, k, a.bought ? 'ok' : a.why); t += 1.2 + Math.random() * 0.8; } });
  await Promise.all(buys);
}

// a player (the recorded one) who buys the rifle and stands in the shop floor, so the HUD, the buy menu and the ZPC wallet are live
async function playerRun(h) {
  const A = await h.actor('Estagiário', 5, 2, true);
  await h.ready(A); await h.still(A);
  console.log('buy r7', JSON.stringify(await A.buy(gun('r7'))));
}

// the forced jam (act-h2 jam): fire until the rifle jams, then six ATTACK presses clear it
async function jamRun(h) {
  const A = await h.actor('Estagiário', 5, 2, true);
  await h.ready(A); await h.still(A);
  console.log('buy r7', JSON.stringify(await A.buy(gun('r7'))));
  await sleep(400); A.switchWeapon('primary'); await sleep(400);
  let jamRow = null;
  for (let i = 0; i < 6000 && jamRow === null; i++) {
    const s = h.self(A); if (!s) { await sleep(50); continue; }
    if (s.jam[s.weapon] > 0) { jamRow = h.jamRow(); break; }
    if (s.mag[s.weapon] === 0) { if (s.reserve[s.weapon] > 0) A.reload(); else await A.buy(gun('r7')); await sleep(1600); continue; }
    A.fire(110); for (let k = 0; k < 16 && h.self(A)?.jam[h.self(A).weapon] === 0; k++) await sleep(20);
  }
  if (jamRow === null) { console.log('no jam'); return; }
  console.log('jam at', (jamRow.t / 1000).toFixed(2), 'rows');
  for (let k = 0; k < 6; k++) { while (h.rel() < jamRow.t + 6000 + k * 600) await sleep(5); A.fire(100); }
  while (h.rel() < jamRow.t + 10500) await sleep(5);
  A.fire(100); await sleep(2500);
}

// unit E: the golden buy of the y29 clip. The player buys the golden Forja R7 (Fuzis, row 1) at 13.4 s of the recording, where the film's Enter is.
async function goldRun(h) {
  const A = await h.actor('Estagiário', 5, 2, true);
  await h.ready(A); await h.still(A);
  while (h.rel() < 13400) await sleep(5);
  console.log('buy golden r7', JSON.stringify(await A.buy(gun('r7'), true)));
}

const SCENES = {
  Y: { port: 7469, secs: 60, mode: 'ctf', map: 'shopping', bots: 8, env: { ...ECON, MATCH_SECONDS: '1200' }, player: true, run: goldRun },

  R: { port: 7461, secs: 150, mode: 'tdm', map: 'forja', bots: 8 },
  L: { port: 7462, secs: 200, mode: 'lms', map: 'forja', bots: 10 },
  O: { port: 7463, secs: 120, mode: 'ffa', map: 'shopping', bots: 10 },
  E: { port: 7464, secs: 310, mode: 'tdm', map: 'forja-vulcao', bots: 10, env: { MATCH_SECONDS: '300' } },
  X1: { port: 7465, secs: 100, mode: 'ctf', map: 'forja', bots: 8 },
  X2: { port: 7465, secs: 100, mode: 'defuse', map: 'forja-vulcao', bots: 8 },
  X3: { port: 7465, secs: 100, mode: 'ctf', map: 'escritorio', bots: 8 },
  X4: { port: 7465, secs: 100, mode: 'defuse', map: 'escritorio', bots: 8 },
  B: { port: 7466, secs: 60, mode: 'ctf', map: 'shopping', bots: 0, dev: false, env: { ...ECON, MATCH_SECONDS: '1200' }, run: buyRun },
  Z: { port: 7467, secs: 150, mode: 'ctf', map: 'shopping', bots: 8, env: { ...ECON, MATCH_SECONDS: '1200' }, player: true, run: playerRun },
  J: { port: 7468, secs: 90, mode: 'ctf', map: 'shopping', bots: 0, env: { ...ECON, MATCH_SECONDS: '1200' }, player: true, run: jamRun },
  V: { port: 7469, secs: 150, mode: 'ctf', map: 'shopping', bots: 8, env: { ...ECON, MATCH_SECONDS: '1200' }, player: true, run: playerRun },
};
const id = process.argv[2], S = SCENES[id];
if (!S) throw new Error('scene? one of ' + Object.keys(SCENES).join(' '));
const PORT = String(S.port), URL = 'ws://127.0.0.1:' + PORT + '/ws', OUT = MEDIA + '/probe/match-v13' + id + '.json';
const env = { ...process.env, HOST: '127.0.0.1', PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: S.mode, GAME_MAPS: S.map, WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: String(S.bots), IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '1', ...(S.env ?? {}) };
const kids = [spawn('node', ['server/src/index.ts'], { cwd: VM, env, stdio: 'ignore' })];
for (let i = 0; i < 600; i++) { try { if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break; } catch {} await sleep(100); }
// spectator scenes: one dev bot as a player starts the match (the spectator does not count); player scenes start it themselves
if (!S.player && S.dev !== false) setTimeout(() => kids.push(spawn('node', ['tools/bots.ts', '2', URL, ORIGIN], { cwd: VM, env, stdio: 'ignore' })), 1500);

const rows = []; let t0 = 0;
const keep = m => { if (m.t === 'pong') return; const now = performance.now(); t0 ||= now; rows.push([Math.round((now - t0) * 10) / 10, m]); };
let blocks = 0; const rel = () => performance.now() - t0;
const teamOf = (a, name) => a.state.view?.roster?.find(r => r[1] === name)?.[3];
const h = {
  rel, self: a => a.state.view?.self, teamOf,
  ready: async a => { for (let i = 0; i < 600; i++) { const s = h.self(a); if (s && !s.dropping) return; await sleep(50); } throw new Error('never ready'); },
  still: async a => a.setIntent({ kind: 'idle' }),
  jamRow: () => { const r = rows.findLast(([, m]) => m.t === 'ev' && m.e.some(e => e.k === 'jam' && e.on === 1)); return r ? { t: r[0] } : null; },
  async actor(name, color, primary, record = false) {
    const s = new GameSession({ url: URL, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval },
      connect: (u, o) => { const w = new WebSocket(u, { headers: { Origin: o } }); if (record) w.addEventListener('message', e => keep(JSON.parse(e.data))); return w; } });
    await s.join({ name, color, primary, code: '' });
    setInterval(() => { try { s.markPresent(); } catch {} }, 3000);
    return s;
  },
  async go(a, x, z, near, maxMs = 24000) { await a.setIntentWhenReady({ kind: 'moveTo', x, z }); for (let i = 0; i < maxMs / 20; i++) { const s = h.self(a); if (s && Math.hypot(s.x - x, s.z - z) < near) return; await sleep(20); } console.log('never arrived', x, z); },
};
if (!S.player) {
  const cam = new WebSocket(URL, { headers: { Origin: ORIGIN } });
  cam.onopen = () => cam.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }));
  cam.onmessage = e => { const m = JSON.parse(e.data); keep(m); if (m.t === 'welcome' && m.spectator?.kind === 'choosing') cam.send(JSON.stringify({ t: 'watch', team: 0 })); };
  setInterval(() => cam.readyState === 1 && cam.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000);
}
if (S.run) h.run = S.run(h).catch(e => console.log('actor failed:', e.stack));
setTimeout(() => {
  writeFileSync(OUT, JSON.stringify(rows));
  const ev = {}; for (const [, m] of rows) if (m.t === 'ev') for (const x of m.e) ev[x.k] = (ev[x.k] ?? 0) + 1;
  console.log(OUT, JSON.stringify(ev), 'rows', rows.length);
  for (const k of kids) k.kill(); process.exit(0);
}, S.secs * 1000);
