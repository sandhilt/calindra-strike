import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BTN,
  CollisionWorld,
  JAM_CHANCE_PER_SHOT,
  JAM_RAPS_TO_CLEAR,
  JAM_RAP_MIN_TICKS,
  MapBuilder,
  NO_JAMS,
  PACKED_STATE_LEN,
  WEAPON,
  applyCmd,
  cloneState,
  createPlayerState,
  getMaps,
  giveWeapon,
  jamChange,
  jamRoll,
  packState,
  spawnState,
  unpackState,
  weaponDef,
  type Cmd,
  type MapDef,
  type PlayerState,
  type ShotInfo,
  type SimRules,
  type WeaponId,
} from '../src/index.ts';

it('the Draupnir fires even on a roll that would jam a pistol', () => {
  const s = armed();
  giveWeapon(s, WEAPON.DRAUPNIR);
  s.deploy = 0;
  const seed = jammingSeed(s.tick + 1);
  assert.equal(tap(s, JAM_ON, seed)?.weapon, WEAPON.DRAUPNIR);
  assert.equal(s.jam[WEAPON.DRAUPNIR], 0);
  assert.equal(s.mag[WEAPON.DRAUPNIR], 5);
});

const JAM_ON: SimRules = { weaponJam: true };
/** WeaponRequest slots of `Cmd.weapon`: 1 primary, 2 pistol, 3 hammer. */
const SLOT_PRIMARY = 1;
const SLOT_PISTOL = 2;
const SLOT_HAMMER = 3;

function flatWorld(): CollisionWorld {
  const b = new MapBuilder();
  b.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  const map: MapDef = { ...getMaps()[0], boxes: b.boxes };
  return new CollisionWorld(map);
}

const world = flatWorld();
let seq = 0;

/** A player who can shoot at once: spawned, landed, with the primary in hand. */
function armed(primary: WeaponId = WEAPON.RIFLE): PlayerState {
  const s = createPlayerState();
  spawnState(s, 0, 0, 0, 0, primary);
  s.dropping = false;
  return s;
}

/** One command, which runs at tick `s.tick + 1`. */
function cmd(s: PlayerState, buttons: number, rules: SimRules, seedBase = 7, weapon = 0): ShotInfo | null {
  const c: Cmd = { seq: seq++, buttons, yaw: 0, pitch: 0, weapon, interp: 0 };
  return applyCmd(world, s, c, seedBase, rules);
}

/** The first seed whose pull at `tick` rolls under the jam chance. */
function jammingSeed(tick = 1): number {
  for (let seed = 1; ; seed++) if (jamRoll(seed, tick) < JAM_CHANCE_PER_SHOT) return seed;
}

/** Jams the held rifle on its first pull (tick 1) and returns the seed used. */
function jamRifle(s: PlayerState): number {
  const seed = jammingSeed(1);
  assert.equal(cmd(s, BTN.ATTACK, JAM_ON, seed), null);
  assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
  return seed;
}

/** Presses the trigger for one command. The commands before it released it, so the press is fresh. */
function tap(s: PlayerState, rules: SimRules, seed: number): ShotInfo | null {
  return cmd(s, BTN.ATTACK, rules, seed);
}

/** Commands with nothing held, e.g. waiting out a deploy or the rap spacing. */
function idle(s: PlayerState, rules: SimRules, seed: number, ticks: number): void {
  for (let i = 0; i < ticks; i++) cmd(s, 0, rules, seed);
}

describe('jam roll', () => {
  it('is deterministic for the same seed and tick, and stays in [0, 1)', () => {
    for (let t = 1; t < 500; t++) {
      const r = jamRoll(42, t);
      assert.equal(r, jamRoll(42, t));
      assert.ok(r >= 0 && r < 1);
    }
  });

  it('jams about JAM_CHANCE_PER_SHOT of the pulls over many ticks', () => {
    const n = 200_000;
    let jams = 0;
    for (let t = 1; t <= n; t++) if (jamRoll(7, t) < JAM_CHANCE_PER_SHOT) jams++;
    const expected = n * JAM_CHANCE_PER_SHOT; // 600
    assert.ok(Math.abs(jams - expected) < 100, `jams ${jams}, expected about ${expected}`);
  });

  it('is not the spread stream: the same seed and tick roll a different value under the jam salt', () => {
    assert.notEqual(jamRoll(7, 1), jamRoll(7, 1 ^ 0x6a616d));
  });
});

