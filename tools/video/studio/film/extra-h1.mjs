import { SHOTS, H } from './shots.mjs';
// y01 Black Friday box, y02 frozen fountain (explorer), y03 Christmas kits on three players (match xnatal, recorded on port 7462).
const { url: _explorerUrl, ...e03e } = SHOTS.e03e; // the match draws the supply box; the explorer does not
const HUD_OFF = '.express-tag,.left-stack,.markers{display:none!important}';
export default {
  y03: { d: 6, match: 'xnatal', from: 26.5, css: HUD_OFF, js: H.over, cam: [[0, -150, 120, 410, -10, 60, 255, 62], [6, -140, 120, 400, -10, 60, 255, 58]] },
  // xctf: the Mirante stand on the +z half (supply index 1) is Black Friday from 120 s to 180 s of the server clock (150 ms + recording time).
  y01: { ...e03e, match: 'xctf', from: 122, d: 6, css: HUD_OFF, js: H.over, cam: [[0, 120, 440, 770, 0, 412, 880, 46], [6, 70, 432, 765, 0, 412, 880, 42]] },
  // The plaque sits at z 180, facing the +z walk; the camera stands on that side.
  y02: { d: 4, url: '?viewer&map=shopping-natal&mode=ffa', cam: [[0, 150, 100, 330, 0, 90, 160, 60], [4, 120, 92, 290, 0, 90, 160, 56]] },
  // The players stand still on the atrium floor (xnatal, from 26.5 s), faces turned to the camera point.

};
