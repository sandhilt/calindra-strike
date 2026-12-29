import { compose } from '/home/sandhilt/workspace/calindra-strike-zombie/client/src/game/music/compose.ts';
import { renderSong } from '/home/sandhilt/workspace/calindra-strike-zombie/client/src/game/music/synth.ts';
import type { Song } from '/home/sandhilt/workspace/calindra-strike-zombie/client/src/game/music/song.ts';
const grid = (s: string, v = 1) => [...s].map((c) => (c === 'x' ? v : c === 'o' ? v * 0.5 : 0));
/** Rádio Quarentena: slow phrygian pads, a heartbeat kick and a far bell that rests more than it plays. */
export const QUARENTENA: Song = {
  bpm: 63, root: 38, scale: [0, 1, 3, 5, 7, 8, 10],
  progression: [{ degree: 0 }, { degree: 0, seventh: true }, { degree: 1 }, { degree: 0 }, { degree: 5 }, { degree: 3 }, { degree: 1, seventh: true }, { degree: 0 }],
  bars: 16,
  drums: { kick: grid('x.o.............'), snare: grid('................'), hat: grid('............o...', 0.2) },
  comping: 'pad', bass: 'roots',
  melodyRhythm: grid('x.....o...x.....', 0.7), melodyRests: [0, 2, 5, 7],
  instruments: {
    lead: { wave: 'bell', attack: 0.01, decay: 1.1, sustain: 0.1, release: 1.2, cutoffHz: 2100, gain: 0.24 },
    chords: { wave: 'saw', attack: 1.2, decay: 1.5, sustain: 0.8, release: 1.4, cutoffHz: 620, envCutoffHz: 260, gain: 0.2, detuneCents: 16, tremolo: [0.23, 0.3] },
    bass: { wave: 'triangle', attack: 0.05, decay: 0.8, sustain: 0.6, release: 0.4, cutoffHz: 420, gain: 0.42 },
  },
  echo: [1.5, 0.45, 0.35], drumGain: 0.5, seed: 1313,
};
export const RATE = 32_000;
export const render = () => renderSong(QUARENTENA, compose(QUARENTENA), RATE);
if (typeof document === 'undefined' && typeof postMessage === 'function') { const s = render(); (postMessage as any)(s, [s.buffer]); }