describe('weapon jams', () => {
  it('a jammed pull fires nothing, spends no round and leaves the fire timer alone', () => {
    const s = armed();
    const mag = s.mag[WEAPON.RIFLE];
    const nextFire = s.nextFire;
    assert.equal(cmd(s, BTN.ATTACK, JAM_ON, jammingSeed(1)), null);
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
    assert.equal(s.mag[WEAPON.RIFLE], mag);
    assert.equal(s.nextFire, nextFire);
  });

  it('a pull that does not roll under the chance fires and spends a round', () => {
    const s = armed();
    let seed = 1;
    while (jamRoll(seed, 1) < JAM_CHANCE_PER_SHOT) seed++;
    assert.ok(cmd(s, BTN.ATTACK, JAM_ON, seed));
    assert.equal(s.jam[WEAPON.RIFLE], 0);
    assert.equal(s.mag[WEAPON.RIFLE], weaponDef(WEAPON.RIFLE).mag - 1);
  });

  it('a jammed gun fires nothing and a reload does not start', () => {
    const s = armed();
    const seed = jamRifle(s);
    const mag = s.mag[WEAPON.RIFLE];
    for (let i = 0; i < 20; i++) assert.equal(cmd(s, BTN.RELOAD, JAM_ON, seed), null);
    assert.equal(s.mag[WEAPON.RIFLE], mag);
    assert.equal(s.reload, 0);
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR, 'reload presses rap nothing');
  });

  it('holding the trigger does not rap', () => {
    const s = armed();
    const seed = jamRifle(s);
    for (let i = 0; i < 40; i++) cmd(s, BTN.ATTACK, JAM_ON, seed);
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
  });

  it('raps keep JAM_RAP_MIN_TICKS apart: a press too soon after a rap does not count', () => {
    const s = armed();
    const seed = jamRifle(s);
    idle(s, JAM_ON, seed, 1);
    tap(s, JAM_ON, seed); // rap 1: nothing has rapped yet
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR - 1);
    idle(s, JAM_ON, seed, 1);
    tap(s, JAM_ON, seed); // two ticks after rap 1
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR - 1);
    idle(s, JAM_ON, seed, JAM_RAP_MIN_TICKS - 3);
    tap(s, JAM_ON, seed); // JAM_RAP_MIN_TICKS after rap 1
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR - 2);
  });

  it('a rap fires nothing; after JAM_RAPS_TO_CLEAR raps the next fresh press fires', () => {
    const s = armed();
    const seed = jamRifle(s);
    const mag = s.mag[WEAPON.RIFLE];
    for (let r = 1; r <= JAM_RAPS_TO_CLEAR; r++) {
      idle(s, JAM_ON, seed, JAM_RAP_MIN_TICKS - 1);
      assert.equal(tap(s, JAM_ON, seed), null, `rap ${r} fires nothing`);
    }
    assert.equal(s.jam[WEAPON.RIFLE], 0);
    assert.equal(s.mag[WEAPON.RIFLE], mag, 'raps spend no round');
    idle(s, JAM_ON, seed, 1);
    assert.ok(tap(s, JAM_ON, seed), 'the press after the last rap fires');
    assert.equal(s.mag[WEAPON.RIFLE], mag - 1);
  });

  it('a jam belongs to its gun: switching away keeps it, and the pistol still fires', () => {
    const s = armed();
    const seed = jamRifle(s);
    idle(s, JAM_ON, seed, 1);
    cmd(s, 0, JAM_ON, seed, SLOT_PISTOL);
    idle(s, JAM_ON, seed, weaponDef(WEAPON.PISTOL).deployTicks + 1);
    assert.equal(s.weapon, WEAPON.PISTOL);
    assert.ok(tap(s, JAM_ON, seed), 'the pistol fires');
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
  });

  it('switching back to the jammed gun still needs raps', () => {
    const s = armed();
    const seed = jamRifle(s);
    cmd(s, 0, JAM_ON, seed, SLOT_PISTOL);
    idle(s, JAM_ON, seed, weaponDef(WEAPON.PISTOL).deployTicks + 1);
    cmd(s, 0, JAM_ON, seed, SLOT_PRIMARY);
    idle(s, JAM_ON, seed, weaponDef(WEAPON.RIFLE).deployTicks + 1);
    assert.equal(s.weapon, WEAPON.RIFLE);
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
    assert.equal(tap(s, JAM_ON, seed), null);
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR - 1, 'the press raps');
  });

  it('the hammer still swings while the gun is jammed', () => {
    const s = armed();
    const seed = jamRifle(s);
    cmd(s, 0, JAM_ON, seed, SLOT_HAMMER);
    idle(s, JAM_ON, seed, weaponDef(WEAPON.HAMMER).deployTicks + 1);
    assert.equal(s.weapon, WEAPON.HAMMER);
    assert.ok(tap(s, JAM_ON, seed), 'the hammer swings');
    assert.equal(s.jam[WEAPON.RIFLE], JAM_RAPS_TO_CLEAR);
  });

  it('spawning clears every jam, and a fresh gun clears its own', () => {
    const s = armed();
    jamRifle(s);
    spawnState(s, 0, 0, 0, 0, WEAPON.RIFLE);
    assert.deepEqual(s.jam, new Array(s.jam.length).fill(0));
    const t = armed();
    jamRifle(t);
    giveWeapon(t, WEAPON.RIFLE);
    assert.equal(t.jam[WEAPON.RIFLE], 0);
  });

  it('the MGL and the hammer never jam, even on a roll that would jam a rifle', () => {
    const seed = jammingSeed(1);
    const mgl = armed(WEAPON.MGL);
    assert.ok(cmd(mgl, BTN.ATTACK, JAM_ON, seed), 'the MGL fires');
    assert.equal(mgl.jam[WEAPON.MGL], 0);
    const hammer = armed();
    cmd(hammer, 0, JAM_ON, seed, SLOT_HAMMER);
    idle(hammer, JAM_ON, seed, weaponDef(WEAPON.HAMMER).deployTicks + 1);
    assert.ok(cmd(hammer, BTN.ATTACK, JAM_ON, seed), 'the hammer swings');
    assert.equal(hammer.jam[WEAPON.HAMMER], 0);
  });

  it('with the flag off nothing jams, even on a roll that would jam', () => {
    const s = armed();
    const seed = jammingSeed(1);
    let shots = 0;
    for (let i = 0; i < 200; i++) if (cmd(s, BTN.ATTACK, NO_JAMS, seed)) shots++;
    assert.ok(shots > 1, 'the rifle fires on the burst');
    assert.deepEqual(s.jam, new Array(s.jam.length).fill(0));
  });

  it('a held automatic burst jams with the flag on, and a jammed burst stops firing', () => {
    const s = armed();
    const seed = 11;
    let shots = 0;
    for (let t = 0; t < 3000 && s.jam[WEAPON.RIFLE] === 0; t++) if (cmd(s, BTN.ATTACK, JAM_ON, seed)) shots++;
    assert.ok(s.jam[WEAPON.RIFLE] > 0, 'the burst hits a jam at this seed');
    assert.ok(shots > 0);
    for (let t = 0; t < 100; t++) assert.equal(cmd(s, BTN.ATTACK, JAM_ON, seed), null);
  });
});

