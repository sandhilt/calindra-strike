import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  initialAircraftState, initialCodeRedState, initialSatelliteState, initialTurretsState, SURVIVOR_TEAM,
  type EscapePlace, type EscapeState, type Vec3,
} from '@calindra-strike/shared';
import { dealEscapeJobs, escapeDemands, CIVILIAN_GIVE_UP_TICKS, POWER_GIVE_UP_TICKS, JOB_BAN_TICKS, JOB_GIVE_UP_TICKS, jobKeyOf, type EscapeBot, type EscapeDeal } from '../src/bot-escape.ts';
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

describe('escape job priorities', () => {
  const bots = [bot(1, 20), bot(2, 40)];
  const turret: EscapePlace = { ref: { kind: 'turret', index: 0 }, at: point(150), reach: 100 };
  const waiting = { id: 1, at: point(500), status: 'wait' as const, guide: null, next: 0, bite: 0, since: 0 };
  const following = { ...waiting, id: 2, status: 'follow' as const, guide: '2' };
  const places = [pad, civilian(1, 500)];

  it('sends just one nearby bot to a ready turret', () => {
    const jobs = deal({ state: state(), places: [pad, turret], bots }).jobs;
    assert.deepEqual([...jobs.values()].map(jobKeyOf), ['restart-turret|turret:0', 'guard']);
  });

  it('keeps everyone on the pad during last call even in a blackout with a ready turret', () => {
    const current = state({ powered: false, helicopter: { phase: 'ok', sinceTick: 1, breakAtTick: 5000, takeOffAtTick: 500 } });
    const jobs = deal({ state: current, places: [pad, turret], bots, panels: [point(20)] }).jobs;
    assert.deepEqual([...jobs.values()].map(jobKeyOf), ['stand', 'stand']);
  });

  it('keeps the filler at the tank and replaces a stuck power runner', () => {
    const tank: EscapePlace = { ref: { kind: 'tank', index: 0 }, at: point(20), reach: 100 };
    const current = state({ powered: false, supplies: { ...state().supplies, percent: 70,
      jobs: [{ kind: 'fill', site: tank.at, by: '1', ticksLeft: 20 }] } });
    const input = { state: current, places: [pad, tank], bots: [...bots, bot(3, 100)], panels: [point(20)] };
    const first = deal(input);
    assert.partialDeepStrictEqual(first.jobs.get(1), { answer: 'fill-can' });
    assert.equal(first.jobs.get(2)?.kind, 'power');
    const next = deal({ ...input, tick: POWER_GIVE_UP_TICKS + 2 }, first);
    assert.equal(next.jobs.get(3)?.kind, 'power');
    assert.notEqual(next.jobs.get(2)?.kind, 'power');
  });

  it('does not let a passing guide steal a call already under way', () => {
    const first = deal({ state: state({ civilians: { civilians: [waiting], trails: {} } }), bots: [bots[0]], places });
    const next = deal({ state: state({ civilians: { civilians: [waiting, following], trails: {} } }), bots, places, tick: 2 }, first);
    assert.equal(next.jobs.get(1)?.kind, 'use');
    assert.equal(next.jobs.get(2)?.kind, 'escort');
  });

  it('gives up an unreachable second civilian and resumes escorting', () => {
    const input = { state: state({ civilians: { civilians: [waiting, following], trails: {} } }), bots: [bots[1]], places };
    const first = deal(input);
    assert.equal(first.jobs.get(2)?.kind, 'use');
    const next = deal({ ...input, tick: CIVILIAN_GIVE_UP_TICKS + 2 }, first);
    assert.equal(next.jobs.get(2)?.kind, 'escort');
    assert.ok(next.bans.has('call-civilian|civilian:1'));
  });

  it('reads each site once per deal, including a card reached recursively', () => {
    let reads = 0;
    const cards: CardAccess = { lying: [{ card: 'blue', at: point(200) }], held: () => [],
      openers(at) { reads++; return at.x === 500 ? ['blue'] : ['yellow']; } };
    const input = { state: state({ civilians: { civilians: [waiting], trails: {} } }), bots, places, access: cards };
    deal(input);
    assert.equal(reads, 2);
    deal(input);
    assert.equal(reads, 4);
  });
});
