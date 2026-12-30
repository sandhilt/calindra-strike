import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  initialAircraftState, initialCodeRedState, initialSatelliteState, initialTurretsState, SURVIVOR_TEAM,
  type EscapePlace, type EscapeState, type Vec3,
} from '@calindra-strike/shared';
import { dealEscapeJobs, escapeDemands, JOB_BAN_TICKS, JOB_GIVE_UP_TICKS, jobKeyOf, type EscapeBot, type EscapeDeal } from '../src/bot-escape.ts';
import type { CardAccess } from '../src/bot-access.ts';

const point = (x: number, y = 0, z = 0): Vec3 => ({ x, y, z });
const pad: EscapePlace = { ref: { kind: 'pad' }, at: point(0), reach: 150 };
const civilian = (id: number, x: number): EscapePlace => ({ ref: { kind: 'civilian', id }, at: point(x), reach: 100 });
const codeRed: EscapePlace = { ref: { kind: 'code-red', index: 0 }, at: point(50), reach: 100 };
const bot = (id: number, x: number): EscapeBot => ({ id, team: SURVIVOR_TEAM, alive: true, state: { ...point(x), fallen: false, dropping: false } });
const access = (openers: (at: Vec3) => readonly ('blue' | 'yellow' | 'master')[] = () => []): CardAccess => ({
  openers, held: () => [], lying: [],
});

function state(overrides: Partial<EscapeState> = {}): EscapeState {
  return {
    tick: 1, active: true, powered: true, rebooted: true,
    turrets: initialTurretsState([]), codeRed: initialCodeRedState(),
    satellite: { ...initialSatelliteState(() => 0.5), status: 'ok', pendingCall: false, aligningBy: null },
    supplies: { parts: { pa: { kind: 'floor', at: point(10) }, bateria: { kind: 'floor', at: point(20) }, mangueira: { kind: 'floor', at: point(30) }, vela: { kind: 'floor', at: point(40) } }, percent: 100, cans: [], jobs: [], nextCanId: 0 },
    helicopter: { phase: 'gone', firstCall: false },
    civilians: { civilians: [], trails: {} }, aircraft: initialAircraftState(),
    ...overrides,
  };
}

const deal = (input: { state: EscapeState; places: readonly EscapePlace[]; bots: readonly EscapeBot[]; tick?: number; access?: CardAccess; panels?: readonly Vec3[] }, previous: EscapeDeal = { jobs: new Map(), since: new Map(), bans: new Map() }) =>
  dealEscapeJobs({ ...input, tick: input.tick ?? 1, operator: null, access: input.access ?? access(), panels: input.panels ?? [] }, previous);

describe('escape demands', () => {
  it('asks for Code Red and each waiting civilian, and records existing guides', () => {
    const current = state({ civilians: { civilians: [
      { id: 1, at: point(300), status: 'wait', guide: null, next: 0, bite: 0, since: 0 },
      { id: 2, at: point(400), status: 'follow', guide: '7', next: 0, bite: 0, since: 0 },
    ], trails: {} } });
    const result = escapeDemands(current, [pad, codeRed, civilian(1, 300)]);
    assert.deepEqual(result.demands.map(({ answer }) => answer), ['activate-code-red', 'call-civilian']);
    assert.deepEqual(result.guides, [7]);
    assert.equal(result.lastCallStarted, false);
  });
});

describe('escape job dealing', () => {
  it('sends the card holder to a civilian behind that card, even when another bot is nearer', () => {
    const site = civilian(1, 1000);
    const current = state({ civilians: { civilians: [{ id: 1, at: site.at, status: 'wait', guide: null, next: 0, bite: 0, since: 0 }], trails: {} } });
    const cardAccess: CardAccess = { openers: () => ['blue'], held: (id) => id === 1 ? ['blue'] : [], lying: [] };
    const result = deal({ state: current, places: [pad, site], bots: [bot(1, 0), bot(2, 950)], access: cardAccess });
    assert.deepEqual(result.jobs.get(1), { kind: 'use', answer: 'call-civilian', place: site, fetch: null });
    assert.notEqual(result.jobs.get(2)?.kind, 'use');
  });

  it('does not assign two bots to fetch the same card', () => {
    const first = civilian(1, 600);
    const second = civilian(2, 700);
    const current = state({ civilians: { civilians: [
      { id: 1, at: first.at, status: 'wait', guide: null, next: 0, bite: 0, since: 0 },
      { id: 2, at: second.at, status: 'wait', guide: null, next: 0, bite: 0, since: 0 },
    ], trails: {} } });
    const blueAt = point(300);
    const cardAccess: CardAccess = { openers: (at) => at.x === 300 ? [] : ['blue'], held: () => [], lying: [{ card: 'blue', at: blueAt }] };
    const result = deal({ state: current, places: [pad, first, second], bots: [bot(1, 0), bot(2, 100)], access: cardAccess });
    const fetches = [...result.jobs.values()].filter((job) => job.kind === 'use' && job.fetch?.card === 'blue');
    assert.equal(fetches.length, 1);
  });

  it('gives a guide a nearby waiting civilian, and otherwise sends the guide back to the pad', () => {
    const following = { id: 1, at: point(0), status: 'follow' as const, guide: '7', next: 0, bite: 0, since: 0 };
    const waiting = { id: 2, at: point(500), status: 'wait' as const, guide: null, next: 0, bite: 0, since: 0 };
    const current = state({ civilians: { civilians: [following, waiting], trails: {} } });
    const nearby = deal({ state: current, places: [pad, civilian(2, 500)], bots: [bot(7, 0)] });
    assert.equal(nearby.jobs.get(7)?.kind, 'use');
    const far = state({ civilians: { civilians: [following, { ...waiting, at: point(2000) }], trails: {} } });
    const escort = deal({ state: far, places: [pad, civilian(2, 2000)], bots: [bot(7, 0)] });
    assert.deepEqual(escort.jobs.get(7), { kind: 'escort', pad: pad.at });
  });

  it('assigns one power job during blackout and keeps it on the next tick', () => {
    const panel = point(200);
    const current = state({ powered: false });
    const first = deal({ state: current, places: [pad], bots: [bot(1, 0)], panels: [panel] });
    assert.deepEqual(first.jobs.get(1), { kind: 'power', panel });
    const next = deal({ state: { ...current, tick: 2 }, places: [pad], bots: [bot(1, 400)], tick: 2, panels: [panel] }, first);
    assert.deepEqual(next.jobs.get(1), first.jobs.get(1));
    assert.equal(next.since.get(1), first.since.get(1));
  });

  it('keeps a still-needed job and bans its place after its give-up time', () => {
    const current = state();
    const job = { kind: 'use' as const, answer: 'activate-code-red' as const, place: codeRed, fetch: null };
    const previous = { jobs: new Map([[1, job]]), since: new Map([[1, 10]]), bans: new Map<string, number>() };
    const kept = deal({ state: current, places: [pad, codeRed], bots: [bot(1, 0)], tick: 11 }, previous);
    assert.equal(jobKeyOf(kept.jobs.get(1) ?? { kind: 'guard', pad: pad.at }), jobKeyOf(job));
    const expired = deal({ state: current, places: [pad, codeRed], bots: [bot(1, 0)], tick: 10 + JOB_GIVE_UP_TICKS + 1 }, previous);
    assert.notEqual(expired.jobs.get(1)?.kind, 'use');
    assert.equal(expired.bans.get('activate-code-red|code-red:0'), 11 + JOB_GIVE_UP_TICKS + JOB_BAN_TICKS);
  });
});
