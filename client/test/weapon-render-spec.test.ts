import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPON, WEAPONS, reloadCursor, reloadTotalTicks, type WeaponDef, type WeaponId } from '@calindra-strike/shared';
import { DEFAULT_KICK, REFLEX_RISE_UNITS, renderSpec } from '../src/game/render/weapon-render-spec.ts';
import { reloadMechanism, reloadPose } from '../src/game/render/reload-anim.ts';
import { kickFeelFor, usesKickFeel } from '../src/game/render/kick-anim.ts';
import { placementFor } from '../src/game/render/weapon-placement.ts';
import { Box3, Mesh, Object3D, TorusGeometry, Vector3 } from 'three';
import { RETICLE_MATERIAL, buildSingleWeapon, buildWeapon, type WeaponSkin } from '../src/game/render/weapons3d.ts';
import { RUNES } from '../src/game/render/runes.ts';

function measurements(id: WeaponId, skin: WeaponSkin) {
  const { group, muzzle, rig } = buildWeapon(id, 12, skin);
  const bounds = new Box3().setFromObject(group, true);
  return [bounds.min, bounds.max, muzzle.position, rig.magazine?.position, rig.magDown, rig.bolt?.position,
    rig.boltPull, rig.boltGrip, rig.supportBoltGrip, rig.handTarget, rig.shell?.position, rig.casing?.position,
    rig.cover?.position, rig.drum?.group.position, rig.supportHandReach]
    .map(point => point?.toArray().map(value => Number(value.toFixed(5))) ?? null);
}

// Bounding corners and rig points captured on P1b before the family builders.
const BASELINE: Readonly<Record<string, ReturnType<typeof measurements>[]>> = {
  hammer: [
    [[-7,-7.9,-3.8],[7,19.8,3.8],[0,16,-3.5],null,[0,-1,0],null,[0,0,0],null,null,[0,0,0],null,null,null,null,null],
    [[-7,-8,-5],[7,21,5],[0,16,-3.5],null,[0,-1,0],null,[0,0,0],null,null,[0,0,0],null,null,null,null,null],
  ],
  pistol: [
    [[-0.85,-5.16761,-6.5],[0.85,3.35,2.69358],[0,2,-6.8],[0,-2.4,0.9],[0,-0.96891,0.2474],[0,0,0],[0,0,3.4],null,[-1,2.6,-0.5],[0,-5.6,0.9],null,null,null,null,null],
  ],
  // The R7's red dot optic tops out at 7.9 (its upper frame bar over the dot, 6.2 up).
  rifle: [
    [[-3.6,-9.65446,-33.8],[1.65,7.9,14.5],[0,1.8,-34],[0,-0.9,-8],[0,-0.98723,-0.15932],[0,0,0],[0,0,4.5],[-2.7,-0.7,-4.6],[-2.7,-0.7,-4.6],[0,-4.1,-8],null,null,null,null,null],
  ],
  smg: [
    [[-2.85,-8.99621,-14],[1.55,5.3,11.5],[0,1.6,-14.5],[0,-4,-5.5],[0,-0.9968,-0.07991],[0,0,0],[0,0,4.5],null,[-2.65,3.3,-2],[0,-7.2,-5.5],null,null,null,null,null],
  ],
  shotgun: [
    [[-1.5,-5.2089,-29],[1.5,3.45,16.72261],[0,2.1,-29.5],null,[0,-1,0],[0,0,0],[0,0,5],null,null,[-0.5,-4.6,-3.6],[-0.5,-2.3,-5],null,null,null,null],
  ],
  sniper: [
    [[-1.85236,-7.25,-41.7],[3.95,7.6,16.5],[0,1.8,-42],[0,-3.6,-6],[0,-1,0],[0,0,0],[0,0,5.5],[4.4,2.2,1.8],null,[0,-6.8,-6],null,[2.2,2.4,1],null,null,null],
  ],
  lmg: [
    [[-4.8,-7.05,-33.5],[3.9,6.7,15],[0,2,-34],[-0.6,-3.8,-4],[0,-1,0],[0,0,0],[0,0,5],null,[3.9,3,-1],[-4.5,4,-6],null,null,[2.3,4.5,-7.5],null,[-4.5,4,-6]],
  ],
  mgl: [
    [[-5.675,-8.35033,-25.035],[5.675,9.6,10.7],[0,4.6,-25],null,[0,-1,0],null,[0,0,0],null,null,[-6,-4,-8.5],null,null,[-4.5,0.4,-8.5],[4.5,0.4,0],[-6,-4,-8.5]],
  ],
};

