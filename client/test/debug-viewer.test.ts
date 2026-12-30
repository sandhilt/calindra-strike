import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER_COLORS, SPRINT_SPEED_MULT, WEAPON, WEAPONS, weaponDef } from '@calindra-strike/shared';
import { weaponPickerGroups } from '../src/game/weapon-menu.ts';
import { KONAMI_CODE, sequenceMatcher } from '../src/easter-egg.ts';
import { formatPlacement, placementFor } from '../src/game/render/weapon-placement.ts';
import { NO_MOTION, availableAnimations, deployFracOf, motionPose, stepDraw, ammoRounds, autoFireShots, previewMovementSpeed, reloadTotal, scrubTo, opensScenario, scenarioStartOf, parseColor, startReload, stepReload, viewerRequest, weaponByTag, type ReloadScrub } from '../src/debug/weapon-debug.ts';
import { parseClock, parseStudio } from '../src/debug/studio.ts';

const feed = (match: (code: string) => boolean, codes: readonly string[]) => codes.map(match);

test('the Konami code opens it, once, and only when typed in full and in order', () => {
  const match = sequenceMatcher(KONAMI_CODE);
  const hits = feed(match, KONAMI_CODE);
  assert.deepEqual(hits.slice(0, -1).every((hit) => !hit), true, 'nothing before the last key');
  assert.equal(hits.at(-1), true);
  assert.deepEqual(feed(match, KONAMI_CODE).at(-1), true, 'it can be typed again');
});

test('a wrong key starts over, and a repeated first key still counts as a start', () => {
  const match = sequenceMatcher(KONAMI_CODE);
  assert.equal(feed(match, ['ArrowUp', 'ArrowUp', 'ArrowDown', 'KeyX', ...KONAMI_CODE.slice(4)]).some(Boolean), false, 'a stray key breaks it');
  assert.equal(feed(match, ['ArrowUp', 'ArrowUp', 'ArrowUp', ...KONAMI_CODE.slice(1)]).at(-1), true, 'an extra up at the start does not swallow the attempt');
  assert.equal(feed(match, ['KeyB', 'KeyA', 'ArrowUp', 'ArrowDown']).some(Boolean), false);
});

test('every weapon has a placement, and it prints as the line to paste back', () => {
  for (const id of Object.values(WEAPON)) {
    const p = placementFor(id);
    assert.ok(p.scale > 0);
    assert.equal(p.position.length, 3);
    assert.equal(p.rotation.length, 3);
  }
  assert.equal(formatPlacement(placementFor(WEAPON.RIFLE)), '{ position: [6, -6.4, -13], rotation: [0, 0.045, 0], scale: 0.62 }');
  assert.equal(formatPlacement({ position: [1.23456, 0, -2], rotation: [0.1, 0.2, 0.30001], scale: 0.5 }), '{ position: [1.235, 0, -2], rotation: [0.1, 0.2, 0.3], scale: 0.5 }');
});

test('the viewer URL accepts every weapon tag, including unaccented lowercase tags', () => {
  for (const { id, tag } of WEAPONS) {
    assert.equal(weaponByTag(tag), id, tag);
    assert.equal(viewerRequest('?viewer&weapon=' + encodeURIComponent(tag))?.weapon, id);
  }
  assert.equal(weaponByTag('unknown'), undefined, 'no fallback, so the loop above cannot pass by default');
  assert.equal(viewerRequest('?viewer&weapon=faisca')?.weapon, WEAPON.PISTOL);
  assert.equal(viewerRequest('?viewer&weapon=trovao')?.weapon, WEAPON.SHOTGUN);
  assert.equal(viewerRequest('?viewer&weapon=ragnarok')?.weapon, WEAPON.LMG);
});

/** The scene clock and the studio rows of a URL that names neither. */
const UNTOUCHED = { clock: parseClock(new URLSearchParams()), studio: parseStudio(new URLSearchParams()) };

test('the viewer URL requires its own key and defaults unknown choices', () => {
  assert.equal(viewerRequest('?weapon=awp&aim=1'), null);
  const defaults = { weapon: WEAPON.MGL, skin: 'standard', ammo: 1, aim: false, run: false, reload: null, jam: false, weather: null, eclipse: null, flash: false, doors: null, escape: null, hazard: null, reward: null, specimen: 0, gameMode: null, laptop: null, story: null, restaurant: null, lunch: null, eruption: null, floodAt: null, burn: null, map: null, panel: true, fps: null, color: null, spectate: null, carry: null, walk: false, vest: false, aura: null, fall: null, shield: false, inspect: false, animate: false, hands: false, view: null, outfits: null, ...UNTOUCHED };
  assert.deepEqual(viewerRequest('?viewer&weapon=unknown&skin=unknown&aim=true&reload=bad'), { ...defaults, studio: { ...defaults.studio, weapon: 'unknown' } });
  assert.deepEqual(viewerRequest('?viewer&skin=standard&reload='), defaults);
});

