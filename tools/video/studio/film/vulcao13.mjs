// v13 composite: the Vulcão burn over the v13 fire clip, 6 s (180 frames). Same effect as vulcao12.mjs.
const M = '/home/sandhilt/workspace/calindra-strike-video/daniel/v13';
const REV = '/tmp/claude-1000/s/107355101382/scratchpad/v13b-rev';
// Forja erupts into Forja: Vulcão, same camera. node vulcao12.mjs
import { mkdirSync, writeFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
const W = 480, H = 270, AT = 2.5, LONG = 1.5; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const grid = n => { const g = Array.from({ length: (n + 2) * (n + 2) }, rnd); return (x, y) => { const i = Math.floor(x * n), j = Math.floor(y * n), s = t => t * t * (3 - 2 * t), u = s(x * n - i), v = s(y * n - j), q = (a, b) => g[b * (n + 2) + a]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v; }; };
const a = grid(7), b = grid(19), c = grid(47), px = Buffer.alloc(W * H);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot((x - W / 2) / W, (y - H * .45) / W) / .62, n = a(x / W, y / H) * .5 + b(x / W, y / H) * .32 + c(x / W, y / H) * .18; px[y * W + x] = Math.round(255 * Math.min(1, Math.max(0, d * .66 + n * .34))); }
mkdirSync(REV, { recursive: true })
writeFileSync(REV + '/burn.pgm', Buffer.concat([Buffer.from('P5 ' + W + ' ' + H + ' 255\n'), px]));
const p = '(clip((T-' + AT + ')/' + LONG + '\\,0\\,1)*1.35-0.08)', m = "lum_expr='255*clip((" + p + "-p(X\\,Y)/255)/0.02\\,0\\,1)'", rim = "lum_expr='255*clip(1-abs(" + p + "-0.045-p(X\\,Y)/255)/0.05\\,0\\,1)*between(T\\," + AT + "\\," + (AT + LONG) + ")'";
const shake = "crop=1880:1058:x='20+14*sin(t*61)*exp(-3*max(0\\,t-" + AT + "))*gte(t\\," + AT + ")':y='11+10*cos(t*53)*exp(-3*max(0\\,t-" + AT + "))*gte(t\\," + AT + ")',scale=1920:1080".replaceAll('T*61', 't*61');
const fc = '[2]split[k1][k2];[k1]geq=' + m + ',scale=1920:1080:flags=bicubic,format=gray[mask];[k2]geq=' + rim + ',scale=1920:1080:flags=bicubic,gblur=sigma=5,format=gray[edge];[1]format=rgba[vb];[vb][mask]alphamerge[burnt];[0][burnt]overlay[mix];color=c=0xffa021:s=1920x1080:r=30,format=rgba[fire];[fire][edge]alphamerge[rim];[mix][rim]overlay=shortest=1,' + shake.replace(/^/, '') + ',format=yuv420p[v]';
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', M + '/clips/v8fa.mp4', '-i', M + '/clips/v13fb.mp4', '-loop', '1', '-r', '30', '-t', '6', '-i', REV + '/burn.pgm', '-filter_complex', fc, '-map', '[v]', '-frames:v', '180', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', '-r', '30', M + '/clips/v13vul.mp4'], { stdio: 'inherit' });