describe('jamChange', () => {
  it('reports a gun that jammed (1) or was cleared (0), and nothing else', () => {
    const none = new Array(8).fill(0);
    const jammed = none.slice();
    jammed[WEAPON.RIFLE] = JAM_RAPS_TO_CLEAR;
    const rapped = jammed.slice();
    rapped[WEAPON.RIFLE] = JAM_RAPS_TO_CLEAR - 1;
    assert.equal(jamChange(none, jammed), 1);
    assert.equal(jamChange(jammed, rapped), null);
    assert.equal(jamChange(rapped, none.slice()), 0, 'the last rap clears the gun');
    assert.equal(jamChange(jammed, jammed), null);
  });
});

describe('jam state on the wire and in copies', () => {
  it('packs and unpacks the jams and the rap tick', () => {
    const a = armed();
    a.jam[WEAPON.RIFLE] = 4;
    a.jam[WEAPON.PISTOL] = 2;
    a.jam[WEAPON.SMG] = 1;
    a.jamRapAt = 123;
    const packed = packState(a);
    assert.equal(packed.length, PACKED_STATE_LEN);
    const b = createPlayerState();
    unpackState(packed, b);
    assert.equal(b.jam[WEAPON.RIFLE], 4);
    assert.equal(b.jam[WEAPON.SMG], 0);
    assert.equal(b.jam[WEAPON.PISTOL], 2);
    assert.equal(b.jamRapAt, 123);
    assert.deepEqual(packState(b), packed);
  });

  it('clones do not share the jam array', () => {
    const a = armed();
    a.jam[WEAPON.RIFLE] = 3;
    const c = cloneState(a);
    c.jam[WEAPON.RIFLE] = 0;
    assert.equal(a.jam[WEAPON.RIFLE], 3);
  });
});
