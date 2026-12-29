import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ERUPTION_WARNING_SECONDS, distanceFromVolcano, getMaps } from '@calindra-strike/shared';
import { POUR_MS, POUR_TAIL_MS, TENSION_RELEASE_MS } from '../src/game/eruption-timeline.ts';
import { createLavaPools } from '../src/game/render/lava-pool-view.ts';
import { QUALITY } from '../src/game/render/quality.ts';
import { SHEET_UNITS } from '../src/game/render/eruption-lava.ts';

const map = getMaps().find(m => m.id === 'forja-vulcao')!;
const start = ERUPTION_WARNING_SECONDS * 1000;
const warning = { phase: 'warning', untilMs: start } as const;

test('every tier fills before spilling, lands at flood start and runs out from the top', () => {
  assert.deepEqual([QUALITY.high.lavaDetail, QUALITY.low.lavaDetail, QUALITY.performance.lavaDetail], [2, 1, 0]);
  for (const quality of Object.values(QUALITY)) {
    const pools = createLavaPools(map, quality.lavaDetail);
    const { uHead, uTail, uDepth } = pools.mesh.material.uniforms;
    const quiet = uDepth.value;
    assert.ok(quiet > 0);
    pools.update(warning, (start - POUR_MS) / 2, 0);
    assert.ok(uDepth.value > 0 && uDepth.value < quiet);
    pools.update(warning, start - POUR_MS, 0);
    assert.equal(uDepth.value, 0);
    assert.equal(uHead.value, 0);
    pools.update(warning, start - POUR_MS / 2, 0);
    assert.equal(uHead.value, 0.5);
    pools.update(warning, start, 0);
    assert.equal(uHead.value, 1);
    pools.update(null, start + POUR_TAIL_MS / 2, start);
    assert.equal(uTail.value, 0.5);
    assert.equal(uHead.value, 1);
    pools.update(null, start + TENSION_RELEASE_MS, start);
    assert.equal(uDepth.value, quiet);
    assert.equal(uHead.value, 0);
  }
});

test('eight streams land at the square foot beyond the stairs and speaker cabinets', () => {
  const { geometry } = createLavaPools(map, 0).mesh;
  const pos = geometry.getAttribute('position');
  const surface = geometry.getAttribute('surface');
  let ends = 0;
  for (let i = 0; i < pos.count; i++) {
    if (surface.getZ(i) > 0) continue;
    // The shader cuts a strip on the corner's diagonal, so the drawn point never passes its own face.
    const out = Math.abs(surface.getZ(i) < 0 ? pos.getZ(i) : pos.getX(i));
    const across = Math.min(out, Math.abs(surface.getZ(i) < 0 ? pos.getX(i) : pos.getZ(i)));
    assert.ok(across >= 152, 'clear of the stairs');
    if (surface.getY(i) !== 1) continue;
    assert.equal(distanceFromVolcano(map.bounds, out, across), 0);
    assert.ok(Math.abs(pos.getY(i) - SHEET_UNITS) < 1e-5);
    ends++;
  }
  assert.equal(ends, 8 * 2);
});
