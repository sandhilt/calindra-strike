import { SHOTS, H } from './shots.mjs';
// y07: LMS round's first blood (match lms, the kill at 91.84 s, killer BOT Skadi on BOT Odin); the banner is the .announce title.
// y08: the player's own triple kill (match xstreak, recorded by act-streak.mjs on port 7464).
// y09: spectator camera changes: first person, behind the player, then the free camera (match xctf, bot Tyr).
const CLICK = "document.querySelector('.watch-mode').click();window.__pump();__clock.step(34);";
const BIG = '.announce{font-size:150px!important;letter-spacing:-0.02em}.announce-sub{font-size:26px!important;padding:10px 20px!important}';
export default {
  y09g: { match: 'lms', from: 3, d: 6, js: H.over, show: ['.watch-bar'], css: '.watch-bar{top:250px!important;bottom:auto!important;left:50%!important;transform:translateX(-50%) scale(1.5)!important;transform-origin:top center}', acts: [], stills: [1, 3, 5] },
  y08: { match: 'xstreak', player: true, from: 30.6, d: 5, js: '', show: ['.announce', '.announce-sub'], css: BIG, acts: [], stills: [0.5, 1.5, 2.6, 4] },
  y07: { match: 'lms', from: 91.5, d: 5, js: H.follow('BOT Skadi', 'travada'), show: ['.announce', '.announce-sub'], css: BIG, acts: [], stills: [0.5, 1.2, 2.2, 3.5] },
  y09: { match: 'xctf', from: 47.5, d: 8, js: H.follow('bot Tyr', '1ª'), show: ['.watch-bar'], acts: [[2.6, CLICK], [5.2, CLICK + CLICK]], stills: [1, 3.5, 6] },
};

export const Y08 = {};
