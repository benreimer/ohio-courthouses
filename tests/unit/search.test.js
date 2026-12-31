// Which search goes with what is showing, and the rules that hold for every kind. What one kind
// answers is in near.test.js and trips.test.js.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {counties, north, visit} from './made-up.js';
const load = () => import('../../app/showing.ts');
const plain = () => import('../../app/search.ts');
const placed = async () =>
  (await import('../../app/places.ts')).placesOf({
    counties: counties.map((c, i) => ({
      ...c,
      main: {...c.main, at: north([40, -83], [30, 5, 90][i])},
    })),
    visits: new Map([['39041', visit('2026-01-02')]]),
    friends: new Map(),
    goal: 'mine',
  });
const loop = {
  id: 'oh-loop-test',
  name: 'Test loop',
  hours: [2, 3],
  stops: [
    ['39161', 30, 41],
    ['39041', 25, 42],
  ],
};
const trips = [loop];
const near = {miles: 50, lat: 40, lng: -83, label: 'Lima', gps: false, setAt: ''};
// a road straight past Delaware and Adams, 5 and 30 miles north of its start
const [start, finish] = [
  [40, -83],
  [40.6, -83],
];
const end = ([lat, lng], town) => ({lat, lng, town, spot: false});
const road = {line: [start, finish], miles: 42, minutes: 60};
const route = {
  from: end(start, 'Columbus'),
  to: end(finish, 'Marion'),
  miles: 10,
  unseen: false,
  road: null,
};
const KINDS = {
  'all of Ohio': {showing: {what: 'ohio'}},
  'near me': {showing: {what: 'near'}},
  'near me, with no starting point yet': {showing: {what: 'near'}, near: {miles: 50}},
  'the list of trips': {showing: {what: 'trips'}},
  'a trip': {showing: {what: 'trip', id: loop.id, from: '39161'}},
  'a custom trip, with no road yet': {showing: {what: 'route'}},
  'a custom trip': {showing: {what: 'route'}, route: {...route, road}},
  'a trip the app does not have': {showing: {what: 'trip', id: 'gone', from: '39161'}},
};
const search = async (o, places) =>
  (await load()).searchOf(
    {near, route, trips, savedTrips: new Map(), custom: null, ...o},
    places ?? (await placed()),
  );
const names = (s, places) =>
  places
    .filter(s.includes)
    .sort(s.order)
    .map(p => p.county);

test('what is showing decides which places there are, and in what order', async () => {
  const places = await placed();
  const got = {};
  for (const [name, o] of Object.entries(KINDS)) got[name] = names(await search(o, places), places);
  assert.deepEqual(got, {
    'all of Ohio': ['Adams', 'Delaware', 'Van Wert'],
    'near me': ['Delaware', 'Adams'],
    'near me, with no starting point yet': ['Adams', 'Delaware', 'Van Wert'],
    'the list of trips': ['Adams', 'Delaware', 'Van Wert'],
    'a trip': ['Van Wert', 'Delaware'],
    'a custom trip, with no road yet': ['Adams', 'Delaware', 'Van Wert'],
    'a custom trip': ['Delaware', 'Adams'],
    'a trip the app does not have': ['Adams', 'Delaware', 'Van Wert'],
  });
});
test('a trip starts at the stop that was chosen, and the starting point of near me does not matter to it', async () => {
  const places = await placed();
  const s = await search(
    {showing: {what: 'trip', id: loop.id, from: '39041'}, near: {miles: 1}},
    places,
  );
  assert.deepEqual(names(s, places), ['Delaware', 'Van Wert']);
  assert.equal(s.map.circle, null);
});
test('all of Ohio leaves nothing out, says nothing extra and draws nothing, and only it has the search box', async () => {
  const {EVERYWHERE} = await plain();
  const places = await placed();
  for (const [name, o] of Object.entries(KINDS)) {
    const s = await search(o, places);
    const some = ['near me', 'a trip', 'a custom trip'].includes(name);
    assert.equal(s.byName, !some, name);
    assert.equal(names(s, places).length === places.length, !some, name);
    // the ends of a road are marked as soon as they are chosen
    if (!some && !s.map.marks.length) assert.equal(s, EVERYWHERE, name);
  }
  for (const p of places)
    assert.deepEqual(
      [EVERYWHERE.includes(p), EVERYWHERE.label(p), EVERYWHERE.number(p), EVERYWHERE.fact(p)],
      [true, '', '', ''],
    );
  assert.deepEqual(
    [
      EVERYWHERE.after,
      EVERYWHERE.empty('all', true),
      EVERYWHERE.empty('done', false),
      EVERYWHERE.map,
    ],
    ['', '', '', {circle: null, dots: false, stops: [], road: [], marks: [], next: null}],
  );
});
for (const [name, o] of Object.entries(KINDS))
  test(`${name}: every question has an answer for every place, before the map has loaded too`, async () => {
    for (const places of [[], await placed()]) {
      const s = await search(o, places);
      const inside = places.filter(s.includes);
      for (const p of places)
        for (const ask of ['label', 'number', 'fact'])
          assert.equal(typeof s[ask](p), 'string', ask);
      for (const tab of ['all', 'todo', 'done'])
        for (const ready of [true, false]) assert.equal(typeof s.empty(tab, ready), 'string');
      assert.equal(typeof s.after, 'string');
      for (const a of inside)
        for (const b of inside)
          assert.ok(
            Number.isFinite(s.order(a, b)) &&
              Math.sign(s.order(a, b)) === -Math.sign(s.order(b, a)),
            'an order that can be trusted',
          );
      assert.deepEqual(
        s.map.stops.filter(id => !inside.some(p => p.id === id)),
        [],
        'only places that are shown have a number',
      );
      if (s.map.next) assert.ok(s.map.stops.includes(s.map.next));
      if (!s.byName) for (const p of inside) assert.notEqual(s.label(p), '', 'a row says how far');
    }
  });
test('a saved trip is searched like the one it came from, from the stop it starts at', async () => {
  const places = await placed();
  const own = {
    ...loop,
    id: 't-0123456789ab',
    name: 'Mine',
    from: '39041',
    savedAt: '2026-01-05T15:00:00.000Z',
    already: [],
  };
  const s = await search(
    {showing: {what: 'trip', id: own.id, from: own.from}, savedTrips: new Map([[own.id, own]])},
    places,
  );
  assert.deepEqual(names(s, places), ['Delaware', 'Van Wert']);
  assert.equal(
    names(await search({showing: {what: 'trip', id: own.id, from: own.from}}, places), places)
      .length,
    3,
    'removed since',
  );
});
