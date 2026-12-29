// second takes after the visual review: Mirante stand without the delivery marker, spectator bar on top, pause menu paced to the voice
import mall from './extra-mall.mjs'; import h8 from './extra-h8.mjs'; import h3 from './extra-h3.mjs'; import loose from './extra-over.mjs';
import h1 from './extra-h1.mjs'; import { SHOTS } from './shots.mjs';
const OPEN = h8.y22.acts[0][1], [, [, AUDIO], [, VIDEO], [, AIM], [, KEYS]] = h8.y22.acts;
export default {
  e03e2: { ...mall.e03e, match: 'xctfm' },
  y01b: { ...h1.y01, match: 'xctfm' },
  w0sl: { ...SHOTS.w0s, d: 4.1 }, w0gl: { ...SHOTS.w0g, d: 4.1 },
  y09t: { ...h3.y09, css: (h3.y09g.css ?? '') },
  y22b: { ...h8.y22, d: 6.9, acts: [[0.3, OPEN], [2, AUDIO], [2.7, VIDEO], [3.5, AIM], [4.5, KEYS]], stills: [0.6, 2.3, 3, 3.9, 6] },
};
