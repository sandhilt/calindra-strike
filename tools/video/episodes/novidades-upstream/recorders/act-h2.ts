import { present } from './types.ts'
import { mkdirSync } from 'node:fs'
import type { Message, Point } from './types.ts'
// Scripted matches for y04 (shield), the unused grenade take and y06 (jam) on the own server, port 7463.
// node x<scene>.ts; writes tools/video/out/novidades-upstream/match-x<scene>.json in the format the engine replays.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION, WEAPONS, CollisionWorld, getMaps } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

export async function run(scene: 'shield'|'gren'|'jam') {
  const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', PORT = '7463', VIDEO = 'tools/video/out/novidades-upstream';
  const sleep = (ms: number) => new Promise(r => setTimeout(r, ms)), gun = (tag: string) => present(WEAPONS.find(w => w.tag.toLowerCase() === tag)).id, kids: import('node:child_process').ChildProcess[] = [];
  let t0 = 0;
  const rel = () => performance.now() - t0;
  const ECON = { ZPC_START: '200000', ZPC_CAP: '1000000', ZPC_BUY_WINDOW_SECONDS: '600', MATCH_SECONDS: '1200' };
  // Layout on the shopping floor: holder/shooter 160 units apart on z, flat open floor (probed with h2-probe2.ts).
  const P = { H: [-876, -156], E: [-1140, 277], V1: [-876, -156], V2: [-876, -76], S: [-716, -44], CTR: [-876, -116] };
  async function shieldRun(h: typeof helpers) {
    const H = await h.actor('Estagiário', 5, 2), E = await h.actor('Tech lead', 3, 2);
    await h.ready(H);
    await h.ready(E);
    await sleep(300);
    await h.still(E);
    console.log('buy shield', JSON.stringify(await H.buy(gun('escudo'))));
    await sleep(300);
    const es = h.self(E), eye = { x: es.x, y: es.y + 50, z: es.z }, hs = h.self(H);
    const { nav } = H.requirePlaying(), start = nav.nearest(hs.x, hs.y, hs.z);
    if (!start) {
      console.log('no nav');
      process.exit(4);
    }
    const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
    const cand = nav.reachableFrom(start).filter(n => {
      const d = dist(n, es);
      return d > 300 && d < 450 && Math.abs(n.y - es.y) < 40 && clear(eye, { x: n.x, y: n.y + 50, z: n.z });
    });
    if (cand.length === 0) {
      console.log('no shield spot');
      process.exit(4);
    }
    cand.sort((a, b) => dist(a, hs) - dist(b, hs));
    console.log('spot', Math.round(cand[0].x), Math.round(cand[0].z), 'from E', Math.round(es.x), Math.round(es.z));
    await h.go(H, cand[0].x, cand[0].z, 30, 30000);
    await h.still(H);
    H.switchWeapon('pistol');
    await sleep(300);
    H.aim(eye);
    await sleep(300);
    H.setZoom(1);
    await sleep(300);
    h.mark('raise');
    E.aim(h.eyeAt(H));
    await sleep(250);
    h.mark('shoot');
    E.fire(2500);
    await sleep(2300);
    h.mark('blocks');
    console.log('blocks so far', h.blocks());
    h.mark('lower');
    H.setZoom(0);
    await sleep(900);
    H.aim(h.eyeAt(E));
    await sleep(200);
    h.mark('answer');
    H.fire(1100);
    await sleep(3500);
  }
  const cw = new CollisionWorld(map('shopping'));
  const floorY = (x: number, z: number) => {
    const t = cw.trace(x, 900, z, 0, -1, 0, 1800);
    return t ? 900 - t.t : 0;
  };
  const clear = (a: Point, b: Point) => {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz);
    return !cw.trace(a.x, a.y, a.z, dx / L, dy / L, dz / L, L - 8);
  };
  const teamOf = (a: GameSession, name: string) => a.requirePlaying().view.roster?.find(r => r[1] === name)?.[3];
  async function gren(h: typeof helpers) {
    const S = await h.actor('Tech lead', 3, 2), V1 = await h.actor('PO', 4, 2);
    // a dummy on the shooter's team takes the tie, so the second victim joins V1's team (tie joins land on team 0)
    const D = await h.actor('Dummy', 1, 2);
    const V2 = await h.actor('Dev júnior', 6, 2);
    await h.ready(S);
    await h.ready(V1);
    await h.ready(D);
    await h.ready(V2);
    await sleep(500);
    await h.still(D);
    if (teamOf(S, 'Tech lead') === teamOf(V1, 'PO') || teamOf(V2, 'Dev júnior') !== teamOf(V1, 'PO')) {
      console.log('TEAMS retry', teamOf(S, 'Tech lead'), teamOf(V1, 'PO'), teamOf(V2, 'Dev júnior'), teamOf(D, 'Dummy'));
      process.exit(3);
    }
    await h.still(S);
    console.log('buy azt', JSON.stringify(await S.buy(gun('azt'))));
    await sleep(300);
    S.switchWeapon('primary');
    await sleep(300);
    // the victims carry the shield: it never fires, so they walk in without shooting at the shooter
    console.log('shields', JSON.stringify(await V1.buy(gun('escudo'))), JSON.stringify(await V2.buy(gun('escudo'))));
    await sleep(300);
    const sp = h.self(S), eye = { x: sp.x, y: sp.y + 50, z: sp.z };
    const { nav } = S.requirePlaying(), start = nav.nearest(sp.x, sp.y, sp.z);
    if (!start) {
      console.log('no nav at spawn');
      process.exit(4);
    }
    const reach = nav.reachableFrom(start), dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
    const cand = reach.filter(n => {
      const d = dist(n, sp);
      return d > 330 && d < 470 && Math.abs(n.y - sp.y) < 40 && clear(eye, { x: n.x, y: n.y + 50, z: n.z });
    });
    let best = null;
    for (const n of cand) {
      const m = cand.find(q => {
        const d = dist(q, n);
        return d > 60 && d < 100;
      });
      if (m) {
        best = [n, m]; break;
      } }
    if (!best) {
      console.log('no spot', reach.length, cand.length);
      process.exit(4);
    }
    console.log('spots', JSON.stringify(best.map(p => [Math.round(p.x), Math.round(p.z)])), 'from', Math.round(sp.x), Math.round(sp.z));
    await Promise.all([h.go(V1, best[0].x, best[0].z, 30, 12000), h.go(V2, best[1].x, best[1].z, 30, 12000)]);
    await h.still(V1);
    await h.still(V2);
    const v1 = h.self(V1), v2 = h.self(V2), M = { x: (v1.x + v2.x) / 2, z: (v1.z + v2.z) / 2 }, My = floorY(M.x, M.z);
    console.log('victims', Math.round(v1.x), Math.round(v1.z), Math.round(v2.x), Math.round(v2.z), 'clear', clear(eye, { x: M.x, y: My + 50, z: M.z }));
    S.aim({ x: M.x, y: My, z: M.z });
    await sleep(400);
    h.mark('aim');
    S.fire(150);
    h.mark('boom');
    await sleep(3000);
  }
  async function jam(h: typeof helpers) {
    const A = await h.actor('Estagiário', 5, 2, true);
    await h.ready(A);
    await h.go(A, P.CTR[0], P.CTR[1], 30);
    await h.still(A);
    const b = await A.buy(gun('r7'));
    console.log('buy r7', JSON.stringify(b));
    await sleep(400);
    A.switchWeapon('primary');
    await sleep(400);
    let jamRow = null;
    for (let i = 0; i < 6000 && jamRow === null; i++) {
      const s = h.self(A);
      if (!s) {
        await sleep(50); continue;
      }
      if (s.jam[s.weapon] > 0) {
        jamRow = h.jamRow(); break;
      }
      if (s.mag[s.weapon] === 0) {
        if (s.reserve[s.weapon] > 0) A.reload(); else {
          const r = await A.buy(gun('r7'));
          if ('ok' in r && !r.ok) console.log('rebuy refused', JSON.stringify(r));
        }
        await sleep(1600); continue;
      }
      A.fire(110);
      h.mark('fire' + i);
      for (let k = 0; k < 16 && h.self(A)?.jam[h.self(A).weapon] === 0; k++) await sleep(20);
    }
    if (jamRow === null) {
      console.log('no jam'); return;
    }
    h.mark('jam');
    console.log('jam at', (jamRow.t / 1000).toFixed(2), 'rows');
    for (let k = 0; k < 6; k++) {
      while (rel() < jamRow.t + 6000 + k * 600) await sleep(5);
      A.fire(100);
      h.mark('rap' + k);
    }
    while (rel() < jamRow.t + 10500) await sleep(5);
    A.fire(100);
    h.mark('shot');
    await sleep(2500);
  }
  const S = { shield: { secs: 90, env: ECON, run: shieldRun }, gren: { secs: 90, env: { ...ECON, FRIENDLY_FIRE: '1' }, run: gren }, jam: { secs: 900, env: ECON, player: true, run: jam } }[scene];
  const env = { ...process.env, HOST: '127.0.0.1', PORT, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: 'ctf', GAME_MAPS: 'shopping', WARMUP_MIN_PLAYERS: '1', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '1', ...S.env };
  process.on('exit', () => {
    for (const kid of kids) kid.kill() })
  kids.push(spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: 'ignore' }));
  const url = 'ws://127.0.0.1:' + PORT + '/ws';
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch('http://127.0.0.1:' + PORT + '/health')).ok) break;
    } catch {}
    await sleep(100);
  }
  const rows: [number, Message][] = [];
  let started = false, blocks = 0;
  const keep = (m: Message) => {
    if (!started) {
      started = true;
      t0 = performance.now();
    }
    if (m.t !== 'pong') rows.push([Math.round(rel() * 10) / 10, m]);
    if (m.t === 'ev') for (const e of m.e) if (e.k === 'block') blocks++;
  };
  const marks: Record<string,number> = {};
  const helpers = { self: (a: GameSession) => present(a.requirePlaying().view.self), mark: (k: string) => { marks[k] = Math.round(rel()) / 1000;
    }, rel,
    blocks: () => blocks,
    ready: async (a: GameSession) => {
      for (let i = 0; i < 600; i++) {
        const s = a.requirePlaying().view.self;
        if (s && !s.dropping) return;
        await sleep(50);
      }
      throw new Error('never ready');
    },
    still: async (a: GameSession) => a.setIntent({ kind: 'idle' }),
    eyeAt: (a: GameSession) => {
      const s = helpers.self(a);
      return { x: s.x, y: s.y + 50, z: s.z };
    },
    jamRow: () => {
      const r = rows.findLast(([, m]) => m.t === 'ev' && m.e.some(e => e.k === 'jam' && e.on === 1));
      return r ? { t: r[0] } : null;
    },
    async actor(name: string, color: number, primary: 2, tee = false) {
      const s = new GameSession({ url, origin: ORIGIN, skill: 0.7, random: Math.random, clock: { now: () => Date.now(), setInterval, clearInterval }, connect: (u, o) => {
          const w = new WebSocket(u, { headers: { Origin: o } });
          if (tee) w.addEventListener('message', e => keep(JSON.parse(String(e.data))));
          return w;
        } });
      await s.join({ name, color, primary, code: '' });
      setInterval(() => {
        try {
          s.markPresent();
        } catch {} }, 3000);
      return s;
    },
    async go(a: GameSession, x: number, z: number, near: number, maxMs = 24000) {
      await a.setIntentWhenReady({ kind: 'moveTo', x, z });
      for (let i = 0; i < maxMs / 20; i++) {
        const s = helpers.self(a);
        if (s && Math.hypot(s.x - x, s.z - z) < near) return;
        await sleep(20);
      }
      console.log('never arrived', x, z, JSON.stringify( helpers.self(a)?.x));
    } };
  if (scene !== 'jam') {
    const ws = new WebSocket(url, { headers: { Origin: ORIGIN } });
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL_VERSION, name: 'camera', color: 0, primary: 2, code: '', token: '', spectate: true }));
    ws.onmessage = e => {
      const m = JSON.parse(String(e.data));
      keep(m);
      if (m.t === 'welcome' && m.spectator?.kind === 'choosing') ws.send(JSON.stringify({ t: 'watch', team: 0 }));
    };
    setInterval(() => ws.readyState === 1 && ws.send(JSON.stringify({ t: 'ping', c: performance.now() })), 2000);
  }
  function stop(msg: string): never {
    writeFileSync(VIDEO + '/match-x' + scene + '.json', JSON.stringify(rows));
    console.log(scene, msg, rows.length, 'marks', JSON.stringify(marks));
    for (const k of kids) k.kill();
    process.exit(msg === 'error' || msg === 'time' ? 1 : 0);
  };
  setTimeout(() => stop('time'), S.secs * 1000 + 20000);
  try {
    await S.run(helpers);
    stop('ok');
  } catch (e) {
    console.log(e);
    stop('error');
  }

  function map(id: string) {
    const m = getMaps().find(m => m.id === id);
    if (!m) throw Error(id);
    return m }
}
