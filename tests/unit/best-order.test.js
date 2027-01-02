// The order of the stops that takes the least time. The route service only promises it for a few
// stops, so the app works it out from the drive times between every two places.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bestOrder, EVERY_ORDER} from '../../app/routing/bestOrder.ts';

// the same made-up places each time
function places(n, seed) {
  let x = seed;
  const next = () => (x = (x * 48271) % 2147483647) / 2147483647;
  return Array.from({length: n}, () => [next() * 200, next() * 200]);
}
const apart = ([x1, y1], [x2, y2]) => Math.hypot(x1 - x2, y1 - y2);
const timesOf = at => at.map(a => at.map(b => apart(a, b)));
const took = (times, order) => order.slice(1).reduce((sum, to, i) => sum + times[order[i]][to], 0);
// every order there is, between the first and the last
function shortest(times) {
  let best = Infinity;
  const go = (at, left, sum) => {
    if (sum >= best) return;
    if (!left.length) best = Math.min(best, sum + times[at][times.length - 1]);
    for (const to of left)
      go(
        to,
        left.filter(i => i !== to),
        sum + times[at][to],
      );
  };
  go(
    0,
    times.slice(1, -1).map((_, i) => i + 1),
    0,
  );
  return best;
}
function fair(times, order) {
  // from the first to the last, and each one once
  assert.equal(order[0], 0);
  assert.equal(order.at(-1), times.length - 1);
  assert.deepEqual(
    order.toSorted((a, b) => a - b),
    times.map((_, i) => i),
  );
}

test('with a few stops it is the best of every order there is', () => {
  for (let stops = 0; stops <= 8; stops++)
    for (const seed of [1, 22, 333]) {
      const times = timesOf(places(stops + 2, seed + stops));
      const order = bestOrder(times);
      fair(times, order);
      assert.ok(Math.abs(took(times, order) - shortest(times)) < 1e-6, `${stops} stops, ${seed}`);
    }
});
test('the way there can take longer than the way back', () => {
  for (const [stops, seed] of [
    [3, 4],
    [5, 55],
    [7, 6],
    [7, 707],
  ]) {
    // one-way streets: each drive has a time of its own
    const at = places((stops + 2) ** 2, seed);
    const times = Array.from({length: stops + 2}, (_, i) =>
      Array.from({length: stops + 2}, (_, j) => at[i * (stops + 2) + j][0]),
    );
    for (const every of [EVERY_ORDER, 0]) {
      const order = bestOrder(times, every);
      fair(times, order);
      assert.ok(Math.abs(took(times, order) - shortest(times)) < 1e-6, `${stops}, ${every}`);
    }
  }
});
test('it does not drive past places and come back for them, as the route service did', () => {
  // Along a road and back along the other side of a river, with a bridge at each end. The service
  // puts in the farthest place first, and then never moves one again
  const bend = Array.from({length: 24}, (_, i) => {
    const turn = (Math.PI * i) / 23;
    return [100 * Math.cos(turn), 60 * Math.sin(turn)];
  });
  const mixed = [
    0, 7, 14, 3, 21, 10, 17, 5, 12, 19, 1, 8, 15, 22, 4, 11, 18, 2, 9, 16, 6, 13, 20, 23,
  ];
  const times = timesOf(mixed.map(i => bend[i]));
  assert.deepEqual(
    bestOrder(times).map(i => mixed[i]),
    bend.map((_, i) => i),
  );
});
test('with more stops than it tries every order of, it still comes close to the best', () => {
  // trying them all takes a computer a moment longer here, and is what it is held against
  for (const [stops, seed] of [
    [EVERY_ORDER + 1, 5],
    [EVERY_ORDER + 2, 66],
    [EVERY_ORDER + 3, 777],
    [EVERY_ORDER + 3, 31],
    [EVERY_ORDER + 4, 8888],
    [EVERY_ORDER + 4, 2024],
  ]) {
    const times = timesOf(places(stops + 2, seed));
    const best = took(times, bestOrder(times, stops));
    const order = bestOrder(times);
    fair(times, order);
    assert.ok(took(times, order) >= best - 1e-6);
    const more = ((took(times, order) / best - 1) * 100).toFixed(1);
    assert.ok(more < 0.5, `${stops} stops: ${more}% longer`);
  }
});
test('it is never longer than the order the places came in', () => {
  for (const [stops, seed] of [
    [30, 1],
    [40, 22],
    [50, 333],
    [60, 4444],
    [70, 9],
    [80, 81],
  ]) {
    const times = timesOf(places(stops + 2, seed));
    // the same places in a good order, as a saved trip has them. They can lead the search
    // somewhere else, so what comes out is held against what went in, a few times over
    let order = times.map((_, i) => i);
    let least = Infinity;
    for (let i = 0; i < 6; i++) {
      const now = order.map(a => order.map(b => times[a][b]));
      order = bestOrder(now).map(i => order[i]);
      const sum = took(times, order);
      assert.ok(sum <= least + 1e-6, `${stops} stops: ${sum}, and it was ${least}`);
      least = sum;
    }
  }
});
test('all 88 at once take no time to speak of, and none is left out', () => {
  const times = timesOf(places(90, 4));
  const start = performance.now();
  const order = bestOrder(times);
  assert.ok(performance.now() - start < 2000, `${performance.now() - start} ms`);
  fair(times, order);
  // from the closest to the next closest, which is how someone would do it by hand
  const byHand = [0];
  while (byHand.length < 89) {
    const left = times.map((_, i) => i).filter(i => i < 89 && !byHand.includes(i));
    byHand.push(left.reduce((a, b) => (times[byHand.at(-1)][b] < times[byHand.at(-1)][a] ? b : a)));
  }
  assert.ok(took(times, order) < took(times, [...byHand, 89]) * 0.9);
});
test('two places at the same spot are both there', () => {
  const at = places(6, 9);
  const times = timesOf([at[0], at[1], at[1], at[2], at[1], at[3]]);
  fair(times, bestOrder(times));
});