for (const def of WEAPONS) {
  const baseline = BASELINE[def.key];
  if (!baseline) continue;
  test(`${def.tag} preserves its P1b model bounds and rig anchors`, () => {
    assert.deepEqual(measurements(def.id, 'standard'), baseline[0]);
    assert.deepEqual(measurements(def.id, 'carrapeta'), baseline[1] ?? baseline[0]);
    assert.deepEqual(measurements(def.id, 'toy'), baseline[1] ?? baseline[0]);
  });
}

test('every weapon supplies render tuning and the parts required by its family', () => {
  for (const def of WEAPONS) {
    const spec = renderSpec(def.id);
    const { family, rig, muzzle } = buildWeapon(def.id, 12);
    assert.equal(family, spec.family);
    assert.equal(muzzle, rig.muzzle);
    assert.deepEqual(muzzle.position.toArray(), spec.muzzle);
    assert.ok(rig.supportGrip.toArray().every(Number.isFinite));
    assert.ok(rig.handTarget.toArray().every(Number.isFinite));
    assert.ok(Number.isFinite(rig.sightTop));
    assert.ok(spec.placement.scale > 0);
    assert.ok(spec.tracer.standard.pelletsPerShot >= 0);
    assert.equal(rig.ejectionPort !== null, spec.casing !== null);
    assert.ok(spec.casing === null || spec.casing.scale > 0);
    assert.ok(spec.smoke === null || spec.smoke.heatPerShot > 0);
    if (family === 'melee') {
      assert.equal(def.reloadTiming, null);
      assert.equal(spec.voice, null);
      continue;
    }
    if (def.shield !== undefined) {
      // The shield never fires or reloads, so it has no shot sound, no casing and no smoke.
      assert.equal(def.reloadTiming, null);
      assert.equal(spec.voice, null);
      assert.equal(spec.casing, null);
      assert.equal(spec.smoke, null);
      continue;
    }
    assert.ok(spec.voice && spec.voice.gain > 0);
    assert.ok(def.reloadTiming && reloadTotalTicks(def.reloadTiming, def.mag) > 0);
    if (reloadMechanism(def.id).kind === 'drum') {
      assert.ok(rig.drum && rig.cover && rig.supportHandReach);
      assert.equal(rig.drum.chambers.length, def.mag);
      assert.equal(rig.drum.ejectOnFire, family === 'special');
      if (family === 'revolver') {
        assert.ok(rig.bolt && spec.smoke);
        assert.equal(spec.casing, null);
        assert.ok(rig.coverOpenRad > 0);
      }
      continue;
    }
    assert.ok(rig.ejectionPort && rig.bolt);
    assert.ok(spec.casing);
    if (def.suppressed) assert.equal(spec.smoke, null);
    else assert.ok(spec.smoke);
    if (family === 'shotgun') assert.ok(rig.shell);
    else assert.ok(rig.magazine);
    if (family === 'sniper' && spec.shotMotion === 'bolt') assert.ok(rig.boltGrip && rig.casing);
    if (family === 'lmg') assert.ok(rig.belt && rig.cover && rig.supportHandReach);
  }
});

