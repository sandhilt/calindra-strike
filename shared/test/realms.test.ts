import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FACTIONS, ZOMBIE_FACTIONS, LEGACY_TEAMS, REALMS, REALM_MIN_DISTANCE, REALM_PAIRS, realmPairFor, realmSeparation, realmsField, teamIdentity, teamPair, winVerb } from '../src/index.ts';

const HEX = /^#[0-9a-f]{6}$/;

describe('realm table', () => {
  it('has nine realms with unique names and colours, each a hex colour', () => {
    assert.equal(REALMS.length, 9);
    assert.equal(new Set(REALMS.map((r) => r.name)).size, 9);
    assert.equal(new Set(REALMS.map((r) => r.color)).size, 9);
    for (const realm of REALMS) assert.match(realm.color, HEX);
  });

  it('keeps the wire order of the realms the server already knows', () => {
    assert.deepEqual(REALMS.map((r) => r.name), [
      'Asgard', 'Midgard', 'Jotunheim', 'Muspelheim', 'Niflheim', 'Vanaheim', 'Alfheim', 'Svartalfheim', 'Helheim',
    ]);
  });

  it('gives each realm its possessive for the sentences ("mochila de Asgard")', () => {
    for (const realm of REALMS) assert.equal(realm.of, `de ${realm.name}`);
  });

  it('keeps the legacy names with their plural verb, and their own possessive', () => {
    assert.deepEqual(LEGACY_TEAMS.map((t) => [t.name, t.of, t.plural]), [['Bulldogs', 'dos Bulldogs', true], ['Martelos', 'dos Martelos', true]]);
  });
});

describe('realm pairs under colour blindness', () => {
  it('draws only pairs whose colours stay apart in normal vision and under deuteranopia and protanopia', () => {
    for (const [a, b] of REALM_PAIRS) {
      const separation = realmSeparation(REALMS[a].color, REALMS[b].color);
      assert.ok(separation >= REALM_MIN_DISTANCE, `${REALMS[a].name} and ${REALMS[b].name} are ${separation.toFixed(3)} apart`);
    }
  });

  it('leaves out every close pair, so the list is complete', () => {
    const allowed = new Set(REALM_PAIRS.map(([a, b]) => `${a}-${b}`));
    for (let a = 0; a < REALMS.length; a++) {
      for (let b = a + 1; b < REALMS.length; b++) {
        if (allowed.has(`${a}-${b}`)) continue;
        assert.ok(realmSeparation(REALMS[a].color, REALMS[b].color) < REALM_MIN_DISTANCE, `${REALMS[a].name} and ${REALMS[b].name} are close and must stay out`);
      }
    }
  });

  it('reaches every realm, with at least one partner each', () => {
    for (let realm = 0; realm < REALMS.length; realm++) {
      const partners = REALM_PAIRS.filter(([a, b]) => a === realm || b === realm).length;
      assert.ok(partners >= 1, `${REALMS[realm].name} has ${partners} partners`);
    }
  });

  it('draws 20 pairs at the 0.18 threshold', () => {
    assert.equal(REALM_MIN_DISTANCE, 0.18);
    assert.equal(REALM_PAIRS.length, 20);
  });

  it('keeps the two greens out of one pair, and gold against purple in', () => {
    // Midgard and Vanaheim are close in normal vision and under both colour-blind views, so never drawn together.
    assert.equal(REALM_PAIRS.some(([a, b]) => a === 1 && b === 5), false);
    // Gold against sea green, far apart in all three views: drawn together.
    assert.equal(REALM_PAIRS.some(([a, b]) => a === 0 && b === 8), true);
  });
});

