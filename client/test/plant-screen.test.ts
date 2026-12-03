import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PLANT_PHASES, plantScreen } from '../src/game/laptop/plant-screen.ts';

const title = 'Correção de sexta';

test('planting starts blank, types the deploy, and ends at the incident', () => {
  const start = plantScreen(title, 0);
  const halfway = plantScreen(title, 0.5);
  const end = plantScreen(title, 1);
  assert.deepEqual(start, { title, fill: 0, label: 'preparando o deploy', lines: [] });
  assert.deepEqual(halfway, {
    title, fill: 0.5, label: 'subindo para produção', lines: ['$ git push --force origin main', 'testes: pulados'],
  });
  assert.deepEqual(end, {
    title, fill: 1, label: 'quase lá',
    lines: [...halfway.lines, 'deploy em produção...', 'prod caiu'],
  });
  assert.deepEqual(plantScreen(title, -0.1), start);
  assert.deepEqual(plantScreen(title, 1.1), end);
  assert.deepEqual(plantScreen(title, NaN), start);
});

test('planting only adds characters and reports the exact progress', () => {
  let previous: readonly string[] = [];
  for (let step = 0; step <= 1000; step++) {
    const progress = step / 1000;
    const { fill, lines } = plantScreen(title, progress);
    assert.equal(fill, progress);
    assert.ok(lines.length >= previous.length);
    previous.forEach((line, index) => assert.ok(lines[index]?.startsWith(line)));
    assert.equal(lines.includes('prod caiu'), progress === 1);
    previous = lines;
  }
  assert.match(plantScreen(title, 0.1).lines[0] ?? '', /^\$ git/);
});

test('planting phases are first-match in descending threshold order', () => {
  assert.deepEqual(PLANT_PHASES.map(({ from }) => from), [0.85, 0.5, 0.25, 0]);
  for (const [index, phase] of PLANT_PHASES.entries()) {
    assert.equal(plantScreen(title, phase.from).label, phase.label);
    const before = PLANT_PHASES[index + 1];
    if (before) assert.equal(plantScreen(title, phase.from - 0.001).label, before.label);
  }
});
