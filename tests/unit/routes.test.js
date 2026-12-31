// Custom trips: a road from one place to another, the courthouses near it, and the trip that comes
// from them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {by, counties, north, visit} from './made-up.js';
const load = () => import('../../app/routes.ts');
const view = () => import('../../app/routeView.ts');
const trip = () => import('../../app/tripView.ts');

const START = [40, -83];
const up = (miles, east = 0) => {
  const [lat, lng] = north(START, miles);
  return [lat, lng + east / (69.17 * Math.cos((lat * Math.PI) / 180))];
};
const end = (at, town, spot = false) => ({lat: at[0], lng: at[1], town, spot});
const columbus = end(START, 'Columbus');
const cleveland = end(up(100), 'Cleveland');
// straight north for 100 miles, which takes 120 by road
const road = {line: [START, up(40), up(100)], miles: 120, minutes: 150};
const route = {from: columbus, to: cleveland, miles: 10, unseen: false, road};
// Adams is 2 miles off at mile 30, Delaware 9 off at mile 80, and Van Wert is 40 off
const placed = async (visits = []) =>
  (await import('../../app/places.ts')).placesOf({
    counties: counties.map((c, i) => ({
      ...c,
      main: {...c.main, at: [up(80, -9), up(30, 2), up(50, 40)][[1, 0, 2][i]]},
    })),
    visits: new Map(visits.map(id => [id, visit('2026-01-02')])),
    friends: new Map(),
    goal: 'mine',
  });
const near = (a, b, by, why) => assert.ok(Math.abs(a - b) <= by, `${why ?? ''} ${a}, not ${b}`);