test('the viewer URL holds the magazine at a fraction of full, full by default and within 0 to 1', () => {
  assert.equal(viewerRequest('?viewer&weapon=faisca&ammo=0.5')?.ammo, 0.5);
  assert.equal(viewerRequest('?viewer&weapon=faisca&ammo=0')?.ammo, 0);
  assert.equal(viewerRequest('?viewer&weapon=faisca&ammo=2')?.ammo, 1);
  assert.equal(viewerRequest('?viewer&weapon=faisca&ammo=-1')?.ammo, 0);
  assert.equal(viewerRequest('?viewer&weapon=faisca&ammo=lots')?.ammo, 1);
  assert.equal(viewerRequest('?viewer&weapon=faisca')?.ammo, 1);
});

test('the viewer shows the rounds of a magazine at a fraction of full, rounded to the nearest round', () => {
  const def = weaponDef(WEAPON.RIFLE);
  assert.deepEqual(ammoRounds(def, 1), { mag: def.mag, capacity: def.mag });
  assert.deepEqual(ammoRounds(def, 0), { mag: 0, capacity: def.mag });
  assert.equal(ammoRounds(def, 0.5).mag, Math.round(def.mag / 2));
  assert.equal(ammoRounds(def, 0.01).mag, 0);
});

test('the viewer URL holds the run pose only for run=1', () => {
  assert.equal(viewerRequest('?viewer&weapon=faisca&run=1')?.run, true);
  assert.equal(viewerRequest('?viewer&weapon=faisca&run=true')?.run, false);
});

test('the viewer URL holds the jammed pose only when asked for it', () => {
  assert.equal(viewerRequest('?viewer&weapon=awp&jam=1')?.jam, true);
  assert.equal(viewerRequest('?viewer&weapon=awp&jam=0')?.jam, false);
  assert.equal(viewerRequest('?viewer&weapon=awp&jam=true')?.jam, false, 'only the literal 1 holds it');
  for (const id of [WEAPON.HAMMER, WEAPON.MGL]) {
    assert.equal(viewerRequest(`?viewer&weapon=${encodeURIComponent(weaponDef(id).tag)}&jam=1`)?.jam, false);
  }
});

test('the viewer URL opens the explorer in a known climate only', () => {
  assert.equal(viewerRequest('?viewer&weather=storm')?.weather, 'storm');
  assert.equal(viewerRequest('?viewer&weather=typhoon')?.weather, null);
  assert.equal(viewerRequest('?viewer&weather=clear&eclipse=solar')?.eclipse, 'solar');
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&weather=clear&eclipse=lunar')), { map: 'forja', climate: 'clear', flash: false, eclipse: 'lunar' });
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&eclipse=solar')), { eclipse: 'solar' }, 'an eclipse alone opens the explorer on the clock climate');
  assert.equal(opensScenario(viewerRequest('?viewer&eclipse=solar')), true);
  assert.equal(viewerRequest('?viewer')?.weather, null);
});

test('the viewer URL start opens the Forja in the climate and holds the flash only on request', () => {
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&weather=storm&flash=1')), { map: 'forja', climate: 'storm', flash: true });
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&weather=rain')), { map: 'forja', climate: 'rain', flash: false });
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&weather=nope&flash=1')), {}, 'an unknown climate keeps the weapon viewer');
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&flash=1')), {}, 'the flash needs a climate');
  assert.deepEqual(scenarioStartOf(null), {});
  assert.deepEqual(
    scenarioStartOf(viewerRequest('?viewer&mode=defuse&laptop=defusing&story=2&map=shopping')),
    { map: 'shopping', mode: 'defuse', laptop: 'defusing', story: 2 },
  );
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&mode=ctf')), { map: undefined, mode: 'ctf', laptop: undefined, story: undefined });
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&mode=nope&laptop=nope&story=-1')), {}, 'an unknown mode keeps the weapon viewer');
});

