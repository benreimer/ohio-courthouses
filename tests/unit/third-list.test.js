// One more list, in a copy of the app: an entry and its places are all it takes.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {BRIDGES, withThirdList} from '../third-list.mjs';
import {visit} from './made-up.js';
let copy;
let all;
const from = f => import(pathToFileURL(path.join(copy.dir, 'app', f)));
before(async () => {
  copy = withThirdList();
  const [{ENTRIES}, {sitesOf}] = await Promise.all([
    from('places/entries.ts'),
    from('places/sites.ts'),
  ]);
  const read = f => JSON.parse(fs.readFileSync(path.join(copy.dir, 'app/public', f)));
  all = {
    counties: read('counties.json'),
    sites: sitesOf(
      read('counties.json'),
      ENTRIES.map(({id, file}) => ({id, rows: read(file)})),
    ),
  };
});
after(() => copy.drop());
const {both, town, border} = BRIDGES;
async function placesIn(list, been = []) {
  const {placesOf} = await from('places/places.ts');
  return placesOf({
    sites: all.sites,
    list,
    visits: new Map(been.map(id => [id, visit('2026-01-02')])),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
  });
}

test('it is offered last, with its own places and words', async () => {
  const {LISTS, isList, listed} = await from('places/lists.ts');
  assert.deepEqual(LISTS.slice(0, 3), ['courthouse', 'presidential', 'bridge']);
  assert.equal(isList('bridge'), true);
  assert.deepEqual(
    listed(all.sites, 'bridge')
      .map(s => s.id)
      .sort(),
    [both.id, border.id, town.id].sort(),
  );
  const {wordsOf} = await from('places/listsView.ts');
  assert.equal(wordsOf(await placesIn('bridge')).title, 'Bridges');
});
test('one visit counts on both lists, for a place that is on two', async () => {
  const {totals} = await from('places/places.ts');
  assert.equal(totals(await placesIn('bridge', [both.id])).mine, 1);
  assert.equal(totals(await placesIn('presidential', [both.id])).mine, 1);
  assert.equal(all.sites.filter(s => s.id === both.id).length, 1);
});
test('its places have a mark of their own shape, in whichever list they are seen', async () => {
  const {placeItems} = await from('map/mapItems.ts');
  const {EVERYWHERE} = await from('places/search.ts');
  const marks = async list =>
    Object.fromEntries(
      placeItems(await placesIn(list), EVERYWHERE, (...at) => at).map(p => [p.id, p.mark]),
    );
  const bridges = await marks('bridge');
  assert.deepEqual(
    [bridges[town.id], bridges[border.id], bridges[both.id]],
    Array(3).fill('diamond'),
  );
  assert.equal((await marks('presidential'))[both.id], 'circle');
});
test('a place in no county has a row and a card, and is found by a search', async () => {
  const {listView, WHOLE_LIST} = await from('list/listView.ts');
  const {EVERYWHERE} = await from('places/search.ts');
  const look = {...WHOLE_LIST, text: 'border', ready: true};
  const {rows} = listView(await placesIn('bridge'), EVERYWHERE, look);
  assert.deepEqual(
    rows.map(r => [r.name, r.detail]),
    [['Border Bridge', 'Yellow Springs']],
  );
});
test('the spreadsheet says every list that a place is on', async () => {
  const {csv} = await from('backup/spreadsheet.ts');
  const v = visit('2026-01-02');
  const of = id => ({site: all.sites.find(s => s.id === id), v, w: null});
  const rows = csv([of(both.id), of(border.id), of('39001')]).split('\r\n');
  assert.match(rows[1], /^Hamilton,Taft National Historic Site,"Presidential site, Bridge",/);
  assert.match(rows[2], /^,Border Bridge,Bridge,/);
  assert.match(rows[3], /^Adams,Adams County Courthouse,Courthouse,/);
});
test('your numbers count it, without groups if it has none', async () => {
  const {numbersOf} = await from('numbers/numbers.ts');
  const n = numbersOf({
    sites: all.sites,
    list: 'bridge',
    trips: [],
    visits: new Map([[border.id, visit('2026-01-02')]]),
    drives: new Map(),
  });
  assert.deepEqual([n.visited, n.total, n.groups], [1, 3, []]);
});
test('a trip along it says what its stops are', async () => {
  const {aboutLines} = await from('trips/tripView.ts');
  const way = {from: {spot: false}, to: {spot: false}};
  assert.ok(aboutLines({way}, await placesIn('bridge')).includes('Each stop is a bridge.'));
});
test('Everything has it too, and a place on two lists is there once, in the shape of the first that is on', async () => {
  const {placesOf} = await from('places/places.ts');
  const {shapeOf} = await from('places/lists.ts');
  const data = {sites: all.sites, list: 'everything', visits: new Map(), friends: new Map()};
  const places = off => placesOf({...data, showFriend: '', goal: 'mine', off});
  const shapes = off => places(off).flatMap(p => (p.id === both.id ? [shapeOf(p.list)] : []));
  assert.deepEqual(shapes([]), ['circle']);
  assert.deepEqual(shapes(['presidential']), ['diamond']);
  assert.deepEqual(shapes(['presidential', 'bridge']), []);
  assert.ok(places(['courthouse', 'presidential']).some(p => p.id === border.id));
});
