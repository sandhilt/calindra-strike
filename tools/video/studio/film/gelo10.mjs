import { work } from '../work.mjs'
work()
// The mall fountain freezes over, same camera: ice crystals grow out of the fountain while a gust of blizzard crosses the picture. node gelo10.mjs
import { writeFileSync, mkdirSync } from 'node:fs'; import { spawn } from 'node:child_process'; import { launch } from './cdp.mjs';
const W = 960, H = 540, FPS = 30, N = 150, AT = 1.15, LONG = 1.7, CX = .69, CY = .5; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => (x = clamp(x)) * x * (3 - 2 * x);
// Arrival map: distance from the fountain, broken by needle shaped cells so the front looks like growing ice and not like a circle.
const pts = Array.from({ length: 900 }, () => { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 1.25; return [CX * 16 / 9 + Math.cos(a) * r, CY + Math.sin(a) * r, rnd()]; });
const map = new Float32Array(W * H), vein = new Float32Array(W * H), cell = new Float32Array(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x / H, v = y / H, dx = u - CX * 16 / 9, dy = v - CY, r = Math.hypot(dx, dy), ca = dx / (r + 1e-6), sa = dy / (r + 1e-6); let a = 9, b = 9, id = 0;
  for (const p of pts) { const ex = u - p[0], ey = v - p[1]; if (ex > .3 || ex < -.3 || ey > .3 || ey < -.3) continue; const al = (ex * ca + ey * sa) * .34, ac = -ex * sa + ey * ca, d = Math.sqrt(al * al + ac * ac); if (d < a) { b = a; a = d; id = p[2]; } else if (d < b) b = d; }
  const i = y * W + x; map[i] = clamp(r / 1.35 * .8 + id * .13 + a * 1.5); vein[i] = clamp(1 - (b - a) / .006); cell[i] = id; }
const b = await launch(); await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
await b.send('Page.navigate', { url: 'data:text/html,<body style="margin:0;overflow:hidden"><canvas id=c width=1920 height=1080></canvas>' }); await new Promise(r => setTimeout(r, 400));
await b.ev(`(()=>{let s=5;const R=()=>(s=s*16807%2147483647)/2147483647,g=c.getContext('2d'),F=Array.from({length:620},()=>({x:R(),y:R(),z:R(),p:R()*6.28,k:R()}));
const flake=(x,y,r,a,o)=>{g.save();g.translate(x,y);g.rotate(a);g.globalAlpha=o;g.strokeStyle='#fff';g.lineWidth=Math.max(1.6,r*.11);g.lineCap='round';g.shadowColor='#9fdcff';g.shadowBlur=r*.5;g.beginPath();for(let i=0;i<6;i++){g.rotate(Math.PI/3);g.moveTo(0,0);g.lineTo(0,r);for(const q of[.45,.72]){g.moveTo(0,r*q);g.lineTo(r*.24,r*(q+.2));g.moveTo(0,r*q);g.lineTo(-r*.24,r*(q+.2));}}g.stroke();g.restore();};
window.draw=(t,gust,off,frost)=>{g.clearRect(0,0,1920,1080);const haze=g.createLinearGradient(0,0,1920,400);haze.addColorStop(0,'rgba(226,243,255,'+.42*gust+')');haze.addColorStop(1,'rgba(214,236,255,'+.24*gust+')');g.fillStyle=haze;g.fillRect(0,0,1920,1080);
const v=g.createRadialGradient(960,540,560,960,540,1180);v.addColorStop(0,'rgba(200,232,255,0)');v.addColorStop(1,'rgba(225,244,255,'+.62*frost+')');g.fillStyle=v;g.fillRect(0,0,1920,1080);
const amount=.12+.88*gust;for(let i=0;i<F.length;i++){const f=F[i];if(f.k>amount)continue;const sp=.35+f.z,x=((f.x*2200+off*sp+Math.sin(t*2+f.p)*18)%2200+2200)%2200-140,y=((f.y*1240+t*150*sp+off*.22*sp)%1240+1240)%1240-80,r=2+f.z*f.z*7,len=1+gust*f.z*9;
if(i%14===0){flake(x,y,16+f.z*26,t*(1+f.k)+f.p,.55+.4*f.z);continue}
g.globalAlpha=.45+.5*f.z;g.fillStyle='#fff';g.beginPath();g.ellipse(x,y,r*len*.7+r*.3,r*(1-.55*gust),.2,0,6.29);g.fill();}g.globalAlpha=1;};})()`);
mkdirSync('rev/gelo', { recursive: true });
const raw = (name, fmt) => { const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', W + 'x' + H, '-r', '' + FPS, '-i', '-', '-c:v', 'ffv1', 'rev/gelo/' + name], { stdio: ['pipe', 'inherit', 'inherit'] }); return p; };
const send = (p, d) => p.stdin.write(d) ? 0 : new Promise(r => p.stdin.once('drain', r)), end = p => { p.stdin.end(); return new Promise(r => p.on('exit', r)); };
const mask = raw('mask.mkv', 'gray'), ice = raw('ice.mkv', 'rgba'), snow = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '' + FPS, '-c:v', 'png', '-i', '-', '-c:v', 'png', '-pix_fmt', 'rgba', 'rev/gelo/snow.mkv'], { stdio: ['pipe', 'inherit', 'inherit'] });
let off = 0;
for (let f = 0; f < N; f++) { const t = f / FPS, gust = smooth((t - AT + .75) / .8) * (1 - .86 * smooth((t - AT - LONG + .35) / 1.1)), p = clamp((t - AT) / LONG) ** 1.15 * 1.3 - .05, frost = smooth((t - AT) / LONG) * (1 - .45 * smooth((t - 3.6) / 1.2)); off += (160 + 2300 * gust) / FPS;
  const m = Buffer.alloc(W * H), c = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { const e = p - map[i]; m[i] = 255 * clamp(e / .012); if (e <= 0 || p <= 0) continue; const rim = clamp(1 - Math.abs(e - .012) / .016), crust = clamp(1 - e / .34), v = vein[i] * crust; c[i * 4] = 205 + 50 * Math.max(rim, v); c[i * 4 + 1] = 236 + 19 * Math.max(rim, v); c[i * 4 + 2] = 255; c[i * 4 + 3] = 255 * clamp(rim * .95 + v * .7 + crust * crust * (.3 + .3 * cell[i])); }
  await send(mask, m); await send(ice, c); await b.ev('draw(' + [t, gust, off, frost] + ')'); await send(snow, Buffer.from((await b.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })).data, 'base64')); }
await Promise.all([end(mask), end(ice), end(snow)]); const errs = b.errors; await b.close();
const fc = '[2]scale=1920:1080:flags=bicubic,format=gray[m];[1]format=rgba[fz];[fz][m]alphamerge[z];[0][z]overlay[a];[3]scale=1920:1080:flags=bicubic[i];[a][i]overlay[b];[b][4]overlay,format=yuv420p[v]';
await new Promise(r => spawn('ffmpeg', ['-v', 'error', '-y', '-i', '../clips/y24a.mp4', '-i', '../clips/y24b.mp4', '-i', 'rev/gelo/mask.mkv', '-i', 'rev/gelo/ice.mkv', '-i', 'rev/gelo/snow.mkv', '-filter_complex', fc, '-map', '[v]', '-frames:v', '' + N, '-r', '' + FPS, '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '../clips/v10gelo.mp4'], { stdio: 'inherit' }).on('exit', r));
console.log('done', errs); process.exit(0);
