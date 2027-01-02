// Pre-built trips: the order of the stops, what is next, the sums, and the words.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {sites, visit} from './made-up.js';
const load = () => import('../../app/trips/tripView.ts');
const rules = () => import('../../app/trips/trips.ts');
const places = () => import('../../app/places/places.ts');
const list = () => import('../../app/list/listView.ts');
// Adams, Van Wert, Delaware, and back
const loop = {
  id: 'oh-loop-test',
  name: 'Test loop',
  hours: [2.4, 2.6],
  stops: [
    ['39001', 60.4, 70],
    ['39161', 30.2, 41],
    ['39041', 25.1, 42],
  ],
};
const big = {
  ...loop,
  id: 'oh-loop-big',
  name: 'Big loop',
  hours: [46, 51],
  days: 8,
  stops: loop.stops.map(([id, , min]) => [id, 800.4, min]),
};
const trips = [loop, big];
const ids = stops => stops.map(s => s.id);
const every = async (visits = [], more = {}) =>
  (await places()).placesOf({
    list: 'courthouse',
    sites,
    visits: new Map(visits.map(id => [id, visit('2026-01-02')])),
    friends: new Map(),
    goal: 'mine',
    ...more,
  });
// the stops, in order, with what is known about each
const seen = async (visits, from = '39001', more, trip = loop) =>
  (await load()).stopsOn(trip, await every(visits, more), from);
const listed = async (visits, look = {}) => {
  const stops = await seen(visits);
  const {tripSearch} = await load();
  const {listView} = await list();
  return listView(await every(visits), tripSearch(stops, loop), {
    tab: 'all',
    text: '',
    ready: true,
    ...look,
  });
};

