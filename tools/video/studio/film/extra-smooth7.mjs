// Shots that had been stretched after filming (repeated frames), filmed again at the length they are shown.
import { SHOTS } from './shots.mjs'; import f from './extra-h16.mjs'; import l from './extra-h13.mjs'; import loose from './extra-loose.mjs';
const stretch = (s, d) => ({ ...s, d, cam: s.cam.map(([t, ...k]) => [t * d / s.d, ...k]) });
export default {
  r7y34a: { ...f.y34a, flow: true },
  r7y34b: { ...f.y34b, d: 3.2, flow: true, cam: [[0, 900, 64, -640, 820, 30, -748, 50], [1.6, 878, 58, -650, 820, 30, -748, 46], [3.2, 850, 56, -652, 820, 30, -748, 43]] },
  r7s12b: stretch(SHOTS.s12b, 9.2), r7y28i: stretch(l.y28i, 2.9),
};