test('the courthouses near the road, in the order you pass them', async () => {
  const {onTheWay} = await load();
  const got = onTheWay(route, await placed());
  assert.deepEqual(
    got.map(p => p.county),
    ['Adams', 'Delaware'],
  );
  near(got[0].off, 2, 0.05);
  near(got[1].off, 9, 0.1);
  near(got[0].mile, 36, 0.2, 'along the road, which is longer than the line');
  near(got[1].mile, 96, 0.3);
});
test('the distance decides how many there are, and visited ones can be left out', async () => {
  const {onTheWay} = await load();
  const names = async (change, visits) =>
    onTheWay({...route, ...change}, await placed(visits)).map(p => p.county);
  assert.deepEqual(await names({miles: 5}), ['Adams']);
  assert.deepEqual(await names({miles: 1}), []);
  assert.deepEqual(await names({miles: 45}), ['Adams', 'Van Wert', 'Delaware']);
  assert.deepEqual(await names({}, ['39001']), ['Adams', 'Delaware']);
  assert.deepEqual(await names({unseen: true}, ['39001']), ['Delaware']);
  assert.deepEqual(await names({road: null}), [], 'no road yet');
});
test('a courthouse past either end counts from that end, and not from the road made longer', async () => {
  const {alongRoad} = await load();
  const before = alongRoad(road, up(-5));
  near(before.off, 5, 0.05);
  assert.equal(before.mile, 0);
  const after = alongRoad(road, up(107));
  near(after.off, 7, 0.05);
  near(after.mile, 120, 0.01);
});
test('a road is kept with far fewer points, and is never far from where it was', async () => {
  const {thinned, alongRoad} = await load();
  // a winding road with a corner in it
  const line = Array.from({length: 3000}, (_, i) =>
    up(i < 2000 ? i / 20 : 100, (i < 2000 ? 0 : (i - 2000) / 20) + Math.sin(i / 40) * 1.5),
  );
  const thin = thinned(line);
  assert.ok(thin.length < line.length / 8, `${thin.length} points`);
  assert.deepEqual(
    [thin[0], thin.at(-1)],
    [line[0], line.at(-1)].map(p => p.map(n => +n.toFixed(4))),
  );
  const off = Math.max(...line.map(at => alongRoad({line: thin, miles: 1}, at).off));
  assert.ok(off < 0.15, `${off} miles`);
  assert.deepEqual(thinned([START, START]), [START, START], 'two points stay two');
  assert.equal(thinned(line.slice(0, 1)).length, 1);
});
test('the trip that comes from it runs one way, with the real drive between the stops', async () => {
  const {customTrip, onTheWay, CUSTOM} = await load();
  const stops = onTheWay(route, await placed());
  const drive = {
    line: [START, up(100)],
    miles: 140,
    minutes: 200,
    legs: [
      [35.2, 50],
      [70.4, 100],
      [34.4, 50],
    ],
  };
  const made = customTrip(route, stops, drive, 'To the lake');
  assert.deepEqual(made, {
    id: CUSTOM,
    name: 'To the lake',
    stops: [
      ['39001', 70.4, 100],
      ['39041', 34.4, 50],
    ],
    way: {from: columbus, to: cleveland, first: [35.2, 50], line: drive.line},
  });
  const {stopsOf} = await import('../../app/trips.ts');
  assert.deepEqual(stopsOf(made), [
    {id: '39001', n: 1, miles: 35.2, minutes: 50},
    {id: '39041', n: 2, miles: 70.4, minutes: 100},
  ]);
  assert.deepEqual(stopsOf(made, '39041'), stopsOf(made), 'it can only start where it starts');
});
test('a place to start from or go to: a town, or the town closest to a spot', async () => {
  const {spotEnd, townEnd} = await load();
  const {endName} = await view();
  const towns = [
    ['Columbus', 40, -83],
    ['Lima', 40.7, -84.1],
  ];
  const [lat, lng] = up(3);
  assert.deepEqual(spotEnd(towns, {lat, lng}), {lat, lng, town: 'Columbus', spot: true});
  assert.deepEqual(townEnd(towns[1]), {lat: 40.7, lng: -84.1, town: 'Lima', spot: false});
  assert.equal(endName(townEnd(towns[1])), 'Lima');
  assert.equal(endName(spotEnd(towns, {lat, lng})), 'Near Columbus');
  assert.equal(endName(spotEnd([], {lat, lng})), 'Your spot', 'the towns did not load');
  const [far, west] = up(40);
  assert.equal(spotEnd(towns, {lat: far, lng: west}).town, '', 'no town is close enough to name');
});
test('what the phone kept comes back only where it makes sense', async () => {
  const {cleanRoute, cleanWay, FIRST_ROUTE} = await load();
  assert.deepEqual(cleanRoute(route), route);
  assert.deepEqual(cleanRoute({}), FIRST_ROUTE);
  for (const odd of [null, 5, 'x']) assert.equal(cleanRoute(odd), null);
  assert.deepEqual(
    cleanRoute({...route, from: {lat: 10, lng: 10, town: 'Far'}}),
    {...route, from: null, road: null},
    'an end that is gone takes the road with it',
  );
  assert.equal(cleanRoute({...route, miles: 900}).miles, 10);
  assert.equal(cleanRoute({...route, unseen: 'yes'}).unseen, false);
  for (const line of [undefined, [], [START], [START, ['a', 1]], [START, [10]], [START, null]])
    assert.equal(cleanRoute({...route, road: {...road, line}}).road, null);
  assert.equal(cleanRoute({...route, road: {...road, miles: -1}}).road, null);
  const way = {from: columbus, to: cleveland, first: [1, 2], line: road.line};
  assert.deepEqual(cleanWay(way), way);
  for (const bad of [null, {...way, first: [1]}, {...way, to: null}, {...way, line: [START]}])
    assert.equal(cleanWay(bad), null);
});
test('the search for it: what the list says, and what the map draws', async () => {
  const {routeSearch} = await view();
  const all = await placed(['39001']);
  const s = routeSearch(route, all);
  const [adams, delaware, vanWert] = ['Adams', 'Delaware', 'Van Wert'].map(n =>
    all.find(p => p.county === n),
  );
  assert.deepEqual([adams, delaware, vanWert].map(s.includes), [true, true, false]);
  assert.ok(s.order(adams, delaware) < 0);
  assert.equal(s.label(adams), 'Mile 36 · 2 mi off');
  assert.equal(s.fact(adams), '2 miles off the road, at mile 36.');
  assert.deepEqual([s.label(vanWert), s.fact(vanWert), s.number(adams)], ['', '', '']);
  assert.deepEqual(s.map, {
    circle: null,
    stops: [],
    dots: true,
    road: road.line,
    marks: [
      {mark: 'A', at: START},
      {mark: 'B', at: up(100)},
    ],
    next: null,
  });
  assert.equal(s.byName, false);
  const at = up(30);
  const close = routeSearch(route, [{...adams, at}]);
  assert.equal(close.label(adams), 'Mile 36 · on the way');
  assert.equal(close.fact(adams), 'On the way, at mile 36.');
});
test('until there is a road, nothing is left out, and the ends are marked', async () => {
  const {routeSearch} = await view();
  const all = await placed();
  const s = routeSearch({...route, from: null, road: null}, all);
  assert.deepEqual(all.map(s.includes), [true, true, true]);
  assert.equal(s.byName, true);
  assert.deepEqual(s.map.marks, [{mark: 'B', at: up(100)}]);
  assert.deepEqual(s.map.road, []);
});
test('what is found, in words', async () => {
  const {foundOnRoute, roadLine} = await view();
  const say = async (change, visits, ready = true) =>
    foundOnRoute({...route, ...change}, await placed(visits), ready);
  assert.equal(await say({}), '2 courthouses within 10 miles of this road, none visited yet.');
  assert.equal(
    await say({}, ['39001']),
    '2 courthouses within 10 miles of this road, 1 not visited.',
  );
  assert.equal(
    await say({}, ['39001', '39041']),
    '2 courthouses within 10 miles of this road, all visited.',
  );
  assert.equal(await say({}, [], false), '2 courthouses within 10 miles of this road.');
  assert.equal(
    await say({unseen: true}, ['39001']),
    '1 courthouse within 10 miles of this road that you have left to visit.',
  );
  assert.equal(
    await say({unseen: true}, ['39001', '39041']),
    'You have visited every courthouse within 10 miles of this road.',
  );
  assert.equal(
    await say({miles: 1}),
    'No courthouses within 1 mile of this road. Try a longer distance.',
  );
  assert.equal(
    await say({miles: 1, unseen: true}),
    'No courthouses within 1 mile of this road. Try a longer distance.',
  );
  assert.equal(await say({road: null}), '');
  assert.equal(roadLine(road), '120 miles, 2 h 30 min without stopping.');
  assert.equal(roadLine({...road, miles: 0.6, minutes: 3}), '1 mile, 3 min without stopping.');
});
test('why there is no road, and what to do', async () => {
  const {noRoad} = await view();
  assert.deepEqual(['offline', 'slow', 'busy', 'none'].map(noRoad), [
    "Couldn't reach the route service. Make sure you have a signal, then try again.",
    "The route service didn't answer. Try again in a minute.",
    'The route service is busy or has a problem. Try again in a minute.',
    "The route service didn't find a road between those places. Try others close by.",
  ]);
});
test('what is still missing before it can look', async () => {
  const {missing} = await view();
  assert.equal(
    missing({...route, from: null, to: null}),
    "Choose where you start and where you're going.",
  );
  assert.equal(missing({...route, from: null}), 'Choose where you start.');
  assert.equal(missing({...route, to: null}), "Choose where you're going.");
  assert.equal(
    missing({...route, to: end(up(0.4), 'Columbus', true)}),
    'Those two places are the same. Choose another one.',
  );
  assert.equal(missing(route), '');
});

