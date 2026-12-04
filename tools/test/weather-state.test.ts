import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEATHER_PERIOD_SLOTS, WEATHER_POOLS, WEATHER_SLOT_MS, getMaps, weatherAt, weatherSchedule } from '../../shared/src/index.ts';
import { weatherState } from '../mcp/view.ts';

const forja = getMaps().find((map) => map.id === 'forja')!;

test('get_state.weather is null on a map without weather', () => {
  const plain = getMaps().find((map) => !map.weather);
  assert.ok(plain, 'a map without weather exists');
  assert.equal(weatherState(plain, 12_345), null);
});

test('the Forja reports its climate now, with the fog visibility in world units', () => {
  const state = weatherState(forja, 0) as { id: string; label: string; next: string; blend: number; visibilityUnits: number };
  assert.deepEqual(Object.keys(state).sort(), ['blend', 'id', 'label', 'next', 'visibilityUnits']);
  assert.equal(state.id, 'clear');
  assert.equal(state.label, 'limpo');
  assert.equal(state.visibilityUnits, forja.theme.fogFar);
});

test('the fog climate reports a shorter visibility than the clear one', () => {
  const foggy = weatherSchedule('forge').indexOf('fog');
  assert.ok(foggy > 0, 'the schedule has a fog slot');
  const at = foggy * WEATHER_SLOT_MS + 1;
  const state = weatherState(forja, at) as { id: string; visibilityUnits: number; blend: number };
  assert.equal(weatherAt(at, 'forge').id, 'fog');
  assert.equal(state.id, 'fog');
  assert.ok(state.visibilityUnits < forja.theme.fogFar);
  assert.ok(state.blend >= 0 && state.blend <= 1);
});

test('the Escritório draws from the office pool, so it never shows forge embers or a sandstorm', () => {
  const office = getMaps().find((map) => map.id === 'escritorio')!;
  const pool: readonly string[] = WEATHER_POOLS.office;
  for (let slot = 0; slot < WEATHER_PERIOD_SLOTS; slot++) {
    const state = weatherState(office, slot * WEATHER_SLOT_MS + 1) as { id: string };
    assert.ok(pool.includes(state.id), state.id);
  }
});
