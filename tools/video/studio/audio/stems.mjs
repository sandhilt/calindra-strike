import { work } from '../work.mjs'
work()
import { execFileSync } from "node:child_process"
import { readFileSync, mkdirSync } from "node:fs"
const T = JSON.parse(readFileSync('timeline.json', 'utf8')), N = JSON.parse(readFileSync('narration.json', 'utf8')), COVER = 8, TOTAL = T.total + COVER; mkdirSync('stems', { recursive: true });
const ovs = readFileSync('ov/list.txt', 'utf8').trim(); if (!ovs) throw new Error('no overlay');
const inputs = ['-f', 'concat', '-i', 'seg/list.txt', '-f', 'concat', '-i', 'ov/list.txt', '-i', 'music/music.wav', '-i', 'music/sfx.wav', '-i', 'music/cover.wav', '-i', 'music/stations.wav', ...N.flatMap(([id]) => ['-i', 'voice3/' + id + '.wav']), ...T.game.flatMap(g => ['-i', 'voice3/' + g.id + '.wav'])];
const at = s => Math.round((s + COVER) * 1000), D = ':all=1';
const vo = N.map(([, s], i) => '[' + (i + 6) + ':a]aresample=48000,aformat=channel_layouts=stereo,adelay=' + at(s) + D + '[v' + i + ']').join(';'), whole = 'apad=whole_dur=' + TOTAL + ',atrim=0:' + TOTAL;
const fc = '[0:v]setpts=N/30/TB[bg];[1:v]setpts=(N+' + COVER * 30 + ')/30/TB[ov];[bg][ov]overlay=format=auto:eof_action=pass,format=yuv420p[vid];' + vo + '' + T.game.map((g, i) => ';[' + (N.length + 6 + i) + ':a]aresample=48000,aformat=channel_layouts=stereo,' + (g.who === 'radio' ? 'highpass=f=350,lowpass=f=3400,acompressor=threshold=-24dB:ratio=6:makeup=4,volume=0.9,' : 'volume=1.3,') + 'adelay=' + at(g.time) + D + '[g' + i + ']').join('') + ';' + N.map((_, i) => '[v' + i + ']').join('') + T.game.map((_, i) => '[g' + i + ']').join('') + 'amix=inputs=' + (N.length + T.game.length) + ':normalize=0,' + whole + ',highpass=f=75,acompressor=threshold=-20dB:ratio=2.5:makeup=2,loudnorm=I=-16:TP=-2:LRA=7,aresample=48000,asplit[vo][key];'
  + '[2:a]adelay=8000:all=1[m0];[5:a]adelay=8000:all=1[st];[m0][4:a][st]amix=inputs=3:normalize=0:duration=longest,' + whole + ',volume=1.35[mu];[mu][key]sidechaincompress=threshold=0.045:ratio=2.6:attack=30:release=220[duck];[3:a]adelay=8000:all=1,' + whole + ',volume=1.05[fx];[vo][duck][fx]amix=inputs=3:normalize=0,alimiter=limit=0.81:level=0,atrim=0:' + TOTAL + '[aud]';
const g = fc.slice(fc.indexOf('[vid];')+6).replace(/\[vo\]\[duck\]\[fx\]amix.*$/, '').replace(/;$/, '');
execFileSync('ffmpeg', ['-y','-loglevel','error',...inputs,'-filter_complex',g,'-map','[vo]','-t',String(TOTAL),'stems/vo.wav','-map','[duck]','-t',String(TOTAL),'stems/mu.wav','-map','[fx]','-t',String(TOTAL),'stems/fx.wav'],{stdio:'inherit'});
