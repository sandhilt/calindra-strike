import { SHOTS, H } from './shots.mjs';
// Mall overrides. Shot durations are unchanged.
const { url: _explorerUrl, ...e03eRest } = SHOTS.e03e; // the explorer never draws the supply box; a match does
export default {
  e03d: { ...SHOTS.e03d, cam: [[0, 760, 150, 600, 760, 150, 666, 40], [4.1, 752, 150, 606, 760, 150, 666, 36]] },
  e03e: { ...e03eRest, match: 'xctf', from: 100, js: H.over, cam: [[0, 120, 440, 770, 0, 412, 880, 46], [4.8, 70, 432, 765, 0, 412, 880, 42]] },
  m3: { ...SHOTS.s06b, d: 6, cam: [[0, 1262, 120, -640, 1184, 45, -784, 62], [6, 1235, 100, -665, 1184, 45, -784, 56]] },
};
