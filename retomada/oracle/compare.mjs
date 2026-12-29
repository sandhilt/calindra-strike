// Compares a built map's solids with the ones exported from the approved 3D preview, on a voxel grid.
// Only boxes with a colour count: the others are furniture and machines, which arrive with their models.
// usage: node retomada/oracle/compare.mjs [mapId=base] [maxClusters=40]
import { readFileSync } from 'node:fs';
import { getMaps } from '../../shared/src/index.ts';
const [, , id = 'base', limit = '40'] = process.argv;
const map = getMaps().find((m) => m.id === id);
if (!map) throw new Error('no map ' + id);
const S = 14, Y0 = -1010, X0 = -2520, Z0 = -1960, NX = 360, NY = 97, NZ = 280;
const lo = (v, o) => Math.max(0, Math.ceil((v - o) / S - 0.5)), hi = (v, o, n) => Math.min(n, Math.ceil((v - o) / S - 0.5));
const raster = (boxes) => {
  const g = new Uint8Array(NX * NY * NZ);
  for (const [a, b, c, d, e, f] of boxes) for (let x = lo(a, X0); x < hi(d, X0, NX); x++) for (let y = lo(b, Y0); y < hi(e, Y0, NY); y++) for (let z = lo(c, Z0); z < hi(f, Z0, NZ); z++) g[(x * NY + y) * NZ + z] = 1;
  return g;
};
// thin sheets fall between voxel centres, so every box is at least one voxel thick on each axis
const fat = ([a, b, c, d, e, f]) => { const w = (p, q) => (q - p < S ? [(p + q) / 2 - S / 2, (p + q) / 2 + S / 2] : [p, q]); const [x, X] = w(a, d), [y, Y] = w(b, e), [z, Z] = w(c, f); return [x, y, z, X, Y, Z]; };
const want = raster(JSON.parse(readFileSync(new URL('./solids.json', import.meta.url))).filter((q) => q[7] === 1 && q[6]).map(fat));
const got = raster(map.boxes.filter((b) => b.solid && b.mat !== 'clip').map((b) => fat([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z])));
const near = (g, x, y, z) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) if (g[((x + i) * NY + y + j) * NZ + z + k]) return true; return false; };
const clusters = new Map(); let solid = 0, missing = 0, extra = 0;
for (let x = 1; x < NX - 1; x++) for (let y = 1; y < NY - 1; y++) for (let z = 1; z < NZ - 1; z++) {
  const at = (x * NY + y) * NZ + z; if (want[at]) solid++;
  if (want[at] === got[at]) continue;
  const kind = want[at] ? 'missing' : 'extra';
  if (near(want[at] ? got : want, x, y, z)) continue;
  want[at] ? missing++ : extra++;
  const key = [kind, ...[[x, X0], [y, Y0], [z, Z0]].map(([v, o]) => Math.floor((v * S + o) / 200) * 200)].join(' ');
  clusters.set(key, (clusters.get(key) ?? 0) + 1);
}
console.log({ solidVoxels: solid, missing, extra, missingPercent: +(missing / solid * 100).toFixed(2), extraPercent: +(extra / solid * 100).toFixed(2) });
for (const [k, n] of [...clusters].sort((a, b) => b[1] - a[1]).slice(0, +limit)) console.log(n, k + '  (200-unit cell corner x y z)');
