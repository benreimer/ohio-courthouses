// The steps of finding a custom trip: the road, the courthouses along it, and the drive through
// those. With a pretend route service, and no screen.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placesOf} from '../../app/places.ts';
import {findTrip} from '../../app/findTrip.ts';

const town = (name, lat, lng = -83) => ({lat, lng, town: name, spot: false});
const [south, north] = [town('South', 40), town('North', 41)];
const line = [
  [40, -83],
  [41, -83],
];
const county = (fips, name, at) => ({fips, county: name, seat: name, main: {at}});
const counties = [
  county('39001', 'Adams', [40.5, -83]),
  county('39003', 'Allen', [40.2, -83.05]),
  county('39005', 'Ashland', [40.7, -80.6]), // far off the road
];
const ROUTE = {from: south, to: north, miles: 10, unseen: false, road: null};
// what findTrip needs of the shared data
function app(route = {}, more = {}) {
  let now = {
    counties,
    visits: new Map(),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
    showing: {what: 'route'},
    custom: null,
    route: {...ROUTE, ...route},
    ...more,
  };
  return {
    get: () => now,
    set: part => (now = {...now, ...part}),
    foundRoad({to}, {line, miles, minutes}) {
      if (to.lat !== now.route.to.lat) return; // as state.ts does
      now = {...now, route: {...now.route, road: {line, miles, minutes}}};
    },
  };
}
// Answers with a straight road, and keeps what it was asked. order: how the best one runs, or as
// the places were given
function service(answers = [], order) {
  const asked = [];
  const reply = kind => async places => {
    asked.push([kind, ...places.map(p => p.lat)]);
    const answer = answers.shift();
    if (typeof answer === 'function') answer();
    else if (answer) return answer;
    const legs = places.slice(1).map((_, i) => [20 + i, 30 + i]);
    return {line, miles: 70, minutes: 90, legs, order: order ?? places.map((_, i) => i)};
  };
  return {asked, ask: {findRoad: reply('road'), findTour: reply('tour')}};
}

test('it asks for the road, and then for the best drive through the courthouses along it', async () => {
  const s = app();
  const {ask, asked} = service();
  const trip = await findTrip(s, ask);
  assert.deepEqual(asked, [
    ['road', 40, 41],
    ['tour', 40, 40.2, 40.5, 41],
  ]);
  assert.equal(trip.name, 'South to North');
  assert.deepEqual(trip.way.first, [20, 30]);
  assert.deepEqual(trip.stops, [
    ['39003', 21, 31],
    ['39001', 22, 32],
  ]);
  assert.deepEqual(s.get().route.road, {line, miles: 70, minutes: 90}, 'the road is kept');
});
test('the stops are in the order that the service found best, each with the drive after it', async () => {
  const {ask} = service([], [0, 2, 1, 3]);
  const trip = await findTrip(app(), ask);
  assert.deepEqual(trip.stops, [
    ['39001', 21, 31],
    ['39003', 22, 32],
  ]);
});
test('a road that is known already is not asked for again', async () => {
  const s = app({road: {line, miles: 70, minutes: 90}});
  const {ask, asked} = service();
  assert.equal((await findTrip(s, ask)).stops.length, 2);
  assert.equal(asked.length, 1);
});
test('if nothing has changed since the last one was made, it is that one, and nothing is asked', async () => {
  const s = app();
  const {ask, asked} = service([], [0, 2, 1, 3]);
  const trip = await findTrip(s, ask);
  s.set({custom: trip});
  assert.equal(await findTrip(s, ask), trip);
  assert.equal(asked.length, 2);
  // 1 mile leaves one of the two out
  s.set({route: {...s.get().route, miles: 1}});
  assert.equal((await findTrip(s, service().ask)).stops.length, 1);
  s.set({route: {...s.get().route, miles: 10, to: town('Elsewhere', 41.01)}});
  assert.notEqual(await findTrip(s, ask), trip, 'the same stops, but another end');
});
test('one from before the app was closed is made again, because its order may be an old one', async () => {
  const s = app();
  const {ask, asked} = service();
  const trip = await findTrip(s, ask);
  s.set({custom: structuredClone(trip)});
  await findTrip(s, ask);
  assert.equal(asked.length, 3);
});
test('without a courthouse close enough there is no trip, and the road is kept for a longer distance', async () => {
  const s = app({unseen: true});
  s.set({
    visits: new Map(['39001', '39003'].map(id => [id, {visitedOn: '2026-01-05', photoIds: []}])),
  });
  assert.equal(placesOf(s.get()).filter(p => p.been).length, 2);
  const {ask, asked} = service();
  assert.equal(await findTrip(s, ask), '');
  assert.equal(asked.length, 1);
  assert.ok(s.get().route.road);
});
test('it says why there is no road, or no drive', async () => {
  assert.equal(await findTrip(app(), service(['offline']).ask), 'offline');
  const s = app();
  assert.equal(await findTrip(s, service([null, 'busy']).ask), 'busy');
  assert.ok(s.get().route.road, 'the first answer still counts');
  assert.equal(await findTrip(app({to: null}), service(['offline']).ask), '', 'nothing to ask');
});
test('an answer is dropped once the route has changed or something else is on the screen', async () => {
  for (const change of [
    s => s.set({route: {...s.get().route, miles: 20}}),
    s => s.set({route: {...s.get().route, unseen: true}}),
    s => s.set({showing: {what: 'ohio'}}),
    s => s.set({showing: {what: 'route'}}), // gone and back again
  ])
    for (const when of [0, 1]) {
      const s = app();
      const answers = [null, null];
      answers[when] = () => change(s);
      const {ask, asked} = service(answers);
      assert.equal(await findTrip(s, ask), '', `${change}, at question ${when + 1}`);
      assert.equal(asked.length, when + 1, 'and nothing more is asked');
      assert.ok(s.get().route.road, 'the road is still the road');
    }
  const s = app();
  const {ask} = service([() => s.set({route: {...ROUTE, to: town('Elsewhere', 40.9)}})]);
  assert.equal(await findTrip(s, ask), '');
  assert.equal(s.get().route.road, null, 'a road to somewhere else is of no use');
});
