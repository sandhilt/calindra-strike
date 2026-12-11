import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BTN, RF_ALIVE, RF_PROTECT, TICK_MS, WEAPON, applyCmd, createPlayerState, packState, spawnState, NO_JAMS, CollisionWorld, getMap,
} from '../../shared/src/index.ts';
import { NavGrid } from '../../server/src/nav.ts';
import { welcome } from '../mcp/view.ts';
import { Pilot } from '../mcp/pilot.ts';
import { BotDriver, type Brain, type Snap } from '../bot-driver.ts';
import { nearestPeerRow } from '../drive-goals.ts';
import { riderFlags } from './cab-snapshot.ts';

const FORJA = 0;
const SELF = { x: -100, y: 0, z: -1500 };
const ENEMY = { x: -100, y: 0, z: -1150 };
const holdBrain: Brain = { decide: () => ({ role: 'hold', point: SELF, settle: 1000 }) };

describe('the flag the server gives a lift cab rider', () => {
  it('the server flags a player riding the lift cab as RF_PROTECT, and not one in the empty shaft', () => {
    assert.ok(riderFlags(true) & RF_PROTECT, 'the cab rider is flagged');
    assert.equal(riderFlags(false) & RF_PROTECT, 0, 'the same spot with the cab away is not');
  });

  it('dev bot does not shoot a player whose row the server flagged for riding the cab, and shoots the same row without it', () => {
    const attacks = (flags: number): boolean => {
      const driver = new BotDriver(holdBrain, 1, () => 0.5);
      const state = createPlayerState();
      spawnState(state, SELF.x, SELF.y, SELF.z, Math.PI / 2, WEAPON.RIFLE);
      Object.assign(state, { dropping: false, onGround: true });
      const teams = new Map([[1, 0], [2, 1]]);
      let fired = false;
      for (let tick = 1; tick <= 240; tick++) {
        const snap: Snap = {
          t: 'snap', time: tick * TICK_MS, ack: 0, me: packState(state),
          ps: [[2, ENEMY.x, ENEMY.y, ENEMY.z, 0, 0, flags]], ad: [], fl: [], bm: [], lu: [], lc: [], su: [], lb: [],
        };
        fired ||= Boolean(driver.drive(snap, FORJA, 1, teams, tick).buttons & BTN.ATTACK);
      }
      return fired;
    };
    assert.equal(attacks(riderFlags(true) | RF_ALIVE), false);
    assert.equal(attacks(riderFlags(false) | RF_ALIVE), true);
  });

  it('pilot hunt does not shoot a peer the server flagged for riding the cab, and shoots the same peer without it', () => {
    const attacks = (flags: number): boolean => {
      const map = getMap(FORJA);
      const world = new CollisionWorld(map);
      const nav = new NavGrid(world, map);
      const view = welcome({
        t: 'welcome', spectators: [], id: 1, time: 1000, roster: [[1, 'agent', 0, 0, 0]],
        match: { phase: 'live', mode: 'tdm', map: FORJA, endsAt: 10000, teams: [0, 0], limit: 0, weaponJam: false },
        maxPlayers: 16, token: '', spectator: null, ready: { kind: 'confirmed' }, idleKickMs: null, idleKickWarmupMs: null,
      });
      const s = createPlayerState();
      view.self = s;
      spawnState(s, 500, 0, -600, 0, WEAPON.RIFLE);
      Object.assign(s, { dropping: false, onGround: true });
      view.peers = [{ id: 2, name: 'enemy', team: 1, enemy: true, alive: true, x: s.x, y: 0, z: s.z - 200, yaw: 0, pitch: 0, flags, weapon: WEAPON.RIFLE, lean: 0 }];
      const pilot = new Pilot(1, () => 0.5);
      const intent = { kind: 'hunt' } as const;
      let fired = false;
      for (let seq = 1; seq <= 120; seq++) {
        const cmd = pilot.nextCmd(view, intent, nav, world, seq);
        fired ||= Boolean(cmd.buttons & BTN.ATTACK);
        applyCmd(world, s, { ...cmd, buttons: cmd.buttons & ~BTN.FWD }, 1, NO_JAMS);
      }
      return fired;
    };
    assert.equal(attacks(riderFlags(true) | RF_ALIVE), false);
    assert.equal(attacks(riderFlags(false) | RF_ALIVE), true);
  });
});

describe('legacy dev bot target pick (no brain for the mode)', () => {
  const row = (id: number, x: number, flags: number) => [id, x, 0, 0, 0, 0, flags];
  it('prefers a peer a bullet can hurt over a nearer one flagged RF_PROTECT or gliding', () => {
    const near = row(2, 100, RF_ALIVE | RF_PROTECT);
    const gliding = row(3, 150, RF_ALIVE | 2);
    const far = row(4, 900, RF_ALIVE);
    assert.deepEqual(nearestPeerRow([near, gliding, far], 0, 0), { row: far, distance: 900, hittable: true });
  });

  it('falls back to the nearest when every peer is untouchable, and says it must not fire', () => {
    const near = row(2, 100, RF_ALIVE | RF_PROTECT);
    const far = row(4, 900, RF_ALIVE | RF_PROTECT);
    assert.deepEqual(nearestPeerRow([far, near], 0, 0), { row: near, distance: 100, hittable: false });
    assert.equal(nearestPeerRow([], 0, 0), null);
  });
});