test('a trip starts where you choose, in the same order, and each stop knows the drive from the one before', async () => {
  const {stopsOf} = await rules();
  const a = stopsOf(loop, '39001');
  const b = stopsOf(loop, '39161');
  assert.deepEqual(
    a,
    [
      {id: '39001', n: 1, miles: 25.1, minutes: 42},
      {id: '39161', n: 2, miles: 60.4, minutes: 70},
      {id: '39041', n: 3, miles: 30.2, minutes: 41},
    ],
    'the first one has the way back',
  );
  assert.deepEqual(ids(b), ['39161', '39041', '39001']);
  assert.deepEqual(
    b.map(s => s.n),
    [1, 2, 3],
  );
  const sum = x => x.reduce((t, s) => t + s.miles, 0).toFixed(1);
  assert.equal(sum(a), sum(b), 'the same loop');
  assert.deepEqual(ids(stopsOf(loop, '39999')), ids(a), 'a stop it does not have: from the top');
  assert.equal(loop.stops[0][0], '39001', 'the trip itself is never changed');
});
test('what a trip says about itself', async () => {
  const {tripLine, daysLine} = await load();
  assert.equal(tripLine(loop), '3 stops · 116 miles · 2.4 to 2.6 hours');
  assert.equal(tripLine(big), '3 stops · 2,401 miles · 46 to 51 hours');
  assert.equal(daysLine(loop), '');
  assert.equal(daysLine(big), 'About 8 days, at 8 hours a day with 10 minutes at each stop.');
});
test('the stops of a trip are places, in the order of the drive, with a number', async () => {
  assert.deepEqual(
    (await seen()).map(x => [x.county, x.stop.n]),
    [
      ['Adams', 1],
      ['Van Wert', 2],
      ['Delaware', 3],
    ],
  );
  assert.deepEqual(
    (await (await load()).stopsOn(loop, await every(), '39161')).map(x => x.county),
    ['Van Wert', 'Delaware', 'Adams'],
  );
  assert.deepEqual(
    (await load()).stopsOn(loop, await every()).map(x => x.county),
    ['Adams', 'Van Wert', 'Delaware'],
    'no start chosen: the first stop',
  );
  assert.deepEqual(
    (await seen([], '39001', {}, {...loop, stops: loop.stops.slice(0, 2)})).map(x => x.county),
    ['Adams', 'Van Wert'],
    'a county that is not on the trip',
  );
  assert.deepEqual((await load()).stopsOn(loop, []), [], 'before the map has loaded');
});
test('the next stop is the first one not visited yet, and there is none when all are', async () => {
  const {nextOf} = await load();
  const next = async (...a) => nextOf(await seen(...a))?.county;
  assert.equal(await next(), 'Adams');
  assert.equal(await next(['39001']), 'Van Wert');
  assert.equal(await next(['39161']), 'Adams');
  assert.equal(await next(['39001', '39161']), 'Delaware');
  assert.equal(await next(['39001', '39161', '39041']), undefined);
  assert.equal(await next(['39001'], '39041'), 'Delaware', 'from another start');
  assert.equal(nextOf([]), undefined);
});
test("friends' visits count on a trip only when they count toward the goal", async () => {
  const {nextOf, doneLine} = await load();
  const friends = new Map([
    [
      'f-1',
      {
        id: 'f-1',
        name: 'Sam',
        owner: '',
        mergedAt: '',
        visits: {39001: {visitedOn: '2026-01-02', notes: '', photoIds: []}},
      },
    ],
  ]);
  assert.equal(nextOf(await seen([], '39001', {friends})).county, 'Adams');
  const both = await seen([], '39001', {friends, goal: 'all'});
  assert.equal(nextOf(both).county, 'Van Wert');
  assert.equal(doneLine(both), '1 of 3 visited');
});
test('the next stop, in words', async () => {
  const {nextLine} = await load();
  assert.deepEqual(nextLine(await seen()), {
    title: 'Next stop, 1 of 3',
    name: 'Adams County, West Union',
    drive: 'Your first stop',
  });
  assert.deepEqual(nextLine(await seen(['39001'])), {
    title: 'Next stop, 2 of 3',
    name: 'Van Wert County, Van Wert',
    drive: '60 miles from Adams, about 70 minutes',
  });
  assert.equal(nextLine(await seen(['39001', '39161', '39041'])), null);
});
test('the way back is counted, so it is said', async () => {
  const {backLine} = await load();
  assert.equal(
    backLine(await seen(), loop),
    'Then back to Adams County: 25 miles, about 42 minutes.',
  );
  assert.equal(
    backLine(await seen([], '39161'), loop),
    'Then back to Van Wert County: 60 miles, about 70 minutes.',
  );
  assert.equal(backLine([], loop), '');
});
test('the list is in driving order, with numbers and the drive from the stop before', async () => {
  const {rows, counts, empty} = await listed(['39161']);
  assert.deepEqual(
    rows.map(r => [r.number, r.name, r.label]),
    [
      ['1', 'Adams', 'Start'],
      ['2', 'Van Wert', '60 mi · 70 min'],
      ['3', 'Delaware', '30 mi · 41 min'],
    ],
  );
  assert.deepEqual(counts, {all: 3, todo: 2, done: 1});
  assert.equal(empty, '');
  assert.equal(rows[1].note, 'Jan 2, 2026');
});
test('a stop keeps its number on every tab, and the search box is not used', async () => {
  const numbers = async (tab, text = '') =>
    (await listed(['39161'], {tab, text})).rows.map(r => r.number);
  assert.deepEqual(await numbers('todo'), ['1', '3']);
  assert.deepEqual(await numbers('done'), ['2']);
  assert.deepEqual(await numbers('all', 'zzz'), ['1', '2', '3']);
});
test('an empty tab on a trip says why', async () => {
  assert.equal((await listed([], {tab: 'done'})).empty, 'No visits on this trip yet.');
  assert.equal(
    (await listed(['39001', '39161', '39041'], {tab: 'todo'})).empty,
    'Every stop on this trip is visited.',
  );
  assert.equal(
    (await listed([], {tab: 'done', ready: false})).empty,
    'Your visits have not loaded yet.',
  );
});
test('a trip leaves out and leaves alone every other county, draws its loop with the next stop, and says the way back', async () => {
  const {tripSearch, stopsOn} = await load();
  const all = await every(['39001']);
  const stops = stopsOn({...loop, stops: loop.stops.slice(0, 2)}, all, '39161');
  const s = tripSearch(stops, loop);
  const delaware = all.find(p => p.county === 'Delaware');
  assert.deepEqual(all.map(s.includes), [true, false, true]);
  assert.deepEqual(
    [s.label(delaware), s.number(delaware), s.fact(delaware), s.fact(all[0])],
    ['', '', '', ''],
  );
  assert.deepEqual(s.map, {
    circle: null,
    dots: false,
    stops: ['39161', '39001'],
    road: [],
    marks: [],
    next: '39161',
  });
  assert.equal(s.byName, false);
  assert.equal(s.after, 'Then back to Van Wert County: 60 miles, about 70 minutes.');
  assert.equal(
    tripSearch(await seen(['39001', '39161', '39041']), loop).map.next,
    null,
    'none left',
  );
});
test('a saved trip comes back only if it still makes sense', async () => {
  const {cleanTrip} = await rules();
  assert.deepEqual(cleanTrip({id: loop.id, from: '39161'}, trips), {id: loop.id, from: '39161'});
  assert.deepEqual(
    cleanTrip({id: loop.id, from: '39999'}, trips),
    {id: loop.id, from: '39001'},
    'an unknown start: the first stop',
  );
  for (const bad of [
    null,
    undefined,
    5,
    'oh-loop-test',
    {},
    {id: 'oh-loop-gone', from: '39001'},
    {id: 'constructor'},
  ])
    assert.equal(cleanTrip(bad, trips), null);
});
test('whether the same trip is still open, from the same stop', async () => {
  const {sameTrip} = await rules();
  const open = {id: loop.id, from: '39001'};
  assert.equal(sameTrip(open, {what: 'trip', ...open}), true);
  assert.equal(sameTrip(null, null), true);
  for (const other of [null, {...open, from: '39161'}, {...open, id: big.id}]) {
    assert.equal(sameTrip(open, other), false);
    assert.equal(sameTrip(other, open), false);
  }
});
test('the stop closest to you', async () => {
  const {closestStop} = await rules();
  const at = new Map([
    ['39001', [39.9612, -82.9988]],
    ['39041', [40.3, -83.07]],
    ['39161', [41.04, -83.65]],
  ]);
  const all = sites.map(s => ({...s, main: {...s.main, at: at.get(s.id)}}));
  assert.equal(closestStop(loop, all, {lat: 40.3, lng: -83.07}), '39041');
  assert.equal(
    closestStop({...loop, stops: loop.stops.slice(0, 2)}, all, {lat: 40.3, lng: -83.07}),
    '39001',
  );
});
test('the button for several stops says whether it opens the whole trip, the rest or a part', async () => {
  const {severalLine} = await load();
  const says = (stops, end, left, all) =>
    severalLine({stops, end, name: 'Google Maps', href: ''}, left, all);
  // as far as the end, which needs no name of its own here
  assert.equal(says(3, true, 3, 3), 'Whole trip in Google Maps');
  assert.equal(says(2, true, 2, 3), 'Rest of the trip in Google Maps');
  assert.equal(says(1, true, 1, 3), 'Rest of the trip in Google Maps');
  // more than fits in one link
  assert.equal(says(10, false, 13, 14), 'Next 10 stops in Google Maps');
  assert.equal(says(9, false, 10, 10), 'Next 9 stops in Google Maps');
  // a loop has no end, and the way back to its first stop is not in the link
  assert.equal(says(5, false, 5, 14), 'Last 5 stops in Google Maps');
  assert.equal(says(10, false, 10, 10), 'All 10 stops in Google Maps');
});
test('what people are told about a trip', async () => {
  const {aboutLines, DRIVING, noStart} = await load();
  assert.equal(DRIVING, "Driving time only. Traffic, stops and breaks aren't included.");
  const all = aboutLines(loop, [{list: 'courthouse'}]).join(' ');
  for (const [what, words] of Object.entries({
    'the whole loop': /back to your first stop/,
    'getting there': /Getting to the first stop isn't included/,
    'visited stops': /already visited stay/,
    'why hours are a range': /two route services/i,
    'how old it is': /December 2026/,
    'which building': /main courthouse/,
    'the line': /doesn't follow the roads/,
    regions: /ServeOhio/,
    'several stops at once': /picks its own roads/,
  }))
    assert.match(all, words, what);
  assert.deepEqual(['slow', 'none', 'far', 'refused', 'lost'].map(noStart), [
    "The phone didn't answer. Try again, or pick a stop.",
    "This browser can't read your location. Pick a stop instead.",
    "You're a long way from Ohio. Pick a stop to start from instead.",
    "The phone didn't allow it. Check Location Services in the phone's settings, or pick a stop.",
    "The phone couldn't find where you are. Try again outside, or pick a stop.",
  ]);
});

