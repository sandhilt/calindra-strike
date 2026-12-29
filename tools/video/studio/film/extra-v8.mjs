import { SHOTS, H } from './shots.mjs'; import fix3 from './extra-fix3.mjs';
const cam = [[0, -40, 330, 760, 0, 90, 0, 62], [13, 150, 250, 560, 0, 125, 0, 62]];
const box = { cam: [[0, 80, 433, 764, 0, 410, 880, 54], [7.8, 48, 430, 768, 0, 410, 880, 52]], d: 7.8 };
export default {
  v8fa: { d: 13, url: '?viewer&map=forja&mode=tdm', cam, flow: true, stills: [0.2, 6, 12.5] },
  v8fb: { d: 13, url: '?viewer&map=forja-vulcao&mode=tdm', cam, flow: true, stills: [0.2, 6, 12.5] },
  v8nat: { d: 3.4, url: '?viewer&map=shopping-natal&mode=ffa', cam: [[0, -620, 420, 560, 60, 210, -120, 66], [3.4, -480, 330, 440, 60, 170, -120, 62]], stills: [.3, 1.6, 3.2] },
  v8ba: { ...fix3.e03e2, ...box, from: 98.5, stills: [0.5, 4, 7.5] }, v8bb: { ...fix3.y01b, ...box, stills: [0.5, 4, 7.5] },
};
