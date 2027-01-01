// The places to visit are a list of their own, apart from the counties on the map. Every one that
// comes with the app is a courthouse. The made-up house in here isn't, and has to work all the
// same.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FORMAT} from '../../app/backupKinds.ts';
import {cleanVisits} from '../../app/visits.ts';
import {closestStop, readTrip} from '../../app/trips.ts';
import {countyItems, placeItems} from '../../app/mapItems.ts';
import {EVERYWHERE} from '../../app/search.ts';
import {listView, WHOLE_LIST} from '../../app/listView.ts';
import {placesOf, totals} from '../../app/places.ts';
import {adams, counties, delaware, north, sites, visit} from './made-up.js';
const load = () => import('../../app/sites.ts');
const read = f => JSON.parse(fs.readFileSync(new URL('../../app/' + f, import.meta.url)));

const house = {
  id: 'oh-test-house',
  in: '39001',
  county: 'Adams',
  town: 'Manchester',
  main: {
    name: 'Test House',
    street: '3 River St',
    city: 'Manchester',
    zip: '45144',
    at: north([40, -83], 40),
  },
};
const all = [...sites, house];
const by = new Map(all.map(s => [s.id, s]));
const seen = (ids, friends = []) =>
  placesOf({
    sites: all,
    visits: new Map(ids.map(id => [id, visit('2026-01-02')])),
    friends: new Map(friends),
    showFriend: '',
    goal: 'mine',
  });

test('each county has one courthouse, which goes by the code of the county and comes in the same order', async () => {
  const {courthousesOf} = await load();
  const [areas, buildings] = ['counties.json', 'courthouses.json'].map(read);
  const made = courthousesOf(areas, buildings);
  assert.deepEqual(
    made.map(s => [s.id, s.in, s.county, s.town]),
    areas.map(c => [c.fips, c.fips, c.county, c.seat]),
  );
  for (const {id, main, also} of made) {
    const row = buildings.find(b => b.fips === id);
    assert.deepEqual([main, also], [row.main, row.also], id);
  }
  assert.equal(made.filter(s => s.also).length, 13);
  assert.equal(areas.filter(c => c.main).length, 0, 'the counties are left as they were');
});
test('a place that is not a courthouse needs a new backup format, because format 3 cannot say it', async () => {
  const {courthousesOf} = await load();
  assert.equal(FORMAT, 3);
  const made = courthousesOf(read('counties.json'), read('courthouses.json'));
  assert.deepEqual(
    made.filter(s => s.id !== s.in),
    [],
  );
});
test('a visit belongs to its place, and never colors the county', () => {
  const places = seen([house.id]);
  assert.deepEqual(
    places.map(p => [p.id, !!p.visit]),
    [
      ['39001', false],
      ['39041', false],
      ['39161', false],
      [house.id, true],
    ],
  );
  const areas = counties.map(c => ({id: c.fips, name: c.county}));
  const color = list => countyItems(areas, list, EVERYWHERE).map(c => c.who.you);
  assert.deepEqual(color(places), [false, false, false]);
  assert.deepEqual(color(seen([adams.id])), [true, false, false]);
  const dot = placeItems(places, EVERYWHERE, (...at) => at).at(-1);
  assert.deepEqual([dot.id, dot.spot, dot.who.you], [house.id, house.main.at, true]);
});
test('it has a row, counts, and can be visited by a friend', () => {
  const pal = {id: 'f-1', name: 'Sam', color: 'gold', visits: {[house.id]: visit('2026-01-03')}};
  const places = seen([adams.id], [['f-1', pal]]);
  const {rows, counts} = listView(places, EVERYWHERE, {...WHOLE_LIST, ready: true});
  assert.deepEqual(rows.at(-1).id, house.id);
  assert.match(rows.at(-1).detail, /^Manchester/);
  assert.equal(rows.at(-1).note, 'Sam');
  assert.deepEqual(counts, {all: 4, todo: 3, done: 1});
  assert.deepEqual(totals(places), {mine: 1, together: 2, goal: 1});
});
test('its visit is kept, and it can be a stop on a trip', () => {
  const rows = [
    {id: house.id, visitedOn: '2026-01-02'},
    {id: 'oh-nowhere', visitedOn: '2026-01-02'},
  ];
  assert.deepEqual([...cleanVisits(rows, by).keys()], [house.id]);
  const trip = {
    id: 't',
    name: 'River',
    hours: [1, 2],
    stops: [
      [delaware.id, 10, 12],
      [house.id, 20, 25],
    ],
  };
  assert.deepEqual(readTrip(trip, by)?.stops, trip.stops);
  const [lat, lng] = north(house.main.at, 2);
  assert.equal(closestStop(trip, all, {lat, lng}), house.id);
});
