import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CTF_RETURN_TICKS, TICK_MS } from '@calindra-strike/shared';
import { flagAlerts, type FlagView } from '../src/game/flags.ts';

const names = new Map([[7, 'Ana'], [9, 'Bruno']]);
const name = (id: number) => names.get(id);
const viewer = { team: 0, id: 3, alive: true };
const home = (team: number): FlagView => ({ team, x: 0, y: 0, z: 0, state: 'home' });
const carried = (team: number, carrier: number): FlagView => ({ team, x: 0, y: 0, z: 0, state: 'carried', carrier });
const dropped = (team: number, returnAt: number): FlagView => ({ team, x: 0, y: 0, z: 0, state: 'dropped', returnAt });

test('no viewer (spectator or no team yet) gets no backpack alerts', () => {
  assert.deepEqual(flagAlerts([carried(1, 3), carried(0, 9)], null, 0, name), []);
});

test('a quiet match shows nothing', () => {
  assert.deepEqual(flagAlerts([home(0), home(1)], viewer, 0, name), []);
});

test('carrying the enemy backpack is shown to its carrier only', () => {
  const alerts = flagAlerts([home(0), carried(1, 3)], viewer, 0, name);
  assert.deepEqual(alerts.map(a => a.kind), ['carrying']);
  assert.equal(alerts[0].title, 'Você está com a mochila');
  assert.deepEqual(flagAlerts([home(0), carried(1, 7)], viewer, 0, name), []);
});

test('the carrier loses the carrying alert the moment they die', () => {
  assert.deepEqual(flagAlerts([home(0), carried(1, 3)], { ...viewer, alive: false }, 0, name), []);
});

test('own backpack stolen names the thief, or falls back when the name is unknown', () => {
  const stolen = flagAlerts([carried(0, 7), home(1)], viewer, 0, name);
  assert.deepEqual(stolen.map(a => [a.kind, a.detail]), [['stolen', 'com Ana']]);
  const unknown = flagAlerts([carried(0, 42), home(1)], viewer, 0, name);
  assert.equal(unknown[0].detail, 'com um inimigo');
});

test('own backpack on the ground shows the seconds until it returns, never negative', () => {
  const returnAt = CTF_RETURN_TICKS * TICK_MS;
  assert.equal(flagAlerts([dropped(0, returnAt), home(1)], viewer, returnAt - 2500, name)[0].detail, 'volta sozinha em 3 s');
  assert.equal(flagAlerts([dropped(0, returnAt), home(1)], viewer, returnAt + 1000, name)[0].detail, 'volta sozinha em 0 s');
});

test('stealing and being robbed at once both show, in the order carrying then stolen', () => {
  const alerts = flagAlerts([carried(0, 7), carried(1, 3)], viewer, 0, name);
  assert.deepEqual(alerts.map(a => a.kind), ['carrying', 'stolen']);
});

test('the enemy backpack dropped on the ground is not an alert for the viewer', () => {
  assert.deepEqual(flagAlerts([home(0), dropped(1, 5000)], viewer, 0, name), []);
});

test("the other team's home backpack raises no alert for the viewer's side, only the enemy carrier does", () => {
  assert.deepEqual(flagAlerts([home(0), carried(1, 7)], { team: 1, id: 9, alive: true }, 0, name).map(a => a.kind), ['stolen']);
});