test('the viewer URL selects the skin and aim pose and clamps reload progress', () => {
  assert.deepEqual(viewerRequest('?viewer&skin=carrapeta&aim=1&reload=0.35'), {
    weapon: WEAPON.MGL, skin: 'carrapeta', ammo: 1, aim: true, run: false, reload: 0.35, jam: false, weather: null, eclipse: null, flash: false, doors: null, escape: null, hazard: null, reward: null, specimen: 0, gameMode: null, laptop: null, story: null, restaurant: null, lunch: null, eruption: null, floodAt: null, burn: null, map: null, panel: true, fps: null, color: null, spectate: null, carry: null, walk: false, vest: false, aura: null, fall: null, shield: false, inspect: false, animate: false, hands: false, view: null, outfits: null, ...UNTOUCHED,
  });
  assert.equal(viewerRequest('?viewer&reload=-1')?.reload, 0);
  assert.equal(viewerRequest('?viewer&reload=2')?.reload, 1);
});

const fresh = (): ReloadScrub => ({ elapsed: -1, playing: false, speed: 1, loop: false });

test('a reload plays at the speed asked for, then stops or loops', () => {
  const total = reloadTotal(weaponDef(WEAPON.RIFLE), 0);
  assert.ok(total > 0);
  const r = fresh();
  startReload(r);
  stepReload(r, 1, total);
  assert.equal(Math.round(r.elapsed), 60, 'one second is sixty ticks');
  const slow = { ...fresh(), speed: 0.5 };
  startReload(slow);
  stepReload(slow, 1, total);
  assert.equal(Math.round(slow.elapsed), 30);
  stepReload(r, total / 60 + 1, total);
  assert.deepEqual([r.elapsed, r.playing], [-1, false], 'it stops at the end');
  const loop = { ...fresh(), loop: true };
  startReload(loop);
  stepReload(loop, (total + 10) / 60, total);
  assert.equal(Math.round(loop.elapsed), 10, 'it starts over with what is left');
  assert.ok(loop.playing);
});

test('scrubbing holds the reload on one pose and a weapon without a reload has nothing to play', () => {
  const total = reloadTotal(weaponDef(WEAPON.LMG), 0);
  const r = { ...fresh(), playing: true, elapsed: 5 };
  scrubTo(r, 0.5, total);
  assert.deepEqual([r.elapsed, r.playing], [total / 2, false]);
  stepReload(r, 5, total);
  assert.equal(r.elapsed, total / 2, 'paused, so it does not move');
  scrubTo(r, 3, total);
  assert.equal(r.elapsed, total, 'clamped to the end');
  assert.equal(reloadTotal(weaponDef(WEAPON.HAMMER), 0), 0);
  const shotgun = weaponDef(WEAPON.SHOTGUN);
  assert.ok(reloadTotal(shotgun, shotgun.mag) > reloadTotal(shotgun, 1), 'more shells take longer');
});

test('holding the trigger fires at the weapon cadence, without losing the fraction between frames', () => {
  const lmg = weaponDef(WEAPON.LMG);
  const carry = { ticks: 0 };
  let shots = 0;
  for (let frame = 0; frame < 60; frame++) shots += autoFireShots(carry, 1 / 60, lmg.fireTicks);
  assert.equal(shots, 60 / lmg.fireTicks, 'one second of frames is one second of shots');
  const slowFrames = { ticks: 0 };
  let total = 0;
  for (let frame = 0; frame < 10; frame++) total += autoFireShots(slowFrames, 0.1, lmg.fireTicks);
  assert.equal(total, 60 / lmg.fireTicks, 'the same at a few frames per second');
});

test('running in the viewer overrides walking and previews sprint speed', () => {
  assert.equal(previewMovementSpeed(false, false), 0);
  const walk = previewMovementSpeed(true, false);
  assert.ok(walk > 0);
  assert.equal(previewMovementSpeed(false, true), walk * SPRINT_SPEED_MULT);
  assert.equal(previewMovementSpeed(true, true), previewMovementSpeed(false, true));
});

test('both debug pickers expose every weapon under its category', () => {
  const groups = weaponPickerGroups();
  const reachable = groups.flatMap(({ category, weapons }) => weapons.map((weapon) => {
    assert.equal(weapon.category, category);
    return weapon.id;
  }));
  assert.deepEqual(reachable.toSorted((a, b) => a - b), WEAPONS.map(({ id }) => id));
  assert.equal(viewerRequest('?viewer')?.weapon, WEAPON.MGL);
});

