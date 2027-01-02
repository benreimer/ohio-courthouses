// Working out a saved trip again: the same stops, in the best order, with the drive as it is now.
// With a pretend route finder, and no screen.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {redoTrip} from '../../app/trips/redoTrip.ts';

const town = (name, lat) => ({lat, lng: -83, town: name, spot: false});
const [south, north] = [town('South', 40), town('North', 41)];
const place = (id, name, at) => ({
  id,
  on: ['courthouse'],
  in: id,
  county: name,
  town: name,
  main: {at},
});
const sites = [
  place('39003', 'Allen', [40.2, -83.05]),
  place('39001', 'Adams', [40.5, -83]),
  place('39005', 'Ashland', [40.7, -80.6]),
];
const ID = 't-0123456789ab';
const line = [
  [40, -83],
  [41, -83],
];
const TRIP = {
  id: ID,
  name: 'To the lake',
  from: '39001',
  savedAt: '2026-01-05T12:00:00.000Z',
  updatedAt: '2026-01-05T12:00:00.000Z',
  already: ['39003'],
  // there, back again, and there once more
  stops: [
    ['39001', 25, 35],
    ['39003', 60, 80],
  ],
  way: {from: south, to: north, first: [40, 50], line},
};
function app(trip = TRIP) {
  let now = {
    sites,
    list: 'courthouse',
    visits: new Map([['39001', {visitedOn: '2026-01-06', photoIds: []}]]),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
    showing: {what: 'trip', id: ID, from: '39001'},
    savedTrips: new Map([[ID, trip]]),
  };
  const kept = [];
  return {
    kept,
    get: () => now,
    set: part => (now = {...now, ...part}),
    async driveTrip(id, drive) {
      kept.push([id, drive]);
      return now.full ? {ok: false, why: 'full'} : {ok: true};
    },
  };
}
const route = {
  stops: [
    {id: '39003', miles: 15, minutes: 20},
    {id: '39001', miles: 25, minutes: 35},
  ],
  last: [40.2, 50],
  line: [...line, [41, -83.1]],
};
function finder(reply = {ok: true}, during = () => {}) {
  const asked = [];
  return {
    asked,
    async find(request, asking) {
      asked.push(request);
      during();
      if (!asking.wanted()) return {ok: false, why: 'dropped'};
      return reply.ok ? {ok: true, routes: [{...route, ...reply.route, request}]} : reply;
    },
  };
}

test('it asks for the same ends and the same stops, visited or not, and keeps what comes back', async () => {
  const s = app();
  const f = finder();
  assert.equal(
    await redoTrip(s, f, ID),
    'Recalculated: 80 miles, about 1 h 45 min. It was 125 miles, about 2 h 45 min.',
  );
  const [{from, to, among, choose}] = f.asked;
  assert.deepEqual([from, to, choose], [south, north, {by: 'all'}]);
  assert.deepEqual(
    among.map(p => p.id),
    ['39001', '39003'],
    'in the order it has now, and without Ashland, which is not on it',
  );
  assert.deepEqual(s.kept, [
    [
      ID,
      {
        stops: [
          ['39003', 25, 35],
          ['39001', 40.2, 50],
        ],
        way: {from: south, to: north, first: [15, 20], line: route.line},
      },
    ],
  ]);
});
test('it has all the stops of a mixed trip, also the ones that are switched off on the map', async () => {
  const s = app({...TRIP, stops: [...TRIP.stops, ['oh-a', 5, 6]]});
  const named = s => ({...s, main: {...s.main, name: s.id}});
  const site = {...sites[0], id: 'oh-a', on: ['presidential']};
  s.set({sites: [...sites, site].map(named), list: 'everything', off: ['presidential']});
  const f = finder();
  await redoTrip(s, f, ID);
  assert.deepEqual(
    f.asked[0].among.map(p => p.id),
    ['39001', '39003', 'oh-a'],
  );
});
test('if it is the best one already it says so, and nothing is kept', async () => {
  const best = {
    ...TRIP,
    stops: [
      ['39003', 25, 35],
      ['39001', 40.2, 50],
    ],
    way: {...TRIP.way, first: [15, 20], line: route.line},
  };
  const s = app(best);
  const said = 'This is still the best order: 80 miles, about 1 h 45 min.';
  assert.equal(await redoTrip(s, finder(), ID), said);
  assert.deepEqual(s.kept, []);
  // the way it is drawn can be better, such as after a backup, which leaves the ends of it out
  const cut = app({...best, way: {...best.way, line}});
  assert.equal(await redoTrip(cut, finder(), ID), said);
  assert.equal(cut.kept.length, 1);
});
test('it says why it could not, and leaves the trip alone', async () => {
  const s = app();
  assert.match(await redoTrip(s, finder({ok: false, why: 'offline'}), ID), /^Couldn't reach/);
  assert.deepEqual(s.kept, []);
  s.set({full: true});
  assert.equal(await redoTrip(s, finder(), ID), "That didn't save: the phone is out of storage.");
});
test('an answer is dropped without a word once the trip is closed or removed', async () => {
  for (const change of [{showing: {what: 'trips'}}, {savedTrips: new Map()}]) {
    const s = app();
    const f = finder({ok: true}, () => s.set(change));
    assert.equal(await redoTrip(s, f, ID), '');
    assert.deepEqual(s.kept, []);
  }
  // a new name is no reason to drop it
  const s = app();
  const renamed = () => s.set({savedTrips: new Map([[ID, {...TRIP, name: 'Another'}]])});
  assert.match(await redoTrip(s, finder({ok: true}, renamed), ID), /^Recalculated/);
});
test('a loop has no start and end to ask for, so nothing is asked', async () => {
  const {way, ...rest} = TRIP;
  assert.ok(way);
  const f = finder();
  assert.equal(await redoTrip(app({...rest, hours: [3, 4]}), f, ID), '');
  assert.equal(await redoTrip(app(), f, 't-ba9876543210'), '');
  assert.deepEqual(f.asked, []);
});
