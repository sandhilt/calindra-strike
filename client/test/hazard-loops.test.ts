import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DUCT_KINDS, getMaps, readHazards, type BaseHazards } from '@calindra-strike/shared';
import { HazardLoops, hazardSourcesOf, nearestHazardSources, type HazardSource } from '../src/game/hazard-loops.ts';

function basePlaces(): BaseHazards {
  const places = getMaps().find((m) => m.id === 'base')?.hazards;
  if (!places) throw new Error('the Base Militar has hazards');
  return places;
}

const places = basePlaces();
const room = (name: string): number => places.rooms.findIndex((r) => r.name === name);
const source = (id: string, x: number): HazardSource => ({ id, voice: 'sprinkler', x, y: 0, z: 0 });

test('a sealed fire room sprinkles, a warning does not yet', () => {
  const sealed = hazardSourcesOf(readHazards({ s: [room('reator'), 2, 0] }, places), places);
  assert.deepEqual(sealed.map((s) => [s.id, s.voice]), [[`fire:${room('reator')}`, 'sprinkler']]);
  assert.deepEqual(hazardSourcesOf(readHazards({ s: [room('reator'), 1, 0] }, places), places), []);
});

test('a leak hisses at its source: a radioactive room, a nitrogen room, a steam duct, but not a fire duct', () => {
  const state = readHazards({ p: [room('reator'), 2, 0], n: [0, 0], d: [1, DUCT_KINDS.indexOf('steam'), 0] }, places);
  const leaks = hazardSourcesOf(state, places).filter((s) => s.voice === 'leak').map((s) => s.id);
  assert.deepEqual(leaks, [`spill:${room('reator')}`, 'nitrogen:0', 'duct:1']);
  const fire = hazardSourcesOf(readHazards({ d: [1, DUCT_KINDS.indexOf('fire'), 0] }, places), places);
  assert.deepEqual(fire, [], 'a fire duct burns and does not vent a hiss');
});

test('a loose cable hums where it sparks', () => {
  const sources = hazardSourcesOf(readHazards({ h: [2, 0, 0] }, places), places);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].voice, 'hum');
  assert.deepEqual({ x: sources[0].x, y: sources[0].y, z: sources[0].z }, places.cables[2].at);
  assert.deepEqual(hazardSourcesOf(readHazards({ h: [2, 0, 1] }, places), places), [], 'a cable the breaker cut is quiet');
});

test('only the nearest few audible sources play, and a sprinkler above or below the floor stays silent', () => {
  const listener = { x: 0, y: 0, z: 0 };
  const sources = [source('far', 200), source('near', 10), source('mid', 40), source('out', 900)];
  assert.deepEqual(nearestHazardSources(sources, listener).map((s) => s.id), ['near', 'mid']);
  const sprinkler: HazardSource = { id: 'fire:0', voice: 'sprinkler', x: 5, y: 300, z: 0 };
  assert.deepEqual(nearestHazardSources([sprinkler], listener), [], 'another floor does not hear the spray');
});

test('a loop starts for each source in reach and stops when its hazard ends', () => {
  const started: string[] = [];
  const stopped: string[] = [];
  const loops = new HazardLoops((s) => {
    started.push(s.id);
    return { stop: () => stopped.push(s.id) };
  });
  const listener = { x: 0, y: 0, z: 0 };
  const a = source('a', 10);
  const b = source('b', 20);
  loops.update(1, listener, [a]);
  assert.deepEqual(started, ['a']);
  loops.update(0.1, listener, [a, b]);
  assert.deepEqual(started, ['a'], 'sources are read every quarter of a second, not every frame');
  loops.update(0.3, listener, [a, b]);
  assert.deepEqual(started, ['a', 'b']);
  loops.update(0.3, listener, []);
  assert.deepEqual(stopped.sort(), ['a', 'b']);
  loops.dispose();
});

test('a stopped set of loops starts again on the next match', () => {
  const started: string[] = [];
  const stopped: string[] = [];
  const loops = new HazardLoops((s) => {
    started.push(s.id);
    return { stop: () => stopped.push(s.id) };
  });
  const listener = { x: 0, y: 0, z: 0 };
  loops.update(1, listener, [source('a', 10)]);
  loops.dispose();
  assert.deepEqual(stopped, ['a']);
  loops.update(1, listener, [source('a', 10)]);
  assert.deepEqual(started, ['a', 'a']);
  loops.dispose();
});
