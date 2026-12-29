// Shopping Valhalla shop peculiarities (h13): each clip shows one shop's sign and its own goods.
// Mirante shops sit at y 384 (DECK3); sign boxes from shared/src/maps (see brands.ts). Day look: tod pinned to the start of the cycle.
const DAY = [0, 0];
const shopUrl = '?viewer&map=shopping&mode=ffa';
export default {
  y28a: { d: 4, tod: DAY, url: shopUrl, cam: [[0, -1152, 70, -1060, -1152, 150, -1256, 62], [4, -384, 70, -1060, -384, 150, -1256, 62]], stills: [0.2, 2, 3.8] },
  y28b: { d: 3.2, tod: DAY, url: shopUrl, cam: [[0, -428, 455, 1085, -428, 565, 1254, 58], [3.2, -428, 432, 1190, -428, 430, 1420, 62]], stills: [0.2, 1.6, 3.0] },
  y28c: { d: 3.2, tod: DAY, url: shopUrl, cam: [[0, 428, 455, -1085, 428, 565, -1254, 58], [3.2, 440, 510, -1300, 428, 440, -1527, 60]], stills: [0.2, 1.6, 3.0] },
  y28d: { d: 3.2, tod: DAY, url: shopUrl, cam: [[0, 1036, 455, -1085, 1036, 565, -1254, 58], [3.2, 1000, 430, -1270, 968, 415, -1380, 58]], stills: [0.2, 1.6, 3.0] },
  y28e: { d: 2.8, tod: DAY, url: shopUrl, cam: [[0, 732, 455, -1085, 732, 565, -1254, 58], [2.8, 800, 455, -1290, 811, 420, -1396, 56]], stills: [0.2, 1.4, 2.6] },
  y28f: { d: 1.8, tod: DAY, url: shopUrl, cam: [[0, 234, 455, 1085, 234, 565, 1254, 58], [1.8, 234, 440, 1200, 234, 430, 1400, 60]], stills: [0.2, 0.9, 1.7] },
  y28g: { d: 1.8, tod: DAY, url: shopUrl, cam: [[0, -1152, 75, 1050, -1152, 150, 1254, 58], [1.8, -1152, 70, 1180, -1152, 110, 1440, 60]], stills: [0.2, 0.9, 1.7] },
  y28h: { d: 1.8, tod: DAY, url: shopUrl, cam: [[0, -730, 455, -1085, -730, 565, -1254, 58], [1.8, -730, 440, -1250, -730, 420, -1480, 62]], stills: [0.2, 0.9, 1.7] },
  y28i: { d: 2.4, tod: DAY, url: shopUrl, cam: [[0, 252, 418, -1070, 252, 402, -1174, 46], [2.4, 252, 412, -1110, 252, 398, -1174, 40]], stills: [0.2, 1.2, 2.2] },};
