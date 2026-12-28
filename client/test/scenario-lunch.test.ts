import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getMaps } from '@calindra-strike/shared';
import { ARRIVAL_SECONDS, ARRIVAL_START_UNITS, arrivalPoses, arrivalView, planArrival, seatedAt } from '../src/debug/scenario-lunch.ts';
import { opensScenario, parseLunch, scenarioStartOf, viewerRequest } from '../src/debug/weapon-debug.ts';
import { headingTo, walkBlocked } from '../src/game/lunch-seats.ts';

const malls = () => getMaps().filter((m) => m.id === 'shopping' || m.id === 'shopping-natal');

describe('lunch arrival scene', () => {
  it('plans a walk in for every restaurant of both malls', () => {
    for (const map of malls()) {
      map.restaurants.forEach((_, index) => {
        assert.ok(planArrival(map, index), `${map.id} restaurant ${index}`);
      });
    }
  });

  it('starts the colleagues one behind the other, about 500 units away, on a free walk to the counter', () => {
    const map = malls()[0];
    const plan = planArrival(map, 0);
    assert.ok(plan);
    const [first, second, third] = plan;
    assert.equal(first.name, 'Estagiário');
    assert.equal(third.name, 'Tech lead');
    assert.ok(Math.abs(first.farWalk - ARRIVAL_START_UNITS) < 1e-6);
    assert.ok(second.farWalk > first.farWalk && third.farWalk > second.farWalk);
    for (const leg of plan) {
      assert.equal(walkBlocked(leg.counter, leg.start, leg.counter.y, map.boxes), false, leg.name);
    }
    assert.equal(new Set(plan.map((leg) => leg.seat.x + ',' + leg.seat.z)).size, 3);
  });

  it('starts nobody inside a solid, at any restaurant of the malls', () => {
    for (const map of malls()) {
      map.restaurants.forEach((_, index) => {
        for (const { name, start } of planArrival(map, index) ?? []) {
          const inside = map.boxes.some((b) => b.solid && b.max.y > start.y + 2 && b.min.y < start.y + 72
            && start.x > b.min.x && start.x < b.max.x && start.z > b.min.z && start.z < b.max.z);
          assert.equal(inside, false, `${name} at restaurant ${index}`);
        }
      });
    }
  });

  it('seats the colleagues one by one and holds them within the scene length', () => {
    const map = malls()[0];
    const plan = planArrival(map, 0);
    assert.ok(plan);
    const sits = seatedAt(plan);
    assert.ok(sits[0] < sits[1] && sits[1] < sits[2]);
    assert.ok(sits[2] <= ARRIVAL_SECONDS, `last seat at ${sits[2]}`);
    assert.ok(sits[2] >= ARRIVAL_SECONDS - 2, `last seat at ${sits[2]}`);
    const start = arrivalPoses(plan, 0);
    assert.ok(start.every((p) => !p.seated));
    const done = arrivalPoses(plan, ARRIVAL_SECONDS + 5);
    assert.ok(done.every((p) => p.seated));
    plan.forEach((leg, k) => {
      assert.equal(done[k].x, leg.seat.x);
      assert.equal(done[k].z, leg.seat.z);
    });
    assert.deepEqual(arrivalPoses(plan, ARRIVAL_SECONDS + 5), arrivalPoses(plan, ARRIVAL_SECONDS + 50));
  });

  it('films the three seats in frame from beside the walk in, at both malls', () => {
    for (const map of malls()) {
      map.restaurants.forEach((counter, index) => {
        const plan = planArrival(map, index);
        assert.ok(plan);
        const view = arrivalView(plan, counter, 58);
        for (const leg of plan) {
          const heading = headingTo(view, leg.seat);
          const off = Math.abs(Math.atan2(Math.sin(heading - view.yaw), Math.cos(heading - view.yaw)));
          assert.ok(off < (30 * Math.PI) / 180, `${map.id} restaurant ${index}: ${leg.name} is ${(off * 180 / Math.PI).toFixed(1)} degrees off`);
        }
      });
    }
  });

  it('is an explorer URL, and the default lunch scene is unchanged', () => {
    assert.equal(parseLunch('arrival'), 'arrival');
    assert.equal(parseLunch('other'), null);
    const walk = viewerRequest('?viewer&map=shopping&lunch=arrival&restaurant=2');
    assert.ok(walk);
    assert.equal(walk.lunch, 'arrival');
    assert.equal(walk.restaurant, 2);
    assert.equal(opensScenario(walk), true);
    assert.partialDeepStrictEqual(scenarioStartOf(walk), { map: 'shopping', mode: 'almoco', lunch: 'arrival', restaurant: 2 });
    const plain = viewerRequest('?viewer&map=shopping&mode=almoco');
    assert.ok(plain);
    assert.equal(plain.lunch, null);
    assert.equal(plain.restaurant, null);
    assert.equal(scenarioStartOf(plain).lunch, undefined);
  });
});
