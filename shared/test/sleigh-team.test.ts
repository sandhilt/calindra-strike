import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SLEIGH_TEAM } from '../src/maps/shopping-natal.ts';

describe('Shopping Valhalla: Natal sleigh team', () => {
  it('has exactly one Rudolph, the only reindeer with a glowing red nose', () => {
    const glowing = SLEIGH_TEAM.filter((deer) => deer.nose.mat === 'glow');
    assert.deepEqual(glowing.map((deer) => deer.name), ['Rudolph']);
  });

  it('gives every other reindeer a dark nose and a mark of its own', () => {
    const others = SLEIGH_TEAM.filter((deer) => deer.name !== 'Rudolph');
    assert.ok(others.length > 0);
    for (const deer of others) assert.notEqual(deer.nose.mat, 'glow', deer.name);
    const looks = SLEIGH_TEAM.map((deer) => `${deer.coat}/${deer.blaze ?? 'none'}`);
    assert.equal(new Set(looks).size, SLEIGH_TEAM.length, 'no two reindeer look alike');
  });

  it('names the team after the classic reindeer, no name twice', () => {
    const names = SLEIGH_TEAM.map((deer) => deer.name);
    assert.equal(new Set(names).size, names.length);
    for (const name of names) assert.ok(['Rudolph', 'Dasher', 'Dancer', 'Prancer', 'Vixen', 'Comet', 'Cupid', 'Donner', 'Blitzen'].includes(name), name);
  });
});
