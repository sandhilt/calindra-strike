import { work } from '../work.mjs'
work('daniel/music')
// stations.wav: the game's own songs, and its ambient voices made with the same filters, at the seconds timeline.json gives them. node stations.mjs
import { execFileSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; const { total, music, sounds = [] } = JSON.parse(readFileSync('../timeline.json', 'utf8'));
const bp = (f, q) => 'bandpass=f=' + f + ':width_type=q:w=' + q, lp = f => 'lowpass=f=' + f, hp = f => 'highpass=f=' + f, lfo = (f, d) => 'tremolo=f=' + f + ':d=' + d;
// filters and swing of AMBIENT_VOICES in client/src/game/audio.ts
const VOICE = { air: [bp(1100, .4), lp(2200), lfo(.25, .25)], fan: [bp(700, .7), lp(1500), lfo(3, .2)], toyTrain: [bp(440, 1.2), lp(950), lfo(4, .75)], boil: [hp(950), bp(2400, .65), lfo(5, .45)], water: [bp(1600, .5), lp(5000), lfo(.7, .15)],
  fryer: [hp(3000), bp(6000, .8), lfo(13, .4)], griddle: [hp(2200), bp(8000, .7), lfo(7, .3)], charcoal: [bp(900, .6), lp(2500), lfo(9, .5)] };
const parts = [...music.map(m => ({ from: m.from, to: m.to, input: ['-ss', String(m.skip), '-t', String(m.to - m.from), '-i', '../../stations/' + m.file + '.wav'], filter: 'loudnorm=I=-17:TP=-2,aresample=48000' })),
  ...sounds.map((s, i) => ({ from: s.from, to: s.to, input: ['-f', 'lavfi', '-t', String(s.to - s.from), '-i', 'anoisesrc=r=48000:c=white:a=0.5:seed=' + (i + 7)], filter: VOICE[s.kind].join(',') + ',LEVEL' + (s.label ? 'loud' : 'soft') }))];
const level = p => { if (!/LEVEL/.test(p.filter)) return p.filter; const want = p.filter.endsWith('loud') ? -21 : -31, chain = p.filter.replace(/,LEVEL.*/, ''); let log = ''; try { log = execFileSync('sh', ['-c', 'ffmpeg -hide_banner ' + p.input.map(a => "'" + a + "'").join(' ') + " -af '" + chain + ",volumedetect' -f null - 2>&1"], { encoding: 'utf8' }); } catch {} const mean = +log.match(/mean_volume: (-?[\d.]+)/)[1]; return chain + ',volume=' + (want - mean).toFixed(1) + 'dB'; };
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...parts.flatMap(p => p.input), '-filter_complex',
  // the silent base keeps second 0 in the mix: adelay only shifts timestamps here, so first_pts=0 fills the wait with real silence
  'anullsrc=r=48000:cl=stereo:d=' + total + '[base];' + parts.map((p, i) => '[' + i + ':a]aresample=48000,aformat=channel_layouts=stereo,' + level(p) + ',afade=t=in:d=0.2,afade=t=out:st=' + (p.to - p.from - .3).toFixed(2) + ':d=0.3,adelay=' + Math.round(p.from * 1000) + ':all=1,aresample=async=1:first_pts=0[a' + i + ']').join(';') + ';' + '[base]' + parts.map((_, i) => '[a' + i + ']').join('') + 'amix=inputs=' + (parts.length + 1) + ':duration=longest:normalize=0,apad=whole_dur=' + total + ',atrim=0:' + total, 'stations.wav'], { stdio: 'inherit' });
