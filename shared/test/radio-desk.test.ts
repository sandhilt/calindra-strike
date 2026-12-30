import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DESK_ALERT_KEYS, DESK_ALERTS, DESK_CALLS, DESK_CODE_RED, DESK_HELP, DESK_RFI_CALLS, DESK_SCRIPTS, DESK_START,
  deskLineSeconds, deskScriptIndex, interruptDesk, nearestFieldRadio, pressDesk, radioCallAllowed, restingDesk, stepDesk,
  type DeskAlert, type DeskState, type DeskStepInput,
} from '../src/index.ts';

const NO_ALERTS: Record<DeskAlert, boolean> = {
  black: false, flood: false, quake: false, lava: false, gas: false, fire: false, spill: false, sat: false, heli: false, boom: false, shock: false,
};
const half = () => 0.5;
/** A random source that walks through the unit interval, so picks differ from one call to the next. */
const walking = () => {
  let r = 0;
  return () => (r = (r + 0.37) % 1);
};

/** Steps the desk for `seconds` in ticks of 1/60, with `input` on top of the defaults. */
function run(state: DeskState, seconds: number, input: Partial<DeskStepInput> = {}): DeskState {
  let s = state;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    s = stepDesk(s, { seconds: 1 / 60, alerts: NO_ALERTS, canHear: true, onFoot: true, interference: 0, random: half, ...input });
  }
  return s;
}

test('the desk scripts are the preview lines: eight calls, eight interference calls, one per alert', () => {
  assert.equal(DESK_CALLS.length, 8);
  assert.equal(DESK_RFI_CALLS.length, 8);
  assert.equal(DESK_ALERT_KEYS.length, 11);
  assert.equal(new Set(DESK_SCRIPTS).size, DESK_SCRIPTS.length, 'every script appears once in the wire list');
  for (const script of [...DESK_CALLS, ...DESK_RFI_CALLS, ...DESK_ALERT_KEYS.map((key) => DESK_ALERTS[key]), DESK_HELP, DESK_CODE_RED, DESK_START]) {
    assert.equal(DESK_SCRIPTS[deskScriptIndex(script)], script);
  }
  assert.equal(DESK_CALLS[7][0][1], 'Suporte, ainda tem processos órfãos no subsolo, câmbio.');
});

test('the first idle call comes 14 s into the desk, and its lines follow each other with their gaps', () => {
  let s = run(restingDesk(), 13.9);
  assert.equal(s.talk, null);
  s = run(s, 0.2);
  assert.ok(s.talk, 'the call is on the air');
  assert.equal(s.talk.line, 0);
  const script = s.talk.script;
  s = run(s, deskLineSeconds(script[0][1]) + 0.01);
  assert.equal(s.talk?.line, 1, 'the second line follows the first');
  const rest = script.slice(1).reduce((sum, [, text]) => sum + deskLineSeconds(text), 0);
  s = run(s, rest + 0.05);
  assert.equal(s.talk, null, 'the call ends after its last line');
  assert.ok(s.idleSeconds >= 30 && s.idleSeconds <= 60, `the next idle call is 30 to 60 s off, was ${s.idleSeconds}`);
});

test('a call never repeats the one before it', () => {
  const first = pressDesk(restingDesk(), walking());
  const second = pressDesk({ ...first, talk: null }, walking());
  assert.notEqual(first.lastCall, second.lastCall);
  assert.notEqual(first.lastCall, -1);
});

test('a press starts a call on a free line, and does nothing on a busy one', () => {
  const free = pressDesk(restingDesk(), walking());
  assert.ok(free.talk);
  assert.equal(pressDesk(free, walking()), free, 'the line is busy');
});

test('an alert waits 3.5 s, then calls only if it is still on', () => {
  const idle = { ...restingDesk(), idleSeconds: 999 };
  let s = run(idle, 1 / 60, { alerts: { ...NO_ALERTS, black: true } });
  assert.equal(s.talk, null, 'nothing yet');
  assert.equal(s.waiting?.alert, 'black');
  s = run(s, 3.2, { alerts: { ...NO_ALERTS, black: true } });
  assert.equal(s.talk, null, 'still waiting');
  s = run(s, 0.4, { alerts: { ...NO_ALERTS, black: true } });
  assert.equal(s.talk?.script, DESK_ALERTS.black);
});

test('an alert that has ended before its wait is over is not called about', () => {
  let s = run({ ...restingDesk(), idleSeconds: 999 }, 1 / 60, { alerts: { ...NO_ALERTS, flood: true } });
  s = run(s, 4, { alerts: NO_ALERTS });
  assert.equal(s.talk, null);
  assert.equal(s.waiting, null);
});

test('an alert needs somebody on foot to start', () => {
  const s = run({ ...restingDesk(), idleSeconds: 999 }, 1 / 60, { alerts: { ...NO_ALERTS, gas: true }, onFoot: false });
  assert.equal(s.waiting, null);
});

test('interference picks the interference calls above its level, and the plain calls below it', () => {
  const short = { ...restingDesk(), idleSeconds: 0.001 };
  const loud = run(short, 0.02, { interference: 0.9, random: () => 0.2 });
  assert.ok(loud.talk && DESK_RFI_CALLS.includes(loud.talk.script));
  const clear = run(short, 0.02, { interference: 0.1, random: () => 0.2 });
  assert.ok(clear.talk && DESK_CALLS.includes(clear.talk.script));
});

test('nobody who can hear means no idle call, and the timer waits', () => {
  const s = run({ ...restingDesk(), idleSeconds: 0.5 }, 5, { canHear: false });
  assert.equal(s.talk, null);
  assert.equal(s.idleSeconds, 0.5);
});

test('an interrupt cuts a running call and counts as a new conversation', () => {
  const running = run(restingDesk(), 14.1);
  const cut = interruptDesk(running, DESK_START);
  assert.equal(cut.seq, running.seq + 1);
  const next = run(cut, 1 / 60, { canHear: false, onFoot: false });
  assert.equal(next.talk?.script, DESK_START);
  assert.equal(next.talk?.line, 0);
});

test('a field radio asks for the helicopter only when the pad is empty, it is not the first call, and the dish is up', () => {
  const pad = (phase: 'gone' | 'ok', firstCall: boolean, status: 'ok' | 'down') => ({
    helicopter: phase === 'gone' ? { phase, firstCall } : { phase },
    satellite: { status },
  }) as Parameters<typeof radioCallAllowed>[0];
  assert.equal(radioCallAllowed(pad('gone', false, 'ok')), true);
  assert.equal(radioCallAllowed(pad('gone', true, 'ok')), false, 'the first helicopter comes with Code Red only');
  assert.equal(radioCallAllowed(pad('gone', false, 'down')), false, 'the satellite rule refuses it');
  assert.equal(radioCallAllowed(pad('ok', false, 'ok')), false, 'the pad is not empty');
});

test('the nearest field radio is in reach on the ground and on the heliport, by height', () => {
  const radios = [{ x: 190, y: 0, z: -60 }, { x: 190, y: 176, z: 120 }];
  assert.equal(nearestFieldRadio(radios, { x: 190, y: 0, z: -60 }), 0);
  assert.equal(nearestFieldRadio(radios, { x: 190, y: 0, z: -20 }), 40);
  assert.equal(nearestFieldRadio(radios, { x: 190, y: 0, z: 200 }), Infinity, 'out of reach');
  assert.equal(nearestFieldRadio(radios, { x: 190, y: 176, z: 130 }), 10, 'the heliport radio, at its height');
  assert.equal(nearestFieldRadio(radios, { x: 190, y: 0, z: 130 }), Infinity, 'not reached from the ground');
});
