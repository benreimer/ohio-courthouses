// The most stops in the time there is, on the way from the first place to the last.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = async () => (await import('../../app/routing/mostStops.ts')).mostStops;
// made-up drive times between places on a flat map, the same ones each time
function madeUp(seed) {
  let n = seed;
  return () => (n = (n * 1103515245 + 12345) % 2147483648) / 2147483648;
}
const apart = spots => spots.map(a => spots.map(b => Math.hypot(a[0] - b[0], a[1] - b[1])));
const drive = (times, order) =>
  order.reduce((s, to, i) => (i ? s + times[order[i - 1]][to] : 0), 0);
// every way there is, for a few places
function bestOf(times, most) {
  const end = times.length - 1;
  let best = {stops: 0, time: times[0][end]};
  const go = (at, left, stops, time) => {
    const home = time + times[at][end];
    if (home <= most && (stops > best.stops || (stops === best.stops && home < best.time)))
      best = {stops, time: home};
    for (const next of left)
      if (time + times[at][next] <= most)
        go(
          next,
          left.filter(x => x !== next),
          stops + 1,
          time + times[at][next],
        );
  };
  go(0, times.map((_, i) => i).slice(1, -1), 0, 0);
  return best;
}

test('it finds the most stops that fit, and the quickest way through that many', async () => {
  const mostStops = await load();
  const next = madeUp(39);
  for (let round = 0; round < 60; round++) {
    const spots = [
      [0, 0],
      ...Array.from({length: 7}, () => [next() * 120 - 10, next() * 80 - 40]),
      [100, 0],
    ];
    const times = apart(spots);
    for (const most of [110, 140, 200]) {
      const order = mostStops(times, most);
      const best = bestOf(times, most);
      const why = `round ${round}, ${most}: ${order}`;
      assert.equal(order.length - 2, best.stops, why);
      assert.ok(Math.abs(drive(times, order) - best.time) < 1e-6, why);
    }
  }
});
test('it also finds them where a stop has to make way for another one first', async () => {
  const mostStops = await load();
  const next = madeUp(80);
  next();
  const spots = Array.from({length: 9}, () => [next() * 120 - 10, next() * 80 - 40]);
  const times = apart([[0, 0], ...spots, [100, 0]]);
  assert.equal(mostStops(times, 200).length - 2, bestOf(times, 200).stops);
});
test('it goes from the first to the last, stops nowhere twice, and never takes longer than it may', async () => {
  const mostStops = await load();
  const next = madeUp(7);
  const spots = [
    [0, 0],
    ...Array.from({length: 88}, () => [next() * 300 - 50, next() * 300 - 150]),
    [200, 0],
  ];
  const times = apart(spots);
  let before = 0;
  const began = performance.now();
  for (const most of [200, 230, 260, 320]) {
    const order = mostStops(times, most);
    assert.deepEqual([order[0], order.at(-1)], [0, 89]);
    assert.equal(new Set(order).size, order.length);
    assert.ok(drive(times, order) <= most + 1e-6);
    assert.ok(order.length - 2 >= before, 'more time never gives fewer');
    before = order.length - 2;
  }
  assert.ok(before > 8);
  assert.ok(performance.now() - began < 4000, 'a phone can do it while someone waits');
});
test('with no time to spare there are no stops, and one right on the way takes none', async () => {
  const mostStops = await load();
  const times = apart([
    [0, 0],
    [50, 0],
    [50, 40],
    [100, 0],
  ]);
  assert.deepEqual(mostStops(times, 99), [0, 3]);
  assert.deepEqual(mostStops(times, 100), [0, 1, 3]);
  assert.deepEqual(
    mostStops(
      apart([
        [0, 0],
        [9, 9],
      ]),
      100,
    ),
    [0, 1],
    'nowhere to stop',
  );
});
