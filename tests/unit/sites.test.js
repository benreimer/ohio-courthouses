// The places to visit are apart from the counties on the map. A courthouse fills its county, and a
// presidential site has a mark of its own.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {FORMAT} from '../../app/backup/backupKinds.ts';
import {cleanVisits} from '../../app/places/visits.ts';
import {closestStop, readTrip} from '../../app/trips/trips.ts';
import {countyItems, placeItems} from '../../app/map/mapItems.ts';
import {EVERYWHERE} from '../../app/places/search.ts';
import {listView, WHOLE_LIST} from '../../app/list/listView.ts';
import {placesOf, totals} from '../../app/places/places.ts';
import {adams, byAll, counties, everywhere, home, north, tomb, visit} from './made-up.js';
const load = () => import('../../app/places/sites.ts');
const read = f => JSON.parse(fs.readFileSync(new URL('../../app/public/' + f, import.meta.url)));

// two presidential sites in one town, in the county of Adams
const all = everywhere;
const by = byAll;
const house = home;
const seen = (list, ids, friends = []) =>
  placesOf({
    list,
    sites: all,
    visits: new Map(ids.map(id => [id, visit('2026-01-02')])),
    friends: new Map(friends),
    showFriend: '',
    goal: 'mine',
  });

const made = () =>
  load().then(({sitesOf}) =>
    sitesOf(read('counties.json'), [
      {id: 'courthouse', rows: read('courthouses.json')},
      {id: 'presidential', rows: read('presidential.json')},
    ]),
  );
test('each county has one courthouse, which goes by the code of the county and comes in the same order', async () => {
  const [areas, buildings] = ['counties.json', 'courthouses.json'].map(read);
  const houses = (await made()).slice(0, 88);
  assert.deepEqual(
    houses.map(s => [s.id, s.on, s.in, s.county, s.town]),
    areas.map(c => [c.fips, ['courthouse'], c.fips, c.county, c.seat]),
  );
  for (const {id, main, also} of houses) {
    const row = buildings.find(b => b.fips === id);
    assert.deepEqual([main, also], [row.main, row.also], id);
  }
  assert.equal(houses.filter(s => s.also).length, 13);
  assert.equal(areas.filter(c => c.main).length, 0, 'the counties are left as they were');
});
test('the presidential sites know their county by its name, and come in the order of the presidents', async () => {
  const rows = read('presidential.json');
  const places = (await made()).slice(88);
  assert.deepEqual(
    places.map(s => s.id),
    rows.map(r => r.id),
  );
  for (const s of places) assert.deepEqual(s.on, ['presidential']);
  const of = id => places.find(s => s.id === id);
  assert.equal(of('oh-grant-schoolhouse').county, 'Brown');
  assert.equal(of('oh-first-ladies').county, 'Stark');
  const presidents = [...new Set(places.map(s => s.about.president))];
  assert.deepEqual(presidents, [
    'William Henry Harrison',
    'Ulysses S. Grant',
    'Rutherford B. Hayes',
    'James A. Garfield',
    'Benjamin Harrison',
    'William McKinley',
    'William Howard Taft',
    'Warren G. Harding',
  ]);
});
test('a place on two lists is written down once, and the other list only names it', async () => {
  const {sitesOf} = await load();
  const spot = {id: 'oh-spot', in: '39001', town: 'West Union', main: home.main, about: home.about};
  const places = sitesOf(counties, [
    {id: 'one', rows: [spot]},
    {id: 'two', rows: [{id: 'oh-spot'}, {id: 'oh-nowhere'}]},
  ]);
  assert.deepEqual(
    places.map(s => [s.id, s.on, s.main.name]),
    [['oh-spot', ['one', 'two'], 'Test Home']],
    'and one that no list describes is left out',
  );
});
test('a place in no county is still a place, in a county without a name', async () => {
  const {sitesOf} = await load();
  const island = {id: 'oh-island', town: 'Lake Erie', main: home.main, about: home.about};
  const [s] = sitesOf(counties, [{id: 'one', rows: [island]}]);
  assert.deepEqual([s.id, s.in, s.county], ['oh-island', undefined, '']);
});
test('a place that is not a courthouse needs a backup format that can say it, which is 4 or later', () => {
  // versions up to 1.13.0 write format 3, and would leave its visit out without saying so
  assert.ok(FORMAT >= 4);
});
test('a visit belongs to its place, and never colors the county', () => {
  const places = seen('presidential', [house.id]);
  assert.deepEqual(
    places.map(p => [p.id, !!p.visit]),
    [
      [house.id, true],
      [tomb.id, false],
    ],
  );
  const areas = counties.map(c => ({id: c.fips, name: c.county}));
  const color = list => countyItems(areas, list, EVERYWHERE).map(c => c.who.you);
  assert.deepEqual(color(places), [false, false, false]);
  assert.deepEqual(color(seen('courthouse', [adams.id, house.id])), [true, false, false]);
  const [mark] = placeItems(places, EVERYWHERE, (...at) => at);
  assert.deepEqual(
    [mark.id, mark.spot, mark.who.you, mark.mark, mark.dotted],
    [house.id, house.main.at, true, 'circle', false],
  );
  const [county] = placeItems(seen('courthouse', []), EVERYWHERE, (...at) => at);
  assert.equal(county.mark, null, 'a courthouse has its county');
});
test('it has a row, counts, and can be visited by a friend', () => {
  const pal = {id: 'f-1', name: 'Sam', color: 'gold', visits: {[house.id]: visit('2026-01-03')}};
  const places = seen('presidential', [tomb.id], [['f-1', pal]]);
  const {rows, counts} = listView(places, EVERYWHERE, {...WHOLE_LIST, ready: true});
  assert.deepEqual(
    rows.map(r => [r.id, r.name, r.note]),
    [
      [house.id, 'Test Home', 'Sam'],
      [tomb.id, 'Test Tomb', 'Jan 2, 2026'],
    ],
  );
  assert.match(rows[0].detail, /^Manchester/);
  assert.deepEqual(counts, {all: 2, todo: 1, done: 1});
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
      [tomb.id, 10, 12],
      [house.id, 20, 25],
    ],
  };
  assert.deepEqual(readTrip(trip, by)?.stops, trip.stops);
  const [lat, lng] = north(house.main.at, 2);
  assert.equal(closestStop(trip, all, {lat, lng}), house.id);
});
