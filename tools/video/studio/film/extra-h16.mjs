// y34 (Forja new scenery, not the Vulcao variant): the forge furniture of the base quadrant (x > 0, z < 0), from forja-forge.ts.
// Late afternoon is tod 9 to 11 min of the 15 min day cycle (dayCycleAt), dusk from 9 min; night is 11 to 13 min.
const FIRE = { tod: [9.3, 9.8] };
export default {
  // brick furnace, three quarter view: the mouth at (752, 28, -700), then up to the chimney top at y 160 and its smoke.
  y34a: { ...FIRE, d: 3.6, url: '?viewer&map=forja&mode=ffa', cam: [
    [0, 606, 40, -576, 752, 30, -698, 56],
    [1.8, 690, 46, -540, 752, 36, -700, 54],
    [3.6, 600, 112, -660, 752, 150, -732, 52]], acts: [], stills: [0.2, 1.8, 3.4] },
  // anvil on its stump at (818, 30, -748), then through the south warehouse door to the workbench at (1000, 36, -1170).
  y34b: { ...FIRE, d: 2.4, url: '?viewer&map=forja&mode=ffa', cam: [
    [0, 790, 64, -628, 818, 26, -748, 54],
    [1.2, 928, 100, -700, 980, 40, -1100, 60],
    [2.4, 928, 100, -700, 1000, 36, -1170, 60]], acts: [], stills: [0.2, 1.2, 2.2] },
  // two quick views cut at 1.1 s: the coal bin with its rust barrels (1400, -900), then the ingot pile (1470, -1100).
  y34c: { ...FIRE, d: 2.4, url: '?viewer&map=forja&mode=ffa', cam: [
    [0, 1500, 62, -820, 1420, 22, -895, 56],
    [1.1, 1490, 66, -834, 1420, 24, -895, 54],
    [1.13, 1310, 80, -1100, 1470, 28, -1100, 56],
    [2.4, 1322, 78, -1060, 1470, 26, -1100, 54]], acts: [], stills: [0.2, 0.9, 1.6, 2.3] },
  // night, wide: the neon wash on the north perimeter wall and its floor glow.
  y34d: { tod: [12.0, 12.2], d: 2.6, url: '?viewer&map=forja&mode=ffa', cam: [
    [0, 260, 70, -1080, 0, 14, -1530, 62],
    [2.6, -90, 70, -1018, 0, 14, -1530, 62]], acts: [], stills: [0.2, 1.3, 2.5] },
};
