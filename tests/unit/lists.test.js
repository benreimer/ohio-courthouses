// The lists there are to choose from, courthouses and presidential sites. Each has its own places,
// count and words, and only one is open at a time.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fakeDb} from './fake-db.js';
import {inWords} from './in-words.js';
import {today} from '../../app/shared/dates.ts';
import {EVERYWHERE} from '../../app/places/search.ts';
import {listView, WHOLE_LIST} from '../../app/list/listView.ts';
import {placesOf, totals} from '../../app/places/places.ts';
import {
  adams,
  byAll,
  counties,
  delaware,
  everywhere,
  home,
  loop,
  me,
  realSites,
  saved,
  tomb,
  visit,
} from './made-up.js';
const lists = () => import('../../app/places/lists.ts');
const words = () => import('../../app/places/listsView.ts');
const placesIn = (list, visits = [], more = {}) =>
  placesOf({
    sites: everywhere,
    list,
    visits: new Map(visits.map(id => [id, visit('2026-01-02')])),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
    ...more,
  });

test('there are two lists, and each place is on one of them', async () => {
  const {LISTS, isList, listed} = await lists();
  const {ENTRIES} = await import('../../app/places/entries.ts');
  assert.deepEqual(LISTS, ['courthouse', 'presidential', 'everything']);
  assert.deepEqual(
    ENTRIES.map(e => e.id),
    LISTS.slice(0, 2),
  );
  assert.deepEqual(['courthouse', 'presidential', 'x', '', null].map(isList), [
    true,
    true,
    false,
    false,
    false,
  ]);
  const all = realSites();
  assert.deepEqual(
    ENTRIES.map(e => listed(all, e.id).length),
    [88, 18],
  );
});
test('the map, the list and the count only get the places of the list that is open', () => {
  const been = ['39001', home.id];
  assert.deepEqual(
    placesIn('courthouse', been).map(p => p.id),
    ['39001', '39041', '39161'],
  );
  assert.deepEqual(
    placesIn('presidential', been).map(p => [p.id, !!p.visit]),
    [
      [home.id, true],
      [tomb.id, false],
    ],
  );
  assert.equal(totals(placesIn('courthouse', been)).mine, 1);
  assert.equal(totals(placesIn('presidential', been)).mine, 1);
});
test('a courthouse goes by its county, and another place by its own name', () => {
  const [a] = placesIn('courthouse');
  const [h] = placesIn('presidential');
  assert.deepEqual([a.name, a.called, a.president], ['Adams', 'Adams County', '']);
  assert.deepEqual([h.name, h.called, h.president], ['Test Home', 'Test Home', 'Ulysses S. Grant']);
});
test('the presidential sites can be searched by name, town, county and president', () => {
  const find = text =>
    listView(placesIn('presidential'), EVERYWHERE, {...WHOLE_LIST, text, ready: true});
  const names = text => find(text).rows.map(r => r.name);
  assert.deepEqual(names(''), ['Test Home', 'Test Tomb']);
  assert.deepEqual(names('tomb'), ['Test Tomb']);
  assert.deepEqual(names('grant'), ['Test Home']);
  assert.deepEqual(names('manch'), ['Test Home', 'Test Tomb']);
  assert.deepEqual(names('adams'), ['Test Home', 'Test Tomb']);
  assert.deepEqual(find('zzz').empty, 'No site, town or president matches “zzz”.');
  // a county seat is still all there is to find a courthouse by
  const county = listView(placesIn('courthouse'), EVERYWHERE, {
    ...WHOLE_LIST,
    text: 'zzz',
    ready: true,
  });
  assert.equal(county.empty, 'No county or county seat matches “zzz”.');
});
test('the file of each list comes with the app, and is kept for when there is no signal', async () => {
  const {ENTRIES} = await import('../../app/places/entries.ts');
  const sw = fs.readFileSync(new URL('../../app/sw.js', import.meta.url), 'utf8');
  for (const {id, file} of ENTRIES) {
    assert.ok(fs.existsSync(new URL(`../../app/public/${file}`, import.meta.url)), id);
    assert.ok(sw.includes(`'${file}'`), `${file} is not in sw.js`);
  }
});
test('each list has its own words, in the same places', async () => {
  const {entryOf} = await lists();
  const {wordsOf, many} = await words();
  const [courthouse, presidential] = ['courthouse', 'presidential'].map(l => entryOf(l).words);
  assert.deepEqual(Object.keys(courthouse).sort(), Object.keys(presidential).sort());
  assert.deepEqual([courthouse.title, presidential.title], ['Courthouses', 'Presidential sites']);
  assert.deepEqual(
    [many(courthouse, 1), many(courthouse, 2), many(presidential, 1), many(presidential, 2)],
    ['1 courthouse', '2 courthouses', '1 site', '2 sites'],
  );
  // a screen that has the places knows the words
  assert.equal(wordsOf(placesIn('presidential')), presidential);
  assert.equal(wordsOf(placesIn('courthouse')), courthouse);
  assert.equal(wordsOf([]), courthouse);
  const {id, file, look, grouped, badges, ...said} = entryOf('presidential');
  for (const say of [said.row, said.about, grouped.title, ...Object.values(said.words)])
    assert.doesNotMatch(say, /courthouse|county seat/i);
});
test('on the menu of where to start, a site goes by its name alone, which fills a small phone', async () => {
  const {startName} = await import('../../app/trips/tripView.ts');
  const first = kind => startName(placesIn(kind)[0]);
  assert.equal(first('courthouse'), 'Adams, West Union');
  assert.equal(first('presidential'), home.main.name);
});
test('the line at the top, near me and an empty list say what this list is about', async () => {
  const {topLine} = await import('../../app/screens/headerView.ts');
  const {foundLine, nearSearch} = await import('../../app/near/nearView.ts');
  const {wordsOf} = await words();
  const top = {picking: '', trouble: '', ready: true, at: '', update: false, loose: 0};
  const line = (list, seen = 0) =>
    topLine({...top, hint: wordsOf(placesIn(list)).hint, seen, all: 15, together: false}).text;
  assert.equal(line('presidential'), "Tap a dot once you've been there.");
  assert.equal(line('courthouse'), "Tap a county once you've seen its courthouse.");
  assert.equal(line('presidential', 4), '11 to go.');
  const near = {on: true, miles: 30, lat: 38.7, lng: -83.6, label: 'Manchester', gps: false};
  const places = placesIn('presidential');
  assert.equal(
    foundLine(near, places, true),
    '2 sites within 30 miles of Manchester, none visited yet.',
  );
  const far = {...near, miles: 1, lat: 40};
  assert.match(
    foundLine(far, places, true),
    /^No sites within 1 mile of Manchester\. The closest is Test Tomb, \d+ miles away\.$/,
  );
  assert.match(
    nearSearch(far, places).empty('todo', true),
    /^Nothing left to visit in this range\. The closest one left is Test Tomb, \d+ miles away\.$/,
  );
  const list = (tab, visits) =>
    listView(placesIn('presidential', visits), EVERYWHERE, {tab, text: '', ready: true}).empty;
  assert.equal(list('done', []), 'No visits yet. Tap a site to log your first one.');
  assert.equal(list('todo', [home.id, tomb.id]), 'Every site is visited.');
});
test('a trip is on the list that its stops are on', async () => {
  const {tripsOn} = await import('../../app/trips/trips.ts');
  const sightseeing = saved({
    id: 't-aaaaaaaaaaaa',
    from: home.id,
    stops: [
      [home.id, 1, 2],
      [tomb.id, 1, 2],
    ],
  });
  const all = [loop, sightseeing];
  const on = list => tripsOn(list, all, byAll).map(t => t.id);
  assert.deepEqual(on('courthouse'), [loop.id]);
  assert.deepEqual(on('presidential'), [sightseeing.id]);
});

