import { present } from './types.ts'
import { mkdirSync } from 'node:fs'
import type { Message } from './types.ts'
// Records scripted matches on throwaway servers: node x<scene>.ts. Output tools/video/out/novidades-upstream/match-x<scene>.json in the format the engine replays.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { PROTOCOL_VERSION, WEAPONS } from '../../../../../shared/src/index.ts';
import { GameSession } from '../../../../../tools/mcp/session.ts';

mkdirSync('tools/video/out/novidades-upstream', { recursive: true })

export async function run(scene: 'move'|'agents'|'ctf'|'almoco'|'lunch'|'zpc') {
  const REPO = '.', ORIGIN = 'http://127.0.0.1:5273', sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
  const gun = (tag: string) => present(WEAPONS.find(w => w.tag.toLowerCase() === tag)).id, kids: import('node:child_process').ChildProcess[] = [];
  const S = {
    move: { port: 7461, map: 'escritorio', mode: 'ffa', secs: 60, env: {}, async run(h: typeof helpers) {
        const a = await h.actor('Estagiário', 5, 'brokkr');
        await sleep(200);
        a.setIntent({ kind: 'idle' });
        await h.go(a, 136, -856, 40);
        h.mark('start');
        await sleep(700);
        a.sprint(true);
        const p = a.setIntentWhenReady({ kind: 'moveTo', x: 136, z: -250 });
        await p;
        for (;;) {
          const s = h.self(a);
          if (s && s.z > -560) break;
          await sleep(20);
        }
        h.mark('slide');
        a.slide();
        await sleep(1100);
        a.sprint(false);
        await h.go(a, 136, -328, 46);
        h.mark('corner');
        a.aim({ yawDeg: 90, pitchDeg: 0 });
        await sleep(700);
        a.setLean('right');
        h.mark('lean');
        await sleep(1500);
        a.setLean('off');
        await sleep(500);
        a.setLean('right');
        await sleep(900);
        a.setLean('off');
        await sleep(400);
        await h.go(a, 136, -420, 46);
        a.aim({ yawDeg: 90, pitchDeg: 0 });
        await sleep(500);
        h.mark('prone');
        a.setProne(true);
        await sleep(1600);
        a.fire(700);
        await sleep(1500);
        a.setProne(false);
        await sleep(1500);
      } },
    agents: { port: 7462, map: 'forja', mode: 'tdm', secs: 100, bots: 5, env: { BOT_SKILL: '25' }, async run(h: typeof helpers) {
        const c = await h.mcp('Claude', 3), x = await h.mcp('Codex', 6);
        await sleep(1500);
        await c('say', { text: 'Cheguei. Alguém tem um ticket pra mim?' });
        await sleep(2500);
        await x('say', { text: 'Vou pela direita. Sem refatorar nada.' });
        c('hunt');
        x('hunt');
        h.mark('hunt');
        for (let i = 0; i < 9; i++) {
          await sleep(8000);
          if (i === 1) await c('say', { text: 'Revisado e aprovado.' });
          if (i === 3) await x('say', { text: 'Funciona na minha máquina.' });
          if (i === 5) await c('say', { text: 'Você está absolutamente certo. Agora corre.' });
          if (i === 7) await x('say', { text: 'Commit direto na main!' });
          console.log(JSON.stringify(await c('get_state')).slice(0, 160));
        } } },
    ctf: { port: 7463, map: 'shopping', mode: 'ctf', secs: 165, bots: 8, env: { MATCH_SECONDS: '170' }, async run() {
        await sleep(160000);
      } },
    almoco: { port: 7464, map: 'shopping', mode: 'almoco', secs: 185, bots: 8, env: { MATCH_SECONDS: '200' }, async run() {
        await sleep(180000);
      } },
    zpc: { port: 7465, map: 'shopping', mode: 'ctf', secs: 45, player: true, env: { ZPC_START: '4200' }, async run(h: typeof helpers) {
        const a = await h.actor('Estagiário', 4, 'faísca', true);
        for (let i = 0; i < 400 && (h.self(a)?.dropping ?? true); i++) await sleep(50);
        h.mark('landed');
        await sleep(5000);
        h.mark('vest');
        console.log('vest', JSON.stringify(await a.buyItem('armor').catch(e => String(e))));
        await sleep(3000);
        h.mark('gun');
        console.log('gun', JSON.stringify(await a.buy(gun('heimdall'))));
        await sleep(12500);
      } },
    lunch: { port: 7466, map: 'shopping', mode: 'almoco', secs: 80, env: {}, async run(h: typeof helpers) {
        const a = [];
        for (const [i, n] of ['Tech lead', 'PO', 'Estagiária', 'Dev júnior'].entries()) a.push(await h.mcp(n, i + 2));
        for (const c of a) c('hunt');
        await sleep(1500);
        const lu = rows.findLast(r => r[1].t === 'snap')?.[1].lu;
        console.log('lu', JSON.stringify(lu));
        if (!lu?.[3]) {
          for (const k of kids) k.kill();
          process.exit(7);
        }
        await sleep(60000);
      } },
  }[scene];
  const env = { ...process.env, HOST: '127.0.0.1', PORT: '' + S.port, ALLOWED_ORIGINS: ORIGIN, GAME_MODES: S.mode, GAME_MAPS: S.map, WARMUP_MIN_PLAYERS: '1', MATCH_SECONDS: '300', PODIUM_SECONDS: '5', BOT_FILL: '0', IDLE_KICK: '0', READY_KICK: '0', ZPC_ENABLED: '1', ...S.env };
  process.on('exit', () => {
    for (const kid of kids) kid.kill() })
  kids.push(spawn('node', ['server/src/index.ts'], { cwd: REPO, env, stdio: 'ignore' }));
  const url = 'ws://127.0.0.1:' + S.port + '/ws';
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch('http://127.0.0.1:' + S.port + '/health')).ok) break;
    } catch {}
    await sleep(100);
  }
  const rows: [number, Message][] = [], marks: Record<string,number> = {};
  let t0 = 0;
  const keep = (m: Message) => {
    const now = performance.now(); t0 ||= now;
    if (m.t !== 'pong') rows.push([Math.round((now - t0) * 10) / 10, m]);
  };
  const helpers = { self: (a: GameSession) => a.requirePlaying().view.self, mark: (k: string) => { marks[k] = Math.round(performance.now() - t0) / 1000;
    },
    async actor(name: string, color: number, _primary: string, tee = false) {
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
    },
    async go(a: GameSession, x: number, z: number, near: number) {
      await a.setIntentWhenReady({ kind: 'moveTo', x, z });
      for (let i = 0; i < 1200; i++) {
        const s = helpers.self(a);
        if (s && Math.hypot(s.x - x, s.z - z) < near) return;
        await sleep(20);
      }
      const s = helpers.self(a);
      console.log('never arrived', x, z, s?.x, s?.z);
    },
    async mcp(name: string, color: number) {
      const p = spawn('node', ['tools/mcp/index.ts', '--url=' + url, '--origin=' + ORIGIN], { cwd: REPO, stdio: ['pipe', 'pipe', 'inherit'] });
      kids.push(p);
      let id = 0, buf = '';
      const wait = new Map();
      p.stdout.on('data', d => { buf += d;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const m = JSON.parse(buf.slice(0, i));
          buf = buf.slice(i + 1);
          wait.get(m.id)?.(m);
        } });
      const rpc = (method: string, params: object) => new Promise<{result: unknown}>(r => {
        wait.set(++id, r);
        p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      });
      await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'film', version: '1' } });
      const call = async (tool: string, args = {}) => (await rpc('tools/call', { name: tool, arguments: args })).result;
      console.log(name, JSON.stringify(await call('join', { name, color })).slice(0, 200));
      return call;
    } };
  if (S.bots) kids.push(spawn('node', ['tools/bots.ts', '' + S.bots, url, ORIGIN], { cwd: REPO, env, stdio: 'ignore' }));
  if (!S.player) {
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
    writeFileSync('tools/video/out/novidades-upstream/match-x' + scene + '.json', JSON.stringify(rows));
    const ev: Record<string, number[]> = {};
    for (const [t, m] of rows) if (m.t === 'ev') for (const e of m.e) (ev[e.k + (e.what ? ':' + e.what : '')] ??= []).push(+(t / 1000).toFixed(1));
    console.log(scene, msg, rows.length, 'marks', JSON.stringify(marks), Object.entries(ev).map(([k, v]) => k + '=' + v.length + '@' + v.slice(0, 12)).join(' '));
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
}