/* ---------- the trip, once it is open ---------- */
const oneWay = async () => {
  const {customTrip, onTheWay} = await load();
  return customTrip(
    route,
    onTheWay(route, await placed()),
    {
      line: [START, up(100)],
      miles: 140,
      minutes: 200,
      legs: [
        [35.2, 50],
        [70.4, 100],
        [34.4, 50],
      ],
    },
    'Columbus to Cleveland',
  );
};
test('a trip that runs one way says so everywhere', async () => {
  const {tripLine, stopsOn, nextLine, backLine, aboutLines, ABOUT} = await trip();
  const t = await oneWay();
  assert.equal(tripLine(t), '2 stops · 140 miles · about 3 h 20 min');
  const stops = stopsOn(t, await placed());
  assert.deepEqual(nextLine(stops, t.way), {
    title: 'Next stop, 1 of 2',
    county: 'Adams',
    name: 'Adams County, West Union',
    drive: '35 miles from Columbus, about 50 minutes',
  });
  assert.equal(
    nextLine(stopsOn(t, await placed(['39001'])), t.way).drive,
    '70 miles from Adams, about 100 minutes',
  );
  assert.equal(backLine(stops, t), 'Then on to Cleveland: 34 miles, about 50 minutes.');
  const last = [...t.stops.slice(0, 1), ['39041', 0.4, 1]];
  assert.equal(
    backLine(stops, {...t, stops: last}),
    'Then on to Cleveland: less than a mile, about 1 minute.',
    'a courthouse right beside the end',
  );
  const beside = {...t, way: {...t.way, first: [1.2, 3]}};
  assert.equal(
    nextLine(stopsOn(beside, await placed()), beside.way).drive,
    '1 mile from Columbus, about 3 minutes',
  );
  const about = aboutLines(t).join(' ');
  assert.doesNotMatch(about, /loop|two route services|December 2026|ServeOhio/);
  assert.match(about, /main courthouse/);
  assert.match(about, /follows the roads/);
  assert.deepEqual(aboutLines({...t, way: undefined}), ABOUT);
});
test('a start or an end that is only a spot is never taken for the town beside it', async () => {
  const {backLine, nextLine, stopsOn} = await trip();
  const {tripName} = await view();
  const t = await oneWay();
  const spot = {...columbus, spot: true};
  const way = {...t.way, from: spot, to: {...cleveland, spot: true}};
  const stops = stopsOn(t, await placed());
  assert.equal(nextLine(stops, way).drive, '35 miles from your start, about 50 minutes');
  assert.equal(
    backLine(stops, {...t, way}),
    "Then on to where you're going: 34 miles, about 50 minutes.",
  );
  assert.equal(tripName(way), 'Columbus to Cleveland', 'close enough for a name');
  assert.equal(tripName({from: {...spot, town: ''}, to: cleveland}), 'Your spot to Cleveland');
  assert.equal(tripName({from: columbus, to: {...spot, town: ''}}), 'Columbus to your spot');
  const kentucky = {...cleveland, town: 'Ashland, KY'};
  assert.equal(tripName({from: columbus, to: kentucky}), 'Columbus to Ashland, KY', 'not Ohio');
});
test('what a question was about: the road goes by the two ends, and the trip by everything', async () => {
  const {stillAsked} = await load();
  const before = {...route, road: null};
  assert.equal(stillAsked(before, {...before, miles: 20}), true);
  assert.equal(stillAsked(before, {...before, to: columbus}), false);
  assert.equal(stillAsked(before, route), false, 'it has been answered');
  assert.equal(stillAsked(route, route), true);
  assert.equal(stillAsked(route, {...route, miles: 20}), false);
});
test('on the map it follows the road, with its ends marked, and does not lead back', async () => {
  const {tripSearch, stopsOn} = await trip();
  const t = await oneWay();
  const all = await placed(['39001']);
  const s = tripSearch(stopsOn(t, all), t);
  assert.deepEqual(s.map, {
    circle: null,
    stops: ['39001', '39041'],
    dots: false,
    road: t.way.line,
    marks: [
      {mark: 'A', at: START},
      {mark: 'B', at: up(100)},
    ],
    next: '39041',
  });
  assert.equal(s.label(all.find(p => p.county === 'Adams')), '35 mi · 50 min', 'from the start');
  assert.equal(s.after, 'Then on to Cleveland: 34 miles, about 50 minutes.');
});
test('it can be saved, and comes back from the phone with its road', async () => {
  const {newSavedTrip, cleanSavedTrips} = await import('../../app/savedTrips.ts');
  const own = newSavedTrip({trip: await oneWay(), from: '39001', name: 'To the lake', places: []});
  const back = cleanSavedTrips([JSON.parse(JSON.stringify(own))], by).get(own.id);
  assert.deepEqual(back, own);
  assert.equal(
    cleanSavedTrips([{...own, way: {...own.way, first: null}}], by).size,
    0,
    'half a road is no road, and it is no loop either',
  );
});
test('the name that is offered fits, however long the towns are', async () => {
  const {suggestName} = await import('../../app/savedTripsView.ts');
  const now = new Date('2026-01-05T12:00:00');
  const give = (name, ...taken) =>
    suggestName(
      {name},
      taken.map(name => ({name})),
      now,
    );
  assert.equal(give('Lima to Akron'), 'Lima to Akron, January 2026');
  assert.equal(give('Washington Court House to Akron'), 'Washington Court House to Akron');
  assert.equal(
    give('Washington Court House to Akron', 'Washington Court House to Akron'),
    'Washington Court House to Akron (2)',
  );
  const long = 'Washington Court House to North College Hill';
  assert.equal(give(long).length, 40);
  assert.ok(give(long, give(long)).length <= 40);
  assert.notEqual(give(long, give(long)), give(long));
});