/* ---------- opening one ---------- */
let store;
let n = 0;
const kept = [];
beforeEach(async () => {
  globalThis.indexedDB = fakeDb().indexedDB;
  kept.length = 0;
  const s = await import(`../../app/state/store.ts?lists${++n}`);
  store = {
    ...s,
    setSetting: (id, value) => {
      kept.push([id, value]);
      return s.setSetting(id, value);
    },
  };
});
async function start({settings = {me}, own = [], visits = []} = {}) {
  for (const [id, v] of visits) await store.saveVisit(id, v);
  for (const [id, value] of Object.entries(settings)) await store.setSetting(id, value);
  for (const t of own) await store.saveTrip(t);
  kept.length = 0;
  const shared = inWords((await import('../../app/state/state.ts')).makeShared(store));
  shared.setPlaces({counties, sites: everywhere, towns: [], trips: [loop]});
  await shared.load();
  return shared;
}
const near = {on: true, miles: 30, lat: 40, lng: -83, label: 'Lima', gps: false, setAt: ''};

test('the first time, the app asks which list, and remembers it from then on', async () => {
  const s = await start();
  assert.deepEqual([s.get().showing, s.get().list], [{what: 'start'}, 'courthouse']);
  assert.deepEqual(kept, [], 'nothing is chosen yet');
  s.chooseList('presidential');
  assert.deepEqual([s.get().showing, s.get().list], [{what: 'ohio'}, 'presidential']);
  assert.deepEqual(kept, [['list', 'presidential']]);
  const again = await start({settings: {me, list: 'presidential'}});
  assert.deepEqual([again.get().showing, again.get().list], [{what: 'ohio'}, 'presidential']);
  const odd = await start({settings: {me, list: 'castles'}});
  assert.deepEqual([odd.get().showing, odd.get().list], [{what: 'start'}, 'courthouse']);
});
test('the title goes back to the two lists, and near me stays on from one to the other', async () => {
  const s = await start({settings: {me, list: 'courthouse', near}});
  assert.deepEqual(s.get().showing, {what: 'near'});
  s.openPlace(adams.id, 'list');
  s.pickList();
  assert.deepEqual([s.get().showing, s.get().open], [{what: 'start'}, null]);
  s.chooseList('presidential');
  assert.deepEqual(s.get().showing, {what: 'near'});
  s.pickList();
  s.chooseList('presidential');
  assert.deepEqual([s.get().showing, s.get().list], [{what: 'near'}, 'presidential']);
});
test('a trip that was open before the update is still open after choosing its list', async () => {
  const trip = {id: loop.id, from: '39041'};
  const s = await start({settings: {me, trip}});
  assert.deepEqual(s.get().showing, {what: 'start'});
  s.chooseList('courthouse');
  assert.deepEqual(s.get().showing, {what: 'trip', ...trip});
  s.closeTrip();
  assert.deepEqual(s.get().showing, {what: 'ohio'}, 'and closing it does not ask again');
});
test('and choosing the other list closes it', async () => {
  const s = await start({settings: {me, trip: {id: loop.id, from: '39041'}}});
  assert.deepEqual(s.get().showing, {what: 'start'});
  s.chooseList('presidential');
  assert.deepEqual(s.get().showing, {what: 'ohio'});
  assert.deepEqual(
    kept.filter(([id]) => id === 'trip'),
    [['trip', null]],
    'and the phone forgets that it was open',
  );
});
test('a trip of the other list never opens over this one', async () => {
  const s = await start({settings: {me, list: 'presidential', trip: {id: loop.id, from: '39041'}}});
  assert.deepEqual(s.get().showing, {what: 'ohio'});
});
test('a list can be switched off in Everything, which the phone remembers', async () => {
  const s = await start({settings: {me, list: 'everything'}});
  assert.equal(placesOf(s.get()).length, 5);
  s.openPlace(home.id, 'list');
  const {showing, open, fit} = s.get();
  s.switchList('presidential');
  assert.deepEqual([s.get().off, placesOf(s.get()).length], [['presidential'], 3]);
  assert.deepEqual(kept, [['off', ['presidential']]]);
  const now = s.get();
  assert.ok(now.showing === showing && now.open === open && now.fit === fit, 'the map stays put');
  s.switchList('courthouse');
  assert.deepEqual(s.get().off, ['courthouse'], 'the last one turns the others on');
  const again = await start({settings: {me, list: 'everything', off: ['presidential']}});
  assert.deepEqual(again.get().off, ['presidential']);
  assert.deepEqual(again.get().showing, {what: 'ohio'});
});
test('a trip stays open on the way to Everything, and a mixed one closes on the way back', async () => {
  const s = await start({
    settings: {me, list: 'courthouse'},
    visits: [[home.id, visit(today())]],
  });
  s.openTrip(loop.id);
  s.pickList();
  s.chooseList('everything');
  assert.equal(s.get().showing.id, loop.id);
  const end = (town, lat) => ({town, lat, lng: -83, spot: false});
  s.makeTrip({
    id: 'custom',
    name: 'Both ways',
    stops: [
      [adams.id, 1, 1],
      [home.id, 1, 1],
    ],
    way: {
      from: end('Columbus', 40),
      to: end('Marion', 41),
      first: [1, 1],
      line: [
        [40, -83],
        [41, -83],
      ],
    },
  });
  assert.equal(s.get().showing.id, 'custom');
  s.switchList('presidential');
  assert.equal(await s.saveTrip('Both'), '');
  const [saved] = s.get().savedTrips.values();
  assert.deepEqual([saved.stops.length, saved.already], [2, [home.id]], 'also what is off');
  s.pickList();
  s.chooseList('courthouse');
  assert.deepEqual(s.get().showing, {what: 'ohio'});
});
test('a visit to a presidential site is saved like any other, and shows on its own list', async () => {
  const s = await start({settings: {me, list: 'presidential'}});
  assert.equal(await s.saveVisit(home.id, visit('2026-07-04')), true);
  assert.equal(totals(placesOf(s.get())).mine, 1);
  s.chooseList('courthouse');
  assert.equal(totals(placesOf(s.get())).mine, 0);
  const again = await start({settings: {me, list: 'presidential'}});
  assert.equal(again.get().visits.get(home.id).visitedOn, '2026-07-04');
});
test('a trip that is saved only looks at the stops of its own list', async () => {
  const s = await start({
    settings: {me, list: 'courthouse'},
    visits: [[delaware.id, visit('2026-01-02')]],
  });
  s.openTrip(loop.id);
  assert.equal(await s.saveTrip('Mine'), '');
  assert.equal(s.get().savedTrips.size, 1);
});
