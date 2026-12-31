// From the form to the trip: what is asked of the route finder, and what becomes of its answer
// when the form has changed since. With a pretend finder, and no screen.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {findTrip} from '../../app/findTrip.ts';

const town = (name, lat, lng = -83) => ({lat, lng, town: name, spot: false});
const [south, north] = [town('South', 40), town('North', 41)];
const line = [
  [40, -83],
  [41, -83],
];
const road = {line, miles: 70, minutes: 90};
const county = (fips, name, at) => ({fips, county: name, seat: name, main: {at}});
const counties = [
  county('39001', 'Adams', [40.5, -83]),
  county('39003', 'Allen', [40.2, -83.05]),
  county('39005', 'Ashland', [40.7, -80.6]),
];
const FORM = {from: south, to: north, miles: 10, unseen: false, road: null};
// what findTrip needs of the shared data
function app(route = {}, more = {}) {
  let now = {
    counties,
    visits: new Map(),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
    showing: {what: 'route'},
    route: {...FORM, ...route},
    ...more,
  };
  return {
    get: () => now,
    set: part => (now = {...now, ...part}),
    foundRoad({to}, found) {
      if (to.lat !== now.route.to.lat) return; // as state.ts does
      now = {...now, route: {...now.route, road: found}};
    },
  };
}
const answer = request => ({
  ok: true,
  route: {
    request,
    stops: [{id: '39003', miles: 20, minutes: 30}],
    last: [21, 31],
    miles: 41,
    minutes: 61,
    straight: road,
    line,
  },
});
// during: what happens while it looks
function finder(during = () => {}, reply = answer) {
  const asked = [];
  return {
    asked,
    async find(request, asking) {
      asked.push({request, straight: asking.straight});
      asking.onStraight(road);
      during();
      return asking.wanted() ? reply(request) : {ok: false, why: 'dropped'};
    },
  };
}
const names = ({request}) => request.among.map(p => p.county);

test('the form becomes a request, and the route becomes a trip with a name', async () => {
  const s = app({miles: 25});
  const f = finder();
  const {ok, trip} = await findTrip(s, f);
  assert.equal(ok, true);
  const [{request, straight}] = f.asked;
  assert.deepEqual([request.from, request.to], [south, north]);
  assert.deepEqual(request.choose, {by: 'road', miles: 25});
  assert.deepEqual(names(f.asked[0]), ['Adams', 'Allen', 'Ashland']);
  assert.equal(straight, null);
  assert.equal(trip.name, 'South to North');
  assert.deepEqual(trip.stops, [['39003', 21, 31]]);
  assert.deepEqual(trip.way.first, [20, 30]);
  assert.deepEqual(s.get().route.road, road, 'the road is kept');
});
test('a road the form has already goes along', async () => {
  const f = finder();
  await findTrip(app({road}), f);
  assert.equal(f.asked[0].straight, road);
});
test('visited ones are left out if the form says so, also a friend’s if those count', async () => {
  const visit = {visitedOn: '2026-01-05', photoIds: []};
  const sam = {name: 'Sam', color: 'gold', visits: {39005: {visitedOn: '2026-01-06'}}};
  const more = {visits: new Map([['39001', visit]]), friends: new Map([['f-1', sam]])};
  const asks = async (route, also) => {
    const f = finder();
    await findTrip(app(route, {...more, ...also}), f);
    return names(f.asked[0]);
  };
  assert.deepEqual(await asks({}), ['Adams', 'Allen', 'Ashland']);
  assert.deepEqual(await asks({unseen: true}), ['Allen', 'Ashland']);
  assert.deepEqual(await asks({unseen: true}, {goal: 'all'}), ['Allen']);
});
test('it passes on why there is no route, and asks nothing before both ends are there', async () => {
  for (const why of ['offline', 'nothing close'])
    assert.deepEqual(
      await findTrip(
        app(),
        finder(undefined, () => ({ok: false, why})),
      ),
      {ok: false, why},
    );
  const f = finder();
  assert.deepEqual(await findTrip(app({to: null}), f), {ok: false, why: 'incomplete'});
  assert.deepEqual(f.asked, []);
});
test('an answer is dropped once the form has changed or something else is on the screen', async () => {
  for (const change of [
    s => s.set({route: {...s.get().route, miles: 20}}),
    s => s.set({route: {...s.get().route, unseen: true}}),
    s => s.set({showing: {what: 'ohio'}}),
    s => s.set({showing: {what: 'route'}}), // gone and back again
  ]) {
    const s = app();
    assert.deepEqual(
      await findTrip(
        s,
        finder(() => change(s)),
      ),
      {ok: false, why: 'dropped'},
      String(change),
    );
    assert.ok(s.get().route.road, 'the road is still the road');
  }
  const s = app();
  const elsewhere = () => s.set({route: {...FORM, to: town('Elsewhere', 40.9)}});
  assert.equal((await findTrip(s, finder(elsewhere))).why, 'dropped');
  assert.equal(s.get().route.road, null, 'a road to somewhere else is of no use');
});
