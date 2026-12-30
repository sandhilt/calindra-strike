// Run record14.mjs first. Times below are seconds on the authoritative match clock.
import { H } from './shots.mjs';

const clean = '.hud{display:none!important}';
const only = selectors => '.hud > :not(:is(' + selectors + ')){display:none!important}';
// The client starts a new life looking down 0.55 radians. All player marks face north.
const player = { player: true, acts: [], js: H.turn(0, 0.55 * 180 / Math.PI), skip: 0.1, tod: [0, 0] };
const camera = { acts: [], js: H.over, css: clean, tod: [0, 0] };
// Match input listens on document, while the viewer helper sends mouse events to window.
const click = type => `document.querySelector('.game canvas').dispatchEvent(new MouseEvent('${type}', { button: 0, bubbles: true }));`;
const trigger = [[1.5, click('mousedown')], [1.58, click('mouseup')]];

export default {
  v14breplay: {
    ...player, match: 'v14breplay', from: 18, d: 8,
    css: only('.death,.deadcam-vignette'), stills: [0.3, 2.3, 3.2, 5.6, 6.8, 7.8],
  },
  v14bscope: {
    ...player, match: 'v14bscope', from: 18.5, d: 4, acts: trigger,
    show: ['.announce', '.announce-sub'], css: only('.center,.hitmarker'),
    stills: [0.5, 1.5, 1.8, 2.4, 3.5],
  },
  v14bround: {
    ...player, match: 'v14bround', from: 18.5, d: 4.5, acts: trigger,
    show: ['.event-banner'], css: only('.event-banner'), stills: [0.4, 1.6, 2.1, 3.5],
  },
  // Two seconds of simulation per output second, continuous from the kill through expiry.
  v14bdrop: {
    ...camera, match: 'v14bdrop', from: 18.5, d: 6.5, slow: 2,
    cam: [[0, 88, 72, 700, 0, 32, 605, 50], [2, 63, 55, 669, 0, 6, 605, 47],
      [6.5, 23, 42, 661, 0, 5, 605, 44]],
    stills: [0.5, 1, 2.5, 5.5, 6, 6.4],
  },
  v14bteam: {
    ...player, match: 'v14bteam', from: 17.9, d: 3.2, slow: 0.55, css: clean,
    js: player.js + H.turn(0, 1) + 'window.__nogun=true;', fov: [36, 46],
    stills: [0.3, 0.9, 1.4, 2.9],
  },
  v14blava: {
    ...camera, match: 'v14blava', from: 19.2, d: 4, slow: 0.65,
    cam: [[0, 510, 135, 580, 360, 50, 392, 55], [4, 460, 110, 560, 325, 72, 421, 43]],
    stills: [0.4, 1.05, 1.65, 2.25, 2.8, 3.8],
  },
};
