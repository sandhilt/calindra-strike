import { CollisionWorld, MapBuilder, WEAPON, getMap, liftCab } from '../../shared/src/index.ts';
import { Game, type ServerPlayer } from '../../server/src/game.ts';

const SHOPPING = 2;
const SETTLE_TICKS = 8;

/**
 * Runs a real `Game` with an observer and a second human, `rider`, standing on the lift floor of the shaft (the cab's
 * height when `inCab`, the empty shaft floor, cab away, otherwise), and returns the flags of the rider's row in the
 * last snapshot the server sent the observer. The world is a flat floor, so no glass hides the shaft: only the
 * server's own cab rule decides whether `RF_PROTECT` is set.
 */
export function riderFlags(inCab: boolean): number {
  const game = new Game({ maxPlayers: 4, matchMs: 600_000, podiumMs: 5000, warmupMinPlayers: 1, modes: 'ffa', maps: ['shopping'], weaponJam: false });
  let lastSnap = '';
  game.join('Observer', 0, WEAPON.RIFLE, (data: string) => {
    if (data.startsWith('{"t":"snap"')) lastSnap = data;
  });
  const rider = game.join('Rider', 0, WEAPON.RIFLE, () => {}) as ServerPlayer;
  const floor = new MapBuilder();
  floor.add(-4000, -32, -4000, 4000, 0, 4000, 'ground');
  game.world = new CollisionWorld({ ...getMap(SHOPPING), boxes: floor.boxes });
  const shaft = game.map.lifts[0];
  const z = (shaft.minZ + shaft.maxZ) / 2;
  if (!inCab) while (liftCab(shaft, game.tick).y < 100) game.update();
  for (let i = 0; i < SETTLE_TICKS; i++) {
    Object.assign(rider.state, {
      x: 0, y: inCab ? liftCab(shaft, game.tick).y + 0.05 : 0.05, z, vx: 0, vy: 0, vz: 0, dropping: false, onGround: true, protect: 0, deploy: 0,
    });
    rider.alive = true;
    game.update();
  }
  const ps = (JSON.parse(lastSnap) as { ps: number[][] }).ps;
  const row = ps.find((r) => r[0] === rider.id);
  if (!row) throw new Error('the rider is missing from the snapshot');
  return row[6];
}
