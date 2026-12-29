import { LOOT_BAG_LIFETIME_TICKS, LOOT_REACH_UNITS, LOOT_REACH_VERTICAL_UNITS } from './constants.ts';
import { MODE_RULES, round, type GameMode } from './protocol.ts';
import type { PlayerState } from './sim.ts';
import { WEAPON, isWeaponId, magCapacity, reserveCapacity, weaponDef, weaponSlot, type WeaponId } from './weapons.ts';

/**
 * A fallen player's primary and pistol rounds, on the floor where they died. The server keeps the rounds; a client
 * sees only a LootSpot (see lootRow and lootFromRow). Pure: no timers, no transport. Used by the server and the MCP.
 */
export interface LootBag {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: WeaponId;
  readonly mag: number;
  readonly reserve: number;
  readonly pistolMag: number;
  readonly pistolReserve: number;
  /** The server tick it hit the floor; the bag expires from it (see lootExpired). Not on the wire. */
  readonly dropTick: number;
}

/** What a client can see of a bag: where it lies and which gun it holds. */
export interface LootSpot {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly w: WeaponId;
}

/** Snapshot row `lb`: [id, x, y, z, w]. The rounds are not on the wire. */
export type LootRow = [number, number, number, number, number];

export interface LootPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * What a take did. `bag` is what is left on the floor (null when empty). `took` is `weapon` for a swap, else `ammo`.
 * `w` is the weapon the take concerns: the gun taken, or the bag's gun when its primary rounds moved, else the pistol.
 */
export interface LootTake {
  readonly bag: LootBag | null;
  readonly took: 'ammo' | 'weapon';
  readonly w: WeaponId;
}

/** How bags work in a match right now: they lie until their lifetime is up or the round ends (`round`), until their lifetime is up (`timed`), or not at all. */
export type LootRule = 'round' | 'timed' | 'off';

export interface LootContext {
  readonly mode: GameMode;
  /** The match is in its live phase (no bags in warmup or on the podium). */
  readonly live: boolean;
  /** An elimination round is being played (not waiting for players, not in its pause). */
  readonly roundPlaying: boolean;
  /** The server runs the ZupoCoin economy (`ZPC_ENABLED` and an economy mode). */
  readonly economyOn: boolean;
}

/**
 * The one rule for whether a death leaves a bag, read from `MODE_RULES[mode].loot`: `round` modes only while a round
 * plays, `timed` modes only while the economy runs, `off` never. Server, client hint and MCP all ask it.
 */
export function lootRule(ctx: LootContext): LootRule {
  if (!ctx.live) return 'off';
  const rule = MODE_RULES[ctx.mode].loot;
  if (rule === 'round') return ctx.roundPlaying ? 'round' : 'off';
  if (rule === 'timed') return ctx.economyOn ? 'timed' : 'off';
  return 'off';
}

/** A bag goes after `lifetimeTicks` (LOOT_BAG_SECONDS, LOOT_BAG_LIFETIME_TICKS by default) in every mode that leaves bags; the server also clears `round` bags when the round ends. */
export function lootExpired(bag: LootBag, tick: number, rule: LootRule, lifetimeTicks = LOOT_BAG_LIFETIME_TICKS): boolean {
  return rule !== 'off' && tick - bag.dropTick >= lifetimeTicks;
}

/** Only these primaries go on the floor and come off it: the hammer has no rounds, the pistol is never a primary, and the MGL is an airdrop gun. */
export function lootableWeapon(w: WeaponId): boolean {
  return weaponSlot(weaponDef(w)) === 1 && w !== WEAPON.MGL;
}

const count = (n: number): number => Math.max(0, Math.floor(n));

function roundsOf(b: LootBag): number {
  return b.mag + b.reserve + b.pistolMag + b.pistolReserve;
}

/**
 * The bag a player leaves when they fall: their primary with its rounds, and their pistol rounds. Null when there is
 * nothing to take. It holds the standard gun: `PlayerState.gold` stays with the owner, so a golden primary drops as
 * its plain self and a taker never gets gold from the floor.
 */
export function bagFromPlayer(id: number, s: PlayerState, pos: LootPoint, tick: number): LootBag | null {
  const w = s.primary;
  if (!lootableWeapon(w)) return null;
  const bag: LootBag = {
    id,
    x: pos.x,
    y: pos.y,
    z: pos.z,
    w,
    mag: count(s.mag[w]),
    reserve: count(s.reserve[w]),
    pistolMag: count(s.mag[s.secondary]),
    pistolReserve: count(s.reserve[s.secondary]),
    dropTick: tick,
  };
  return roundsOf(bag) > 0 ? bag : null;
}

export function lootDistance(p: LootPoint, bag: LootPoint): number {
  return Math.hypot(bag.x - p.x, bag.z - p.z);
}

