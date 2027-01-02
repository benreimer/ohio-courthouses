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
    mark: null,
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
    stands: [],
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

/* ---------- counties and marks together ---------- */
const site = (id, code, at, o) =>
  place(id, {in: code, list: 'presidential', town: '', at, name: id, ...o});
test('with both on the map, a county still looks like its courthouse, and a mark like itself', async () => {
  const {countyItems, placeItems} = await load();
  const places = [place('39001', {visit}), site('oh-a', '39001', [30, -90], {friends: [sam]})];
  const [adams, delaware] = countyItems(areas, places, EVERYWHERE);
  assert.deepEqual([adams.who.you, delaware.who.you], [true, false]);
  assert.deepEqual(
    placeItems(places, EVERYWHERE, toMap).map(p => [p.mark, p.who.friends]),
    [
      [null, ''],
      ['circle', 'gold'],
    ],
  );
});
test('a name keeps the color of its county and makes way for the highest thing in it', async () => {
  const {laidNames, nameItems, placeItems} = await load();
  const places = [
    place('39001', {at: [9, -5], visit, friends: [sam]}),
    site('oh-low', '39001', [9, -20]),
    site('oh-top', '39001', [9, -4]),
    place('39041', {at: [21, -3]}),
  ];
  const named = search => {
    const names = nameItems(areas, places, search, toMap);
    return laidNames(names, placeItems(places, search, toMap), [], 1);
  };
  const [adams, delaware] = named(EVERYWHERE);
  assert.deepEqual(
    [adams.stands, adams.above],
    [
      ['oh-low', 'oh-top'],
      [90, 4],
    ],
  );
  assert.deepEqual(adams.who, {you: true, friends: 'gold'});
  assert.deepEqual([delaware.stands, delaware.above], [[], null]);
  assert.deepEqual(named(near({dots: true}))[1].above, [210, 3], 'a dot');
  // on a trip, a mark that is no stop isn't drawn
  const trip = {...near({stops: ['39001', 'oh-low']}), number: p => (p.id === 'oh-top' ? '' : '1')};
  assert.deepEqual(named(trip)[0].above, [90, 5]);
});
test('the stops of a trip move apart too, and the name goes above the one that went up', async () => {
  const {laidOut, nameItems, placeItems} = await load();
  const places = [place('39001', {at: [10, -12]}), site('oh-a', '39001', [10, -10])];
  const search = {...near({stops: ['39001', 'oh-a']}), number: p => (p.id === 'oh-a' ? '1' : '2')};
  const laid = laidOut(
    placeItems(places, search, toMap),
    nameItems(areas, places, search, toMap),
    1,
    20,
    400,
  );
  const [house, other] = laid.places.map(p => p.spot);
  assert.ok(house[1] - other[1] > 19.9);
  assert.deepEqual(laid.names[0].above, other);
});
test('a name stays in the middle of its county while no mark is in its way', async () => {
  const {laidNames, nameItems, placeItems} = await load();
  // the middle is at 100, 5
  const above = (at, u) => {
    const places = [site('oh-edge', '39001', at)];
    const names = nameItems(areas, places, EVERYWHERE, toMap);
    return laidNames(names, placeItems(places, EVERYWHERE, toMap), [], u)[0].above;
  };
  assert.deepEqual(above([10, -30], 1), [100, 30]);
  assert.equal(above([10, -40], 1), null);
  assert.equal(above([10, -30], 2), null, 'there is more room on a bigger map');
  assert.equal(above([16, -5], 1), null);
});
test('a dot, a mark and a number of friends never cover each other, and the name goes above them', async () => {
  const {laidOut, nameItems, placeItems} = await load();
  const places = [
    place('39001', {at: [10.05, -10], friends: [sam, kit]}),
    site('oh-a', '39001', [10, -6]),
    place('39041', {at: [21, -30]}),
    site('oh-b', '39041', [21, -31]),
  ];
  const search = near({dots: true});
  const laid = (places, u = 1) =>
    laidOut(placeItems(places, search, toMap), nameItems(areas, places, search, toMap), u, 20, 400);
  const {places: there, counts, names} = laid(places);
  assert.deepEqual(
    counts.map(c => [c.id, c.friends]),
    [['39001', '2']],
  );
  const drawn = [...there, ...counts];
  assert.deepEqual(
    drawn.map(p => p.id),
    ['oh-a', '39041', 'oh-b', '39001'],
  );
  for (const [i, a] of drawn.entries())
    for (const b of drawn.slice(i + 1))
      assert.ok(Math.hypot(a.spot[0] - b.spot[0], a.spot[1] - b.spot[1]) > 19.9, `${a.id} ${b.id}`);
  const top = code =>
    Math.min(
      ...drawn
        .filter(p => p.id === code || p.id === {39001: 'oh-a', 39041: 'oh-b'}[code])
        .map(p => p.spot[1]),
    );
  for (const {id, above} of names) assert.equal(above[1], top(id), id);
  // without marks everything stays where it is
  const alone = laid(places.filter(p => !p.list));
  assert.deepEqual(
    [alone.counts[0].spot, alone.places.find(p => p.dotted).spot],
    [
      [100.5, 10],
      [210, 30],
    ],
  );
});