test('Skadi seats its magazine lengthwise on the receiver and draws it off to the side on reload', () => {
  const { rig, muzzle } = buildWeapon(WEAPON.SKADI);
  assert.ok(rig.magazine && rig.magazineGrip && rig.supportBoltGrip);
  const bounds = new Box3().setFromObject(rig.magazine, true);
  assert.ok(bounds.max.z - bounds.min.z > bounds.max.y - bounds.min.y);
  assert.ok(bounds.min.y > muzzle.position.y);
  assert.ok(rig.sightTop > bounds.max.y);
  assert.deepEqual(rig.magDown.toArray(), [-1, 0, 0]);
});

test('the bullpup rifles seat their magazines behind the firing grip', () => {
  for (const id of [WEAPON.FREYR, WEAPON.VIDAR]) {
    const { rig } = buildWeapon(id);
    assert.ok(rig.magazine);
    const bounds = new Box3().setFromObject(rig.magazine, true);
    assert.ok(bounds.min.z > 2);
  }
});

test('self-loading snipers rack their charging handle with the supporting hand, not by turning a bolt', () => {
  for (const id of [WEAPON.FENRIR, WEAPON.SURTR]) {
    const { spec, rig } = buildWeapon(id);
    // The handle rides up into its notch (the Fenrir's slap), but the shooting hand never leaves the grip and no bolt is turned.
    assert.ok(rig.bolt && rig.supportBoltGrip && rig.boltLift > 0);
    assert.equal(rig.boltGrip, null);
    assert.equal(spec.shotMotion, undefined);
  }
  const scout = buildWeapon(WEAPON.ULLR);
  assert.ok(scout.rig.boltGrip && scout.rig.casing);
  assert.equal(scout.spec.shotMotion, 'bolt');
});

test('an unregistered weapon cannot build an icon using another weapon model', () => {
  assert.throws(() => buildWeapon(-1 as WeaponId), /Missing render spec/);
});

// Samples every half tick, including single-shell and full shotgun reloads. The hash covers the whole `ReloadPose`, so adding
// a field changes the hashes of sampled reloads. Refresh them when a reload is choreographed again, after checking that the kick and
// the placement are the same.
const ANIMATION_BASELINE: Readonly<Record<string, string>> = {
  hammer: 'd026c23ff3f25a61001df3b89654709875e356ed9f9fd02238285f333ba1b164',
  pistol: '4faddc603f69c6a8d2563f44f4c78b8cce68fa1ab0a36d9dff013352981fe743',
  rifle: '301ebd2743cd71db4535759f16dab67aa53f7e8b658abb6bd6e8b7e7d72674f1',
  smg: '3fb045f6f0902141be75d13caf0d268370c566a4c6bf48439b5e27c16fb1a70d',
  shotgun: '522ea7360f4e4c0c3ee8b9466dc6cba0a683cc3f95f187185c527b22c1f21848',
  sniper: '214543588ef87565fe8f39985e61a5eb9b2090c60a943e45521b871cfbbff0c1',
  lmg: '3d8e94e2bbc3658b0ae39103eee9f7186651964b5b2a40f17f36d348bf853ec5',
  mgl: '605921ae80f0ee8f447ed4dd0322a919634fb9bb22aae9ce34ccfc8a819e32ce',
};

function sampleAnimation(def: WeaponDef): string {
  const timing = def.reloadTiming;
  const shellCounts = timing?.kind === 'shells' ? [1, def.mag] : [0];
  const poses = shellCounts.map(shells => timing && Array.from(
    { length: reloadTotalTicks(timing, shells) * 2 + 1 },
    (_, i) => reloadPose(reloadCursor(timing, i / 2, shells), def.id, shells),
  ));
  const values = JSON.stringify([poses, kickFeelFor(def.id), placementFor(def.id)],
    (_key, value) => typeof value === 'number' ? Number(value.toFixed(8)) : value);
  return createHash('sha256').update(values).digest('hex');
}

test('reload poses, kick feel and placement match the P1b samples', () => {
  for (const def of WEAPONS) {
    const previous = ANIMATION_BASELINE[def.key];
    if (previous) assert.equal(sampleAnimation(def), previous, def.tag);
  }
});