/* ---------- the six trips the app comes with ---------- */
const read = f => JSON.parse(fs.readFileSync(new URL('../../app/public/' + f, import.meta.url)));
test('the six trips: every stop is a real county, once, and the five regions cover all 88', () => {
  const real = read('trips.json');
  const codes = read('counties.json').map(c => c.fips);
  assert.deepEqual(
    real.map(t => [t.id, t.name, t.stops.length]),
    [
      ['oh-loop-all', 'All of Ohio', 88],
      ['oh-loop-central', 'Central Ohio', 14],
      ['oh-loop-northeast', 'Northeast Ohio', 19],
      ['oh-loop-northwest', 'Northwest Ohio', 20],
      ['oh-loop-southeast', 'Southeast Ohio', 18],
      ['oh-loop-southwest', 'Southwest Ohio', 17],
    ],
  );
  for (const t of real) {
    const stops = t.stops.map(s => s[0]);
    assert.equal(new Set(stops).size, stops.length, t.id);
    assert.deepEqual(
      stops.filter(s => !codes.includes(s)),
      [],
      t.id,
    );
  }
  assert.deepEqual(real[0].stops.map(s => s[0]).sort(), codes);
  assert.deepEqual(
    real
      .slice(1)
      .flatMap(t => t.stops.map(s => s[0]))
      .sort(),
    codes,
    'each county is in one region',
  );
});
test('the six trips: the drives between stops add up to the hours that are shown', () => {
  for (const {
    id,
    hours: [low, high],
    days,
    stops,
  } of read('trips.json')) {
    const total = stops.reduce((t, s) => t + s[2], 0) / 60;
    assert.ok(
      Math.abs(total - high) < 0.6,
      `${id}: ${total.toFixed(1)} hours, but it says ${high}`,
    );
    assert.ok(low < high && low > high * 0.85, id);
    assert.equal(!!days, high > 16, 'days are said only for a long one');
  }
});
test('the six trips: no drive is shorter than a straight line, or strangely slow or fast', async () => {
  const {milesBetween} = await import('../../app/places/distance.ts');
  const at = new Map(read('courthouses.json').map(s => [s.fips, s.main.at]));
  for (const {id, stops} of read('trips.json'))
    stops.forEach(([a, miles, minutes], i) => {
      const b = stops[(i + 1) % stops.length][0];
      const line = milesBetween(...at.get(a), ...at.get(b));
      assert.ok(
        miles >= line - 0.3 && miles < line * 2,
        `${id}: ${a} to ${b}, ${miles} miles, ${line.toFixed(1)} in a straight line`,
      );
      const mph = (miles / minutes) * 60;
      assert.ok(mph > 25 && mph < 62, `${id}: ${a} to ${b} at ${mph.toFixed(0)} mph`);
    });
});
