// Everything: the places of all the lists together, with a switch for each list.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {EVERYWHERE} from '../../app/places/search.ts';
import {placesOf, totals} from '../../app/places/places.ts';
import {listView, WHOLE_LIST} from '../../app/list/listView.ts';
import {everywhere as sites, home, realSites, visit} from './made-up.js';
const lists = () => import('../../app/places/lists.ts');
const words = () => import('../../app/places/listsView.ts');
const COURT = 'courthouse';
const PRES = 'presidential';
const all = (o = {}) =>
  placesOf({
    sites,
    list: 'everything',
    off: [],
    visits: new Map(),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
    ...o,
  });
const names = places => places.map(p => p.name);
const trips = JSON.parse(fs.readFileSync(new URL('../../app/public/trips.json', import.meta.url)));

test('it is the last one to choose, and has the places of every list that is switched on', async () => {
  const {LISTS, EVERYTHING, isList, listsOn} = await lists();
  assert.deepEqual(LISTS, [COURT, PRES, EVERYTHING]);
  assert.equal(isList(EVERYTHING), true);
  const on = (list, ...off) => listsOn({list, off});
  assert.deepEqual(on(EVERYTHING), [COURT, PRES]);
  assert.deepEqual(on(EVERYTHING, COURT), [PRES]);
  assert.deepEqual(on(COURT, COURT), [COURT], 'a list by itself has nothing to switch off');
  assert.deepEqual(on(PRES, COURT), [PRES]);
});
test('a switch turns its list off and on again, and something is always on', async () => {
  const {afterSwitch} = await lists();
  assert.deepEqual(afterSwitch([], PRES), [PRES]);
  assert.deepEqual(afterSwitch([PRES], PRES), []);
  // the last one that is on: the others take its place, because an empty map is no use
  assert.deepEqual(afterSwitch([PRES], COURT), [COURT]);
});
test('they come by name, and a courthouse has its full one', () => {
  assert.deepEqual(names(all()), [
    'Adams County Courthouse',
    'Delaware County Courthouse',
    'Test Home',
    'Test Tomb',
    'Van Wert County Courthouse',
  ]);
  assert.deepEqual(names(all({off: [COURT]})), ['Test Home', 'Test Tomb']);
  // in a sentence too, because a county can have another place in it
  assert.equal(all()[0].called, 'Adams County Courthouse');
  // with the switch of the others off, they don't change their names
  assert.equal(names(all({off: [PRES]}))[0], 'Adams County Courthouse');
  const real = all({sites: realSites()});
  assert.equal(real.length, 106);
  assert.deepEqual(names(real), names(real).toSorted(new Intl.Collator('en').compare));
  const last = new Map(real.map(p => [p.name, p]));
  assert.equal(last.size, 106, 'no two places have the same name');
});
test('a courthouse is called one in the rows and on trips, whatever the building is named', () => {
  const real = all({sites: realSites()});
  const seneca = real.find(p => p.county === 'Seneca' && p.list === COURT);
  assert.equal(seneca.name, 'Seneca County Courthouse');
  assert.equal(seneca.called, 'Seneca County Courthouse');
  for (const p of real.filter(p => p.list === COURT))
    assert.equal(p.name, `${p.county} County Courthouse`);
  // its card and its address keep the name that is on the building
  const site = realSites().find(s => s.id === seneca.id);
  assert.equal(site.main.name, 'Seneca County Justice Center');
});
test('the count, the goal and the search are about what is on', () => {
  const visits = new Map([
    ['39001', visit('2026-01-02')],
    [home.id, visit('2026-01-03')],
  ]);
  assert.equal(totals(all({visits})).mine, 2);
  assert.equal(totals(all({visits, off: [PRES]})).mine, 1);
  const find = (text, o) =>
    listView(all(o), EVERYWHERE, {...WHOLE_LIST, text, ready: true}).rows.map(r => r.name);
  assert.deepEqual(find('grant'), ['Test Home']);
  assert.deepEqual(find('grant', {off: [PRES]}), []);
  assert.deepEqual(find('west union'), ['Adams County Courthouse']);
});
test('it has words for places of several lists, and the words of a list that is on alone', async () => {
  const {entryOf} = await lists();
  const {wordsOf, titleOf, many} = await words();
  const mixed = wordsOf(all());
  assert.deepEqual([titleOf('everything'), titleOf(PRES)], ['Everything', 'Presidential sites']);
  assert.deepEqual([many(mixed, 1), many(mixed, 2)], ['1 place', '2 places']);
  assert.deepEqual(Object.keys(mixed).sort(), Object.keys(entryOf(COURT).words).sort());
  for (const say of Object.values(mixed)) assert.doesNotMatch(say, /courthouse|\bsite/i);
  assert.equal(wordsOf(all({off: [COURT]})), entryOf(PRES).words);
});
test('the start screen offers it last, and counts all of it', async () => {
  const {listLines} = await words();
  const lines = listLines(list => ({seen: 0, all: list === 'everything' ? 106 : 18}));
  assert.deepEqual(
    lines.map(l => l.title),
    ['Courthouses', 'Presidential sites', 'Everything'],
  );
  assert.equal(lines.at(-1).of, 'of 106');
});
test('each switch has the short name of its list, its own count, and whether it is on', async () => {
  const {switchLines} = await words();
  const count = list => (list === COURT ? {seen: 22, all: 88} : {seen: 3, all: 18});
  assert.deepEqual(switchLines([PRES], count), [
    {list: COURT, look: 'area', name: 'Courthouses', count: '22 of 88', on: true},
    {list: PRES, look: 'circle', name: 'Presidential', count: '3 of 18', on: false},
  ]);
  assert.equal(switchLines([], () => null)[0].count, '', 'until the visits have loaded');
});
test('what was switched off is remembered, without what no longer exists and never all of it', async () => {
  const {readSettings, firstSettings} = await import('../../app/state/savedSettings.ts');
  const read = off => readSettings({off}, {trips: [], by: new Map()}).off;
  assert.deepEqual(firstSettings().off, []);
  assert.deepEqual(read([PRES]), [PRES]);
  assert.deepEqual(read([PRES, 'zoos', 3]), [PRES]);
  assert.deepEqual(read([PRES, PRES]), [PRES]);
  assert.deepEqual(read([COURT, PRES]), []);
  for (const odd of ['presidential', null, {}]) assert.equal(read(odd), undefined);
});
test('a trip with places of two lists is only in Everything, and the others are there too', async () => {
  const {tripsOn} = await import('../../app/trips/trips.ts');
  const by = new Map(sites.map(s => [s.id, s]));
  const trip = (id, ...stops) => ({id, stops: stops.map(s => [s, 1, 1])});
  const mine = [
    trip('court', '39001', '39041'),
    trip('pres', home.id),
    trip('mixed', '39001', home.id),
    trip('unknown', 'oh-nowhere'),
    trip('newer', '39041', 'oh-nowhere'),
  ];
  const on = list => tripsOn(list, mine, by).map(t => t.id);
  assert.deepEqual(on(COURT), ['court', 'newer']);
  assert.deepEqual(on(PRES), ['pres']);
  assert.deepEqual(on('everything'), ['court', 'pres', 'mixed', 'newer']);
});
test('on the trip screens nothing is switched off, apart from the form that looks for stops', async () => {
  const {offNow} = await import('../../app/state/showing.ts');
  const off = [PRES];
  const at = what => offNow({showing: {what}, off});
  for (const what of ['ohio', 'near', 'route']) assert.equal(at(what), off, what);
  for (const what of ['trips', 'trip', 'choices']) assert.deepEqual(at(what), [], what);
});
test('a trip with both says what there is to know about each', async () => {
  const {aboutLines} = await import('../../app/trips/tripView.ts');
  const {entryOf} = await lists();
  const way = {from: {spot: false}, to: {spot: false}};
  const lines = aboutLines({way}, all());
  for (const list of [COURT, PRES]) assert.ok(lines.includes(entryOf(list).about), list);
});
test('your numbers have a bar for each list that is on, and the groups of one that is on alone', async () => {
  const {numbersOf} = await import('../../app/numbers/numbers.ts');
  const {barsOf} = await import('../../app/numbers/numbersView.ts');
  const real = realSites();
  const visits = new Map([
    ['39001', visit('2026-01-02')],
    ['oh-taft-home', visit('2026-01-02')],
  ]);
  const of = (...off) =>
    numbersOf({sites: real, list: 'everything', off, trips, visits, drives: new Map()});
  const both = of();
  assert.deepEqual([both.visited, both.total], [2, 106]);
  assert.deepEqual(both.busiest.names, ['Adams', 'Taft National Historic Site']);
  assert.deepEqual(
    barsOf(both).groups.map(g => [g.label, g.text]),
    [
      ['Courthouses', '1 of 88'],
      ['Presidential', '1 of 18'],
    ],
  );
  assert.equal(of(PRES).total, 88);
  assert.equal(barsOf(of(PRES)).groups[0].label, 'Central');
  assert.equal(barsOf(of(COURT)).groups[1].label, 'Grant');
});
test('a visit to both on one day names them the short way in the miles of that day', async () => {
  const {onceEach} = await import('../../app/places/places.ts');
  const data = {
    sites,
    off: [],
    visits: new Map(),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
  };
  const {LISTS} = await lists();
  const once = onceEach(LISTS.flatMap(list => placesOf({...data, list})));
  assert.equal(once.length, sites.length);
  assert.equal(once.find(p => p.id === '39001').name, 'Adams');
});