test('a gun with a red dot ADS carries a reflex sight on its model, and only those guns', () => {
  for (const def of WEAPONS) {
    const spec = renderSpec(def.id);
    const hasDot = def.ads?.kind === 'dot';
    assert.equal(Boolean(spec.dot), hasDot, def.tag + ': dot ADS and a reflex mount go together');
  }
});

test('the Corvos rise while they reload, so each gun\'s magazine exchange is in view', () => {
  const spec = renderSpec(WEAPON.CORVOS);
  assert.ok(spec.dual, 'the Corvos are the dual pistols');
  assert.ok((spec.reloadRiseUnits ?? 0) > 0);
});

/** Reflex sights: the R7's open frame with the lit rune of the table as its reticle, laid on the sight line. */
const REFLEX_SIGHT_IDS = [WEAPON.RIFLE, WEAPON.SKADI, WEAPON.HEIMDALL, WEAPON.TYR];

test('every reflex sight is the open frame, with its rune centred on its sight line', () => {
  for (const id of REFLEX_SIGHT_IDS) {
    const spec = renderSpec(id);
    assert.ok(spec.dot, `${id} has a reflex sight`);
    assert.ok(spec.dot.rune in RUNES, `${id} draws a rune of the table`);
    assert.equal(spec.dot.rail + REFLEX_RISE_UNITS * spec.dot.scale, spec.sightTop);
    const { group } = buildSingleWeapon(id);
    group.traverse(node => {
      assert.ok(!(node instanceof Mesh && node.geometry instanceof TorusGeometry), `${id} has no ring round its sight`);
    });
    // The reticle's centre dot is the lit box laid on the rune's origin.
    const dots: Mesh[] = [];
    group.traverse(node => {
      if (node instanceof Mesh && node.material === RETICLE_MATERIAL) dots.push(node);
    });
    assert.ok(dots.some(dot => Math.abs(dot.position.x) < 1e-9 && Math.abs(dot.position.y - spec.sightTop) < 1e-9), `${id} reticle origin is on sightTop`);
  }
});

test('the M4 has a flat-top rail of ribs and a front sight post, and the sight stands on the rail', () => {
  const spec = renderSpec(WEAPON.HEIMDALL);
  assert.ok(spec.family === 'rifle' && spec.geometry.flatTop, 'the M4 names a flat top');
  const { group } = buildSingleWeapon(WEAPON.HEIMDALL);
  group.updateMatrixWorld(true);
  const { from, to } = spec.geometry.flatTop;
  const railMeshes: Mesh[] = [];
  group.traverse(node => {
    if (!(node instanceof Mesh)) return;
    const box = new Box3().setFromObject(node);
    if (box.min.z <= to + 0.6 && box.max.z >= from - 0.6 && box.max.y - box.min.y < 0.4) railMeshes.push(node);
  });
  assert.equal(railMeshes.length, 1, 'the rail is one merged mesh');
  const rail = new Box3().setFromObject(railMeshes[0]);
  assert.ok(Math.abs(rail.min.z - to) < 1e-3 && Math.abs(rail.max.z - from) < 1e-3, 'the rail runs the length it names');
  assert.ok(rail.max.y < spec.sightTop - 1, 'the rail is well under the aim point');
});

/** Guns that lost the red dot and carry iron sights instead. */
const IRON_SIGHT_IDS = [
  WEAPON.SKULD, WEAPON.SINDRI, WEAPON.GUNGNIR, WEAPON.HUGINN, WEAPON.CORVOS, WEAPON.TEMPESTADE, WEAPON.SLEIPNIR,
  WEAPON.LOKI, WEAPON.HEL, WEAPON.VALQUIRIA, WEAPON.BERSERKER, WEAPON.FREYR,
];

