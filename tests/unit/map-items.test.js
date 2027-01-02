// What each layer of the map is given to draw: counties are areas, places are dots, and each has a
// list of its own.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EVERYWHERE} from '../../app/places/search.ts';
const load = () => import('../../app/map/mapItems.ts');
const loadLook = () => import('../../app/map/mapLook.ts');
const area = (id, name, x) => ({
  id,
  name,
  outline: `M${x} 0L${x} 9L9 9Z`,
  middle: [x, 5],
  centre: [x + 1, 5],
});
const place = (id, o) => ({
  id,
  in: id,
  at: [40, -83],
  visit: null,
  friends: [],
  been: false,
  last: '',
  ...o,
});
const visit = {visitedOn: '2026-01-02'};
const sam = {name: 'Sam', color: 'gold'};
const kit = {name: 'Kit', color: 'pink'};
const areas = [area('39001', 'Adams', 100), area('39041', 'Delaware', 200)];
const toMap = (lat, lng) => [lat * 10, -lng];
const near = o => ({...EVERYWHERE, map: {...EVERYWHERE.map, ...o}});

test('who has been: you, one friend by their color, or several', async () => {
  const {whoHasBeen} = await load();
  const who = (visit, ...friends) => whoHasBeen({visit, friends});
  assert.deepEqual(who(null), {you: false, friends: ''});
  assert.deepEqual(who(visit), {you: true, friends: ''});
  assert.deepEqual(who(null, kit), {you: false, friends: 'pink'});
  assert.deepEqual(who(visit, sam), {you: true, friends: 'gold'});
  assert.deepEqual(who(visit, sam, kit, sam), {you: true, friends: 'several'});
});
test('one file turns who has been into a look', async () => {
  const {lookOf, stripesOf} = await loadLook();
  const all = [
    [{you: false, friends: ''}, '', ''],
    [{you: true, friends: ''}, 'lit', ''],
    [{you: false, friends: 'pink'}, 'pal pink', ''],
    [{you: true, friends: 'gold'}, 'both gold', 'gold'],
    [{you: false, friends: 'several'}, 'pal several', ''],
    [{you: true, friends: 'several'}, 'both several', 'several'],
  ];
  for (const [who, look, stripes] of all)
    assert.deepEqual([lookOf(who), stripesOf(who)], [look, stripes]);
});
test('a county has an outline, and looks like its courthouse, whatever order the two lists are in', async () => {
  const {countyItems} = await load();
  const places = [place('39041', {visit}), place('39001', {friends: [kit]})];
  const [adams, delaware] = countyItems(areas, places, EVERYWHERE);
  assert.deepEqual(adams, {
    ...areas[0],
    who: {you: false, friends: 'pink'},
    faint: false,
  });
  assert.deepEqual([delaware.id, delaware.who.you, delaware.faint], ['39041', true, false]);
  const some = {...EVERYWHERE, includes: p => p.id === '39001'};
  assert.deepEqual(
    countyItems(areas, places, some).map(c => c.faint),
    [false, true],
  );
});
test('a county whose courthouse is missing is still drawn', async () => {
  const {countyItems} = await load();
  const [, delaware] = countyItems(areas, [place('39001')], EVERYWHERE);
  assert.deepEqual(
    [delaware.outline, delaware.who, delaware.faint],
    [areas[1].outline, {you: false, friends: ''}, false],
  );
});
test('a place is a spot of its own, with a dot or the number of a stop', async () => {
  const {placeItems} = await load();
  const places = [place('39001', {at: [41, -82]}), place('39041', {been: true, visit})];
  const items = search => placeItems(places, search, toMap);
  assert.deepEqual(items(EVERYWHERE)[0], {
    id: '39001',
    spot: [410, 82],
    who: {you: false, friends: ''},
    been: false,
    marked: false,
    faint: false,
    dotted: false,
    number: '',
    next: false,
  });
  const dots = {...near({dots: true}), includes: p => p.id === '39041'};
  assert.deepEqual(
    items(dots).map(p => p.dotted),
    [false, true],
  );
  const stops = {
    ...near({stops: ['39041', '39001'], next: '39001'}),
    number: p => (p.been ? '1' : '2'),
  };
  assert.deepEqual(
    items(stops).map(p => [p.number, p.next, p.been]),
    [
      ['2', true, false],
      ['1', false, true],
    ],
  );
});
test('the number of friends takes the place of a dot, and is left out beside stops', async () => {
  const {placeItems, nameItems} = await load();
  const places = [place('39001', {friends: [sam, kit]}), place('39041', {friends: [sam]})];
  const on = search => [
    placeItems(places, search, toMap).map(p => p.dotted),
    nameItems(areas, places, search, toMap).map(n => n.friends),
  ];
  assert.deepEqual(on(near({dots: true})), [
    [false, true],
    ['2', ''],
  ]);
  assert.deepEqual(on(near({stops: ['39001']}))[1], ['', '']);
});
test("a county's name knows where its courthouse is, and whether something is drawn there", async () => {
  const {nameItems} = await load();
  const places = [place('39041', {at: [30, -7], visit}), place('39001', {at: [20, -5]})];
  const names = search => nameItems(areas, places, search, toMap);
  assert.deepEqual(names(EVERYWHERE)[1], {
    id: '39041',
    name: 'Delaware',
    middle: [200, 5],
    spot: [300, 7],
    who: {you: true, friends: ''},
    faint: false,
    dotted: false,
    number: false,
    friends: '',
  });
  const [adams, delaware] = names({
    ...near({stops: ['39001']}),
    number: p => (p.id === '39001' ? '1' : ''),
  });
  assert.deepEqual([adams.number, delaware.number], [true, false]);
  assert.deepEqual(
    names(near({dots: true})).map(n => n.dotted),
    [true, true],
  );
  const some = {...EVERYWHERE, includes: p => p.id === '39001'};
  assert.deepEqual(
    names(some).map(n => n.faint),
    [false, true],
    'it is as faint as its county',
  );
});
