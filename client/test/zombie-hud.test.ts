import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ZombieSnapshot } from '@calindra-strike/shared';
import { REBOOT_HOLD_MS, SENSE_FADE_UNITS, infectionHud, rebootProgress, senseFade, zombieName, zombiePrompt, zombieRole, zombieStatus } from '../src/game/zombie.ts';

const NOW = 100_000;
const nameOf = (id: number) => `P${id}`;
const round = (over: Partial<ZombieSnapshot> = {}): ZombieSnapshot => ({ phase: 'survive', until: NOW + 12_000, ...over });

describe('zombie process calm', () => {
  const calm = round({ phase: 'calm', until: 0 });

  it('tells the survivors to stay alert, with no clock', () => {
    assert.partialDeepStrictEqual(zombieRole(calm, 0), { side: 'defend', label: 'Task Manager Force', goal: 'Fique atento' });
    assert.equal(zombieStatus(calm, NOW, 1, nameOf, 'E'), 'Tudo calmo por aqui');
  });

  it('says when somebody coughs, and that is all it says', () => {
    assert.equal(zombieStatus(round({ phase: 'calm', until: 0, coughing: true }), NOW, 1, nameOf, 'E'), 'Alguém está tossindo');
  });

  it('keeps the zombie badge for a zombie even before the first rise', () => {
    assert.partialDeepStrictEqual(zombieRole(calm, 1), { side: 'attack', label: 'Fork Bomb' });
  });

  it('tells the first ill they cannot leave the spot, and nobody else', () => {
    const reach = (over: Partial<Parameters<typeof zombiePrompt>[0]> = {}) => zombiePrompt({
      alive: true, zombie: false, fallen: false, rooted: false, round: calm, atTerminal: false,
      antidote: { at: -1, ready: true, inMs: 0 }, percent: 100, useKey: 'E', ...over,
    });
    assert.equal(reach({ rooted: true }), 'Você está tossindo e não consegue sair do lugar');
    assert.equal(reach({ rooted: false }), null, 'a healthy survivor in the calm has no prompt');
    assert.equal(reach({ rooted: true, alive: false }), null, 'the dead are told nothing');
  });
});

describe('zombie process HUD', () => {
  it('names each side and what it must do now', () => {
    assert.partialDeepStrictEqual(zombieRole(round(), 0), { side: 'defend', label: 'Task Manager Force' });
    assert.match(zombieRole(round(), 0)!.goal, /terminal/);
    assert.match(zombieRole(round({ phase: 'reboot' }), 0)!.goal, /Reinicie/);
    assert.match(zombieRole(round({ phase: 'escape' }), 0)!.goal, /saída/);
    assert.partialDeepStrictEqual(zombieRole(round(), 1), { side: 'attack', label: 'Fork Bomb' });
    assert.equal(zombieRole(null, 0), null, 'no round, no badge');
    assert.equal(zombieRole(round(), -1), null, 'a spectator holds no side');
  });

  it('counts the phase down and says who is at the terminal', () => {
    assert.equal(zombieStatus(round(), NOW, 1, nameOf, 'E'), 'Terminal trancado · abre em 12 s');
    assert.equal(zombieStatus(round({ phase: 'reboot', until: NOW + 30_000 }), NOW, 1, nameOf, 'E'), 'Terminal aberto · segure E nele para sudo reboot · 30 s');
    const held = round({ phase: 'reboot', until: NOW + 9000, reboot: { by: 2, doneAt: NOW + 1000 } });
    assert.equal(zombieStatus(held, NOW, 1, nameOf, 'E'), 'P2 reinicia o sistema · 9 s');
    assert.equal(zombieStatus(held, NOW, 2, nameOf, 'E'), 'Você reinicia o sistema · 9 s');
    assert.match(zombieStatus(round({ phase: 'escape' }), NOW, 1, nameOf, 'E')!, /saída/);
    assert.equal(zombieStatus(null, NOW, 1, nameOf, 'E'), null);
  });

  it('fills the bar over one uninterrupted hold', () => {
    assert.equal(rebootProgress(round({ phase: 'reboot' }), NOW), -1, 'nobody holds it');
    assert.equal(rebootProgress(round({ phase: 'reboot', reboot: { by: 1, doneAt: NOW + REBOOT_HOLD_MS } }), NOW), 0);
    assert.equal(rebootProgress(round({ phase: 'reboot', reboot: { by: 1, doneAt: NOW } }), NOW), 1);
    assert.equal(rebootProgress(round({ phase: 'reboot', reboot: { by: 1, doneAt: NOW + REBOOT_HOLD_MS / 2 } }), NOW), 0.5);
  });

  it('shows the own meter only once a claw has landed, then the cough and the fall', () => {
    const clean = { coughing: false, fallen: false };
    assert.equal(infectionHud(undefined, NOW, clean), null);
    assert.equal(infectionHud([0, 0], NOW, clean), null);
    assert.partialDeepStrictEqual(infectionHud([36, 0], NOW, clean), { percent: 36, stage: 'meter', label: 'fork() em 36% (infecção)' });
    assert.partialDeepStrictEqual(infectionHud([100, NOW + 7000], NOW, { coughing: true, fallen: false }), { stage: 'cough', label: 'tossindo · você cai em 7 s' });
    assert.partialDeepStrictEqual(infectionHud([100, NOW + 3000], NOW, { coughing: false, fallen: true }), { stage: 'fallen', label: 'caído · vira zumbi em 3 s' });
  });
});

