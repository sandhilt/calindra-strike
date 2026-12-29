import { H } from './shots.mjs';
// v7 montage, eight new clips (v7g1 to v7g8): new maps, new moments, new angles.
// Match shots replay probe/match-<match>.json from 'from' seconds; viewer shots are free-flight.
const mouse = H.mouse;
export default {
  v7g1: { d: 3, match: 'xctf', from: 5.0, js: H.over, cam: [[0, 430, 360, 620, 260, 0, 260, 62], [3, 380, 250, 520, 270, 0, 270, 62]] },
  v7g2: { d: 3, match: 'xstreak', from: 12.6, player: true, js: '', cam: [[0, 780, 215, 420, 841, 250, 362, 56], [3, 770, 212, 410, 841, 250, 362, 54]] },
  v7g3: { d: 4, match: 'xnatal', from: 24, js: H.over, cam: [[0, 240, 230, 560, 100, 20, 240, 62], [4, 230, 220, 545, 100, 20, 240, 60]] },
  v7g4: { d: 5, url: '?viewer&map=forja-vulcao&mode=tdm', cam: [[0, -420, 90, 60, 0, 60, 0, 62], [5, -150, 110, -260, 0, 60, 0, 60]] },
  v7g5: { d: 3, match: 'h12-forja', from: 18.2, js: H.over, cam: [[0, -320, 185, -250, -207, 120, -10, 60], [3, -300, 180, -230, -207, 120, -10, 56]] },
  v7g6: { d: 3, match: 'xctf', from: 95.5, js: H.over, cam: [[0, 690, 95, 360, 560, 90, 440, 55], [3, 680, 105, 375, 560, 100, 445, 52]] },
  v7g7: { d: 6, match: 'xlunch', from: 71.5, js: H.follow('Dev júnior', 'travada') },
  v7g8: { d: 4, match: 'gincana', from: 90.5, tod: [12.6, 13.4], js: H.over, cam: [[0, 430, 300, 330, 290, 70, 20, 70], [4, 420, 290, 320, 290, 70, 20, 68]] },
};