/** Within the horizontal reach and the vertical window of the bag's floor point. */
export function inLootReach(p: LootPoint, bag: LootPoint): boolean {
  return lootDistance(p, bag) <= LOOT_REACH_UNITS && Math.abs(bag.y - p.y) <= LOOT_REACH_VERTICAL_UNITS;
}

/** Moves as many rounds as `room` allows, magazine first. Returns what is left in the bag. */
function moveRounds(mag: number, reserve: number, room: number): { mag: number; reserve: number; taken: number } {
  const taken = Math.min(room, mag + reserve);
  const fromMag = Math.min(taken, mag);
  return { mag: mag - fromMag, reserve: reserve - (taken - fromMag), taken };
}

/**
 * The taker's primary becomes the bag's gun with the rounds the bag had. The gun they swap out goes on the floor
 * with its rounds, so nothing disappears. The gun is selected only when the taker held the gun they swap out.
 */
function equipLooted(s: PlayerState, w: WeaponId, mag: number, reserve: number): void {
  const old = s.primary;
  const held = s.weapon === old;
  s.primary = w;
  s.shieldUp = false;
  s.gold = false;
  s.mag[old] = 0;
  s.reserve[old] = 0;
  s.mag[w] = mag;
  s.reserve[w] = reserve;
  if (!held) return;
  s.lastWeapon = old;
  s.weapon = w;
  s.deploy = weaponDef(w).deployTicks;
  s.reload = 0;
  s.zoom = 0;
  s.resumeZoom = 0;
  s.aiming = false;
}

/**
 * The taker uses what the bag has that they can use, and mutates `s` to match. Rules, in order:
 * (a) the bag's gun is the taker's primary: its rounds move into the taker's reserve up to the reserve cap;
 * (b) the bag's gun is another primary: swap. The taker gets it with its rounds, the bag keeps the taker's old gun;
 * (c) the pistol rounds move into the taker's pistol reserve up to its cap.
 * Returns null, with `s` untouched, when nothing in the bag is useful. The bag is gone once it holds no rounds and
 * nothing the taker could swap to. Deterministic: the same state and bag give the same result.
 */
export function takeFromBag(s: PlayerState, bag: LootBag): LootTake | null {
  if (!lootableWeapon(bag.w)) return null;
  const pistol = s.secondary;
  const swap = bag.w !== s.primary;
  const primaryRoom = swap ? 0 : Math.max(0, reserveCapacity(weaponDef(bag.w), s.halvedAmmo) - s.reserve[bag.w]);
  const pistolRoom = Math.max(0, reserveCapacity(weaponDef(pistol), s.halvedAmmo) - s.reserve[pistol]);
  const primaryUseful = swap || (primaryRoom > 0 && bag.mag + bag.reserve > 0);
  const pistolUseful = pistolRoom > 0 && bag.pistolMag + bag.pistolReserve > 0;
  if (!primaryUseful && !pistolUseful) return null;

  let left = bag;
  let took: 'ammo' | 'weapon' = 'ammo';
  if (swap) {
    const old = s.primary;
    left = { ...bag, w: old, mag: count(s.mag[old]), reserve: count(s.reserve[old]) };
    equipLooted(
      s,
      bag.w,
      Math.min(bag.mag, magCapacity(weaponDef(bag.w), s.halvedAmmo)),
      Math.min(bag.reserve, reserveCapacity(weaponDef(bag.w), s.halvedAmmo)),
    );
    took = 'weapon';
  } else if (primaryUseful) {
    const moved = moveRounds(bag.mag, bag.reserve, primaryRoom);
    s.reserve[bag.w] += moved.taken;
    left = { ...left, mag: moved.mag, reserve: moved.reserve };
  }
  if (pistolUseful) {
    const moved = moveRounds(left.pistolMag, left.pistolReserve, pistolRoom);
    s.reserve[pistol] += moved.taken;
    left = { ...left, pistolMag: moved.mag, pistolReserve: moved.reserve };
  }
  const empty = left.w === s.primary && roundsOf(left) === 0;
  return { bag: empty ? null : left, took, w: primaryUseful ? bag.w : pistol };
}

/** The snapshot row of a bag, positions rounded like the airdrop rows. */
export function lootRow(b: LootBag): LootRow {
  return [b.id, round(b.x, 10), round(b.y, 10), round(b.z, 10), b.w];
}

/** Decodes a snapshot row; null for a row whose weapon id is not one the game knows. */
export function lootFromRow(row: readonly number[]): LootSpot | null {
  const w = row[4];
  if (row.length < 5 || !isWeaponId(w)) return null;
  return { id: row[0], x: row[1], y: row[2], z: row[3], w };
}
