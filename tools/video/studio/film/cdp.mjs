import { media } from '../paths.ts'

import { spawn, execFileSync } from 'node:child_process'; import { createServer } from 'node:net';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
// At most SLOTS browsers at once, whoever starts them (memory limit); a dead owner frees its slot. A failed run never leaves its browser behind.
const SLOTS = 5, slots = media + '/probe/slots-gpu', kids = new Set(), held = new Set(); mkdirSync(slots, { recursive: true });
const drop = f => { held.delete(f); try { rmSync(f); } catch {} }; process.on('exit', () => { for (const p of kids) p.kill('SIGKILL'); for (const f of [...held]) drop(f); }); for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => process.exit(1));
async function slot() { for (;;) { for (let i = 0; i < SLOTS; i++) { const f = slots + '/' + i; try { writeFileSync(f, String(process.pid), { flag: 'wx' }); held.add(f); return f; } catch { let alive = true; try { const pid = +readFileSync(f, 'utf8'); if (pid) process.kill(pid, 0); } catch (e) { alive = e.code === 'EPERM'; } if (!alive) drop(f); } } await new Promise(r => setTimeout(r, 1000)); } }
const CLOCK = `(() => {
  const realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window), RealDate = Date, epoch = RealDate.now() - realNow();
  let frozen = false, t = 0, queue = new Map(), nid = 1e6;
  performance.now = () => frozen ? t : realNow();
  const wall = () => (window.__epoch ?? epoch) + performance.now();
  window.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(wall()); } static now() { return wall(); } };
  window.requestAnimationFrame = cb => { if (!frozen) { const id = ++nid; queue.set(id, cb); realRaf(ts => { if (!frozen && queue.delete(id)) cb(ts); }); return id; } const id = ++nid; queue.set(id, cb); return id; };
  window.cancelAnimationFrame = id => queue.delete(id);
  window.__clock = { freeze() { t = realNow(); frozen = true; }, step(ms) { t += ms; const q = [...queue.values()]; queue = new Map(); for (const cb of q) cb(t); for (const a of document.getAnimations()) { a.pause(); a.currentTime = (a.currentTime ?? 0) + ms; } }, now: () => t };
})()`;
const PS = 'powershell.exe', HERE = import.meta.dirname, win = p => execFileSync('wslpath', ['-w', p], { encoding: 'utf8' }).trim();
// The Windows Chrome draws on the real card. WSL cannot reach its debugging port, so each connection goes through relay.ps1 over stdin and stdout
// Each slot draws from its own hundred ports: two films on one port would share a browser and mix their frames
async function windowsChrome(width, height, slotIndex) {
  const port = 9400 + slotIndex * 100 + Math.floor(Math.random() * 100), tag = 'strike-film-' + port, relay = win(HERE + '/relay.ps1');
  const p = spawn('chrome.exe', ['--headless=new', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--no-first-run', '--mute-audio', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-extensions', '--remote-debugging-port=' + port, '--user-data-dir=' + execFileSync(PS, ['-NoProfile', '-Command', '$env:TEMP'], { encoding: 'utf8' }).trim() + String.fromCharCode(92) + tag, '--window-size=' + width + ',' + height, 'about:blank'], { stdio: 'ignore' }); kids.add(p);
  const relays = new Set(), srv = createServer(s => { const r = spawn(PS, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', relay, String(port)], { stdio: ['pipe', 'pipe', 'ignore'] }); relays.add(r); kids.add(r); s.setNoDelay(true); s.pipe(r.stdin); r.stdout.pipe(s); const end = () => { r.kill(); s.destroy(); relays.delete(r); kids.delete(r); }; s.on('close', end); s.on('error', end); r.on('exit', end); r.stdin.on('error', () => {}); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); srv.unref(); const local = srv.address().port; let page;
  for (let i = 0; i < 20 && !page; i++) { await new Promise(r => setTimeout(r, 500)); page = await fetch('http://127.0.0.1:' + local + '/json', { headers: { connection: 'close' } }).then(r => r.json()).then(l => l.find(t => t.type === 'page')).catch(() => null); }
  if (!page) throw new Error('windows chrome did not answer');
  return { p, url: page.webSocketDebuggerUrl.replace(/:\d+\//, ':' + local + '/'), end() { srv.close(); for (const r of relays) r.kill(); try { execFileSync(PS, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', win(HERE + '/win-end.ps1'), tag], { timeout: 15000, killSignal: 'SIGKILL' }); } catch {} } };
}
export async function launch({ width = 1920, height = 1080 } = {}) {
  const mySlot = await slot(); let dir = null, p, wsUrl, end = () => {};
  if (process.env.GPU === '1') { const w = await windowsChrome(width, height, +mySlot.split('/').pop()); p = w.p; wsUrl = w.url; end = w.end; }
  else { dir = mkdtempSync(media + '/probe/prof-');
  p = spawn('chromium', ['--headless=new', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--hide-scrollbars', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--window-size=' + width + ',' + height, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); kids.add(p);
  const url = await new Promise((ok, no) => { let s = ''; p.stderr.on('data', d => { s += d; const m = s.match(/ws:\/\/[^\s]+/); if (m) ok(m[0]); }); p.on('exit', () => no(new Error('chromium exited ' + s.slice(-600)))); });
  const page = (await (await fetch('http://127.0.0.1:' + new URL(url).port + '/json')).json()).find(t => t.type === 'page'); wsUrl = page.webSocketDebuggerUrl; }
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const wait = new Map(), errors = [], hooks = {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); m.error ? w.no(new Error(JSON.stringify(m.error))) : w.ok(m.result); } else if (hooks[m.method]) hooks[m.method](m.params); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300)); };
  const send = (method, params = {}) => new Promise((ok, no) => { const n = ++id, late = setTimeout(() => { wait.delete(n); no(new Error('no answer to ' + method)); }, 90000); wait.set(n, { ok: v => { clearTimeout(late); ok(v); }, no: e => { clearTimeout(late); no(e); } }); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  return { hooks, send, ev, errors, shot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 94 })).data, 'base64'),
    close: async () => { try { await Promise.race([send('Browser.close'), new Promise(r => setTimeout(r, 1500))]); } catch {} p.kill('SIGKILL'); kids.delete(p); drop(mySlot); await new Promise(r => setTimeout(r, 200)); end(); if (dir) try { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch {} } };
}
export async function open(b, url) {
  await b.send('Page.navigate', { url });
  for (let i = 0; i < 400; i++) { await new Promise(r => setTimeout(r, 300)); const t = await b.ev('document.title').catch(() => ''); if (/viewer:(ready|error)/.test(t)) { if (t.endsWith('error')) throw new Error('no webgl'); break; } if (i === 399) throw new Error('timeout ' + t); }
}