describe('realmPairFor', () => {
  it('gives the same pair for the same match and seed', () => {
    for (let match = 1; match <= 20; match++) assert.deepEqual(realmPairFor(match, 99), realmPairFor(match, 99));
  });

  it('always gives two different realms from an allowed pair', () => {
    for (let match = 0; match < 200; match++) {
      const [team0, team1] = realmPairFor(match, 7);
      assert.notEqual(team0, team1);
      assert.ok(REALM_PAIRS.some(([a, b]) => (a === team0 && b === team1) || (a === team1 && b === team0)));
    }
  });

  it('varies from one match to the next', () => {
    const pairs = new Set<string>();
    for (let match = 1; match <= 40; match++) pairs.add(realmPairFor(match, 0).join(','));
    assert.ok(pairs.size >= 10, `only ${pairs.size} distinct pairs in 40 matches`);
    let changed = 0;
    for (let match = 1; match < 40; match++) if (realmPairFor(match, 0).join() !== realmPairFor(match + 1, 0).join()) changed++;
    assert.ok(changed >= 30, `only ${changed} of 39 consecutive matches changed pair`);
  });

  it('decides which realm is team 0 from the roll, so both orders come up', () => {
    let lowerFirst = 0;
    for (let match = 1; match <= 60; match++) {
      const [team0, team1] = realmPairFor(match, 0);
      if (team0 < team1) lowerFirst++;
    }
    assert.ok(lowerFirst > 0 && lowerFirst < 60, `team 0 was the lower realm in ${lowerFirst} of 60 matches`);
  });

  it('draws another pair for another seed', () => {
    const seeds = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) seeds.add(realmPairFor(1, seed).join());
    assert.ok(seeds.size > 1);
  });
});

describe('realmsField', () => {
  it('keeps two different known ids and drops anything a server should not send', () => {
    assert.deepEqual(realmsField([8, 0]), [8, 0]);
    for (const bad of [undefined, null, 'map', {}, [], [1], [1, 2, 3], [3, 3], [-1, 0], [0, REALMS.length], [0.5, 1], ['map', 1], [{ toString: null }, 0], [NaN, 1]]) {
      assert.equal(realmsField(bad), undefined, JSON.stringify(bad));
    }
  });
});

describe('team identity', () => {
  it('names a team by its realm when the server sent realms', () => {
    assert.equal(teamIdentity([8, 0], 0).name, 'Helheim');
    assert.equal(teamIdentity([8, 0], 1).name, 'Asgard');
    assert.deepEqual(teamPair([8, 0]).map((side) => side.color), ['#a56bff', '#ffd23f']);
  });

  it('falls back to the legacy names when the realms are absent', () => {
    assert.equal(teamIdentity(undefined, 0), LEGACY_TEAMS[0]);
    assert.equal(teamIdentity(undefined, 1), LEGACY_TEAMS[1]);
    assert.deepEqual(teamPair(undefined), LEGACY_TEAMS);
  });

  it('falls back to the legacy name of a side whose realm id is out of range', () => {
    assert.equal(teamIdentity([9, 0], 0), LEGACY_TEAMS[0]);
    assert.equal(teamIdentity([0, 42], 1), LEGACY_TEAMS[1]);
  });

  it('uses the singular verb for a realm and the plural for a legacy name', () => {
    assert.equal(winVerb(REALMS[0]), 'venceu');
    assert.equal(winVerb(LEGACY_TEAMS[1]), 'venceram');
  });
});

describe('factions', () => {
  it('names the two sides of processo zumbi through the same wire field as the realms', () => {
    assert.deepEqual(realmsField([...ZOMBIE_FACTIONS]), [100, 101]);
    assert.deepEqual(teamPair(ZOMBIE_FACTIONS).map((side) => side.name), ['Task Manager Force', 'Tsunami de zumbis']);
    assert.equal(realmsField([100, 102]), undefined);
    assert.equal(winVerb(teamIdentity(ZOMBIE_FACTIONS, 1)), 'venceu');
  });

  it('keeps their colours apart, for the colour blind too', () => {
    assert.ok(realmSeparation(FACTIONS[0].color, FACTIONS[1].color) >= REALM_MIN_DISTANCE);
  });
});