describe('the use prompt of zombie process', () => {
  const reach = (over: Partial<Parameters<typeof zombiePrompt>[0]> = {}) => zombiePrompt({
    alive: true, zombie: false, fallen: false, rooted: false, round: round({ phase: 'reboot' }), atTerminal: false,
    antidote: { at: -1, ready: true, inMs: 0 }, percent: 0, useKey: 'E', ...over,
  });

  it('offers the terminal once it is open, and tells the survivor to wait before that', () => {
    assert.equal(reach({ atTerminal: true }), 'segura E · sudo reboot');
    assert.equal(reach({ atTerminal: true, round: round() }), 'Terminal trancado · aguarde o alarme');
    assert.equal(reach({ atTerminal: true, round: round({ phase: 'escape' }) }), null);
  });

  it('offers the cabinet by what it and the meter hold', () => {
    const at = { at: 0, ready: true, inMs: 0 };
    assert.equal(reach({ antidote: at, percent: 36 }), 'E · chama o wait() (antídoto)');
    assert.equal(reach({ antidote: at }), 'wait() pronto · nada a curar');
    assert.equal(reach({ antidote: at, percent: 100 }), 'wait() (antídoto) não cura mais: a infecção fechou');
    assert.equal(reach({ antidote: { at: 0, ready: false, inMs: 8200 }, percent: 36 }), 'wait() (antídoto) em preparo · 9 s');
  });

  it('tells a zombie, a fallen player, the dead and anyone outside a round nothing', () => {
    assert.equal(reach({ atTerminal: true, zombie: true }), null);
    assert.equal(reach({ atTerminal: true, fallen: true }), null);
    assert.equal(reach({ atTerminal: true, alive: false }), null);
    assert.equal(reach({ atTerminal: true, round: null }), null);
  });

  it('puts the terminal before the cabinet when both are in reach', () => {
    assert.equal(reach({ atTerminal: true, antidote: { at: 0, ready: true, inMs: 0 }, percent: 36 }), 'segura E · sudo reboot');
  });
});

it('the sign of a sensed survivor weakens with distance and never goes out', () => {
  assert.equal(senseFade(0), 1);
  assert.ok(senseFade(SENSE_FADE_UNITS / 2) < 1);
  assert.equal(senseFade(SENSE_FADE_UNITS), senseFade(SENSE_FADE_UNITS * 4));
  assert.ok(senseFade(SENSE_FADE_UNITS) > 0.3);
});

it('a zombie process zombie carries <defunct> after its name, and every other name stays plain', () => {
  assert.equal(zombieName('Ana', true), 'Ana <defunct>');
  assert.equal(zombieName('Ana', false), 'Ana');
});