test('the spectator and carry tags open the scenario explorer', () => {
  assert.equal(opensScenario(viewerRequest('?viewer&weapon=awp')), false);
  const request = viewerRequest('?viewer&map=shopping&spectate=chase&carry=flag-1&walk=1');
  assert.equal(opensScenario(request), true);
  assert.deepEqual(scenarioStartOf(request), { map: 'shopping', spectate: 'chase', carry: 'flag-1', walking: true });
  assert.equal(opensScenario(viewerRequest('?viewer&carry=laptop')), true);
  assert.partialDeepStrictEqual(scenarioStartOf(viewerRequest('?viewer&vest=1&walk=1')), { vest: true, walking: true });
  assert.equal(opensScenario(viewerRequest('?viewer&spectate=free')), false, 'free is the explorer flight, not a tag');
  assert.deepEqual(scenarioStartOf(viewerRequest('?viewer&weapon=awp&shield=1')), {});
  assert.partialDeepStrictEqual(viewerRequest('?viewer&weapon=faisca&shield=1&aim=1'), { shield: true, aim: true });
  assert.partialDeepStrictEqual(viewerRequest('?viewer&weapon=escudo&aim=1'), { weapon: WEAPON.SHIELD, aim: true });
});

test('a weapon plays only the animations its table row allows', () => {
  const of = (id: number) => availableAnimations(weaponDef(id as never));
  assert.deepEqual(of(WEAPON.HAMMER), ['fire', 'burst', 'heavy', 'draw']);
  assert.deepEqual(of(WEAPON.SHIELD), ['draw', 'aim']);
  assert.ok(of(WEAPON.RIFLE).includes('reload') && of(WEAPON.RIFLE).includes('jam') && of(WEAPON.RIFLE).includes('rap'));
  assert.ok(!of(WEAPON.MGL).includes('jam'), 'the Azeitadora never jams');
  for (const def of WEAPONS) {
    const list = availableAnimations(def);
    assert.equal(list.includes('draw'), def.deployTicks > 0, def.tag);
    assert.equal(list.includes('aim'), def.ads !== undefined || def.shield !== undefined, def.tag);
    assert.equal(list.includes('reload'), def.reloadTiming !== null, def.tag);
    assert.equal(list.includes('heavy'), def.heavy !== undefined, def.tag);
  }
});

test('the draw plays forward and ends at the weapon\'s deploy time', () => {
  assert.equal(stepDraw(-1, 1, 30), -1, 'a draw that is not playing stays off');
  assert.equal(stepDraw(0, 0.25, 30), 15);
  assert.equal(stepDraw(15, 0.25, 30), -1, 'it ends on the last tick');
  assert.equal(deployFracOf(-1, 30), -1);
  assert.equal(deployFracOf(15, 30), 0.5);
  assert.equal(deployFracOf(0, 0), -1, 'a weapon with no draw has no fraction');
});

test('the movement rows give the pose the match would, and a slide or lying down ends a sprint', () => {
  const idle = motionPose(NO_MOTION);
  assert.deepEqual(idle, { speed: 0, stance: 0, sprinting: false, sliding: false, onGround: true, lean: 0 });
  assert.equal(motionPose({ ...NO_MOTION, running: true }).sprinting, true);
  assert.equal(motionPose({ ...NO_MOTION, running: true }).speed, previewMovementSpeed(false, true));
  assert.equal(motionPose({ ...NO_MOTION, running: true, sliding: true }).sprinting, false);
  const lying = motionPose({ ...NO_MOTION, running: true, prone: true });
  assert.equal(lying.sprinting, false);
  assert.equal(lying.stance, 2);
  assert.equal(motionPose({ ...NO_MOTION, airborne: true }).onGround, false);
  assert.equal(motionPose({ ...NO_MOTION, lean: -1 }).lean, -1);
});

test('fall opens the explorer and holds the carrier at the requested time', () => {
  const request = viewerRequest('?viewer&map=forja&aura=gold&fall=0.35');
  assert.equal(opensScenario(request), true);
  assert.deepEqual(scenarioStartOf(request), { map: 'forja', aura: 'gold', fall: 0.35 });
  assert.equal(opensScenario(viewerRequest('?viewer&fall=0')), true);
  for (const invalid of ['', '-0.1', '3.6', 'Infinity', 'bad']) {
    assert.equal(opensScenario(viewerRequest('?viewer&fall=' + invalid)), false);
  }
});

test('the viewer URL can hide the panel, set the frame box and pick the player colour', () => {
  const plain = viewerRequest('?viewer');
  assert.equal(plain?.panel, true);
  assert.equal(plain?.fps, null);
  assert.equal(plain?.color, null);
  const still = viewerRequest('?viewer&panel=0&fps=0&color=3');
  assert.equal(still?.panel, false);
  assert.equal(still?.fps, false);
  assert.equal(still?.color, 3);
  assert.equal(viewerRequest('?viewer&fps=1')?.fps, true);
  for (const bad of ['', '  ', '-1', '1.5', 'x', String(PLAYER_COLORS.length)]) assert.equal(parseColor(bad), null, `color=${bad}`);
});