/** The tops of a gun's sight parts: its pistol style parts marked `sight`, or its sight blocks. */
function sightTops(id: WeaponId): number[] {
  const spec = renderSpec(id);
  const blocks = spec.family === 'pistol' ? Object.values(spec.geometry.style) : (spec.sights ?? []);
  return blocks.flatMap(block => ('box' in block && block.sight ? [block.box[4] + block.box[1] / 2] : []));
}

test('every gun that lost its red dot has iron sights, and their highest point is its sightTop', () => {
  for (const id of IRON_SIGHT_IDS) {
    const def = WEAPONS.find(d => d.id === id);
    assert.equal(def?.ads?.kind, 'sights', `${def?.tag} aims over iron sights`);
    assert.equal(renderSpec(id).dot, undefined, `${def?.tag} has no ring sight`);
    const tops = sightTops(id);
    assert.ok(tops.length >= 2, `${def?.tag} has a rear and a front sight`);
    assert.ok(Math.abs(Math.max(...tops) - renderSpec(id).sightTop) < 1e-9, `${def?.tag} sightTop is the top of its sights`);
  }
});

/** The pistols whose silhouettes are new. */
const NEW_PISTOL_IDS = [WEAPON.SKULD, WEAPON.SINDRI, WEAPON.GUNGNIR, WEAPON.HUGINN, WEAPON.CORVOS];

test('each new pistol reaches its muzzle at its front, so no part of it sticks out past the shot', () => {
  for (const id of NEW_PISTOL_IDS) {
    const { group, muzzle } = buildSingleWeapon(id);
    const bounds = new Box3().setFromObject(group, true);
    assert.ok(Math.abs(bounds.min.z - muzzle.position.z) <= 0.2, `${id} front ${bounds.min.z} vs muzzle ${muzzle.position.z}`);
  }
});

test('every burst weapon uses a rolling KickFeel so its staggered rounds smooth out', () => {
  const burstWeapons = WEAPONS.filter((def) => def.burst !== undefined);
  assert.ok(burstWeapons.length >= 2);
  for (const def of burstWeapons) {
    const spec = renderSpec(def.id);
    assert.equal(usesKickFeel(spec), true, `${def.tag} drives body recoil through KickFeel`);
    assert.ok(spec.kick.pushPerShot > 0 && spec.kick.pushMax > 0, `${def.tag} accumulates a rolling push`);
    assert.ok(spec.kick.thumpPerShot < DEFAULT_KICK.thumpPerShot, `${def.tag} uses a smaller per-round thump`);
  }
});

for (const skin of ['standard', 'carrapeta'] as const) {
  test(`Sleipnir (${skin}) has a raised spine and an open notch framing the front bead`, () => {
    const { group, rig } = buildSingleWeapon(WEAPON.SLEIPNIR, 0, skin);
    const boxes: Box3[] = [];
    group.traverseVisible(node => {
      if (node instanceof Mesh) boxes.push(new Box3().setFromObject(node, true));
    });
    const topAt = (x: number) => Math.max(...boxes
      .filter(b => b.min.x <= x && x <= b.max.x && b.min.z < 0 && b.max.z > 0)
      .map(b => b.max.y));
    for (const side of [-1, 1]) {
      assert.ok(topAt(0) > topAt(side * 1.3), 'spine above arm');
      assert.ok(topAt(side * 1.3) > topAt(side * 1.65), 'arm inset from receiver edge');
    }
    const sights = boxes.filter(b => b.max.y >= rig.sightTop - 0.01);
    const rear = sights.filter(b => b.min.z > 0);
    assert.ok(rear.some(b => b.max.x < 0) && rear.some(b => b.min.x > 0));
    const bead = sights.find(b => b.max.z < 0 && b.min.x < 0 && b.max.x > 0);
    assert.ok(bead);
    const sightLine = new Box3(
      new Vector3(bead.min.x, bead.min.y, bead.max.z + 0.01),
      new Vector3(bead.max.x, rig.sightTop, Infinity),
    );
    assert.ok(boxes.every(b => !b.intersectsBox(sightLine)), 'full bead visible through the notch');
  });
}
