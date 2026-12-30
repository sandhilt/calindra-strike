import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWeatherMix, getMaps, rainReach, weatherCycleOf, weatherMix, type Box } from '@calindra-strike/shared';
import * as THREE from 'three';
import {
  FOG_BANK_COUNT,
  FOG_BANK_UNDERGROUND_Y,
  FogBanksView,
  fogBankOpacity,
  fogBankTarget,
  isOutdoorPoint,
  isViewerOutdoors,
} from '../src/game/render/fog-banks.ts';
import { QUALITY } from '../src/game/render/quality.ts';

const BOUNDS = { minX: -1200, maxX: 1200, minZ: -1200, maxZ: 1200 };
const box = (min: [number, number, number], max: [number, number, number], over: Partial<Box> = {}): Box => ({
  min: { x: min[0], y: min[1], z: min[2] },
  max: { x: max[0], y: max[1], z: max[2] },
  mat: 'concrete',
  solid: true,
  shootThrough: false,
  visible: true,
  ...over,
});

function spritesOf(view: FogBanksView): THREE.Sprite[] {
  const out: THREE.Sprite[] = [];
  view.group.traverse((obj) => {
    if (obj instanceof THREE.Sprite) out.push(obj);
  });
  return out;
}

test('fog banks activate only in dense fog without dust or snow', () => {
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('fog'))), 1);
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('sandstorm'))), 0);
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('snow'))), 0);
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('clear'))), 0);
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('rain'))), 0);
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('hail'))), 0);
  assert.equal(fogBankTarget(weatherMix(weatherCycleOf('dustDevil'))), 0);
});

test('fog banks stay out of buildings, vents and underground', () => {
  const reach = rainReach([box([-300, 140, -300], [300, 160, 300])], BOUNDS);
  assert.equal(isOutdoorPoint(reach, 0, 0), false, 'under a roof');
  assert.equal(isOutdoorPoint(reach, 600, 0), true, 'open ground');
  assert.equal(isViewerOutdoors(reach, { x: 0, y: 64, z: 0 }), false, 'inside a building');
  assert.equal(isViewerOutdoors(reach, { x: 0, y: 200, z: 0 }), true, 'standing on a roof');
  assert.equal(isViewerOutdoors(reach, { x: 600, y: 64, z: 0 }), true, 'standing outdoors');
  assert.equal(isViewerOutdoors(reach, { x: 600, y: FOG_BANK_UNDERGROUND_Y, z: 0 }), false, 'underground');
});

test('fog banks build nothing on performance, half on low, and full count on high', (t) => {
  const reach = rainReach([], BOUNDS);
  const perf = new FogBanksView(reach, QUALITY.performance.fogBanks);
  const low = new FogBanksView(reach, QUALITY.low.fogBanks);
  const high = new FogBanksView(reach, QUALITY.high.fogBanks);
  t.after(() => {
    perf.dispose();
    low.dispose();
    high.dispose();
  });
  assert.equal(spritesOf(perf).length, 0);
  assert.equal(spritesOf(low).length, Math.round(FOG_BANK_COUNT * 0.5));
  assert.equal(spritesOf(high).length, FOG_BANK_COUNT);
});

test('fog banks show outdoors in fog, hide indoors/underground, drift over time and fade near the camera', (t) => {
  const base = getMaps().find((candidate) => candidate.id === 'base')!;
  const reach = rainReach(base.boxes, base.bounds);
  const view = new FogBanksView(reach, QUALITY.high.fogBanks);
  t.after(() => view.dispose());

  const fog = weatherMix(weatherCycleOf('fog'));
  // First frame settles immediately for late joins and paused stills.
  view.update(0, { x: 0, y: 260, z: 0 }, fog);
  assert.equal(view.density, 1);
  const outdoor = spritesOf(view).filter((s) => s.visible);
  assert.ok(outdoor.length > 0, 'some banks visible outdoors');
  for (const sprite of outdoor) {
    assert.ok(isOutdoorPoint(reach, sprite.position.x, sprite.position.z), 'no visible bank sits over a roof');
  }

  const first = outdoor[0];
  const xBefore = first.position.x;
  view.update(1, { x: 0, y: 260, z: 0 }, fog);
  assert.notEqual(first.position.x, xBefore, 'banks drift over time');

  // Inside the bunker and underground: zero visible banks.
  view.update(0.1, { x: 0, y: 64, z: 0 }, fog);
  assert.equal(spritesOf(view).filter((s) => s.visible).length, 0, 'no bank inside bunker');
  view.update(0.1, { x: 2000, y: -200, z: 2000 }, fog);
  assert.equal(spritesOf(view).filter((s) => s.visible).length, 0, 'no bank underground');

  // Clear weather eases density down instead of popping.
  const clear = createWeatherMix();
  view.update(0.5, { x: 2000, y: 64, z: 2000 }, clear);
  assert.ok(view.density < 1 && view.density > 0);
  assert.equal(fogBankOpacity(1, 50), 0, 'invisible when right on top of the camera');
  assert.ok(fogBankOpacity(1, 250) > 0, 'visible further out');
});

test('fog banks dispose every owned material once', () => {
  const reach = rainReach([], BOUNDS);
  const view = new FogBanksView(reach, QUALITY.high.fogBanks);
  const materials = spritesOf(view).map((sprite) => sprite.material);
  let disposed = 0;
  for (const mat of materials) mat.addEventListener('dispose', () => disposed++);
  view.dispose();
  assert.equal(disposed, materials.length);
  assert.equal(view.group.parent, null);
  view.dispose();
  assert.equal(disposed, materials.length);
});
