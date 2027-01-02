// What the shared data says about each county: used by the map, the list and the counts alike.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sites, visit} from './made-up.js';
const load = () => import('../../app/places/places.ts');
const pal = (id, name, color, ...codes) => [
  id,
  {
    id,
    name,
    color,
    owner: '',
    mergedAt: '',
    visits: Object.fromEntries(
      codes.map(c => [c, {visitedOn: '2026-01-05', notes: '', photoIds: []}]),
    ),
  },
];
const data = o => ({
  sites,
  list: 'courthouse',
  visits: new Map([
    ['39001', visit('2026-01-02')],
    ['39041-2', visit('2026-01-03')],
  ]),
  friends: new Map([
    pal('f-1', 'Sam', 'gold', '39041', '39001'),
    pal('f-2', 'Alex', 'pink', '39041', '39161-2'),
  ]),
  goal: 'mine',
  ...o,
});

test('each county carries your visit, the friends who have been, and whether it counts', async () => {
  const {placesOf} = await load();
  const [adams, delaware, vanWert] = placesOf(data());
  assert.deepEqual(adams, {
    id: '39001',
    list: 'courthouse',
    in: '39001',
    county: 'Adams',
    town: 'West Union',
    name: 'Adams',
    called: 'Adams County',
    president: '',
    at: [40, -83],
    visit: visit('2026-01-02'),
    friends: [{name: 'Sam', color: 'gold'}],
    been: true,
    last: '2026-01-02',
  });
  assert.deepEqual(
    [delaware.visit, delaware.friends, delaware.been],
    [
      null,
      [
        {name: 'Sam', color: 'gold'},
        {name: 'Alex', color: 'pink'},
      ],
      false,
    ],
    'the second building is not the county',
  );
  assert.deepEqual([vanWert.friends, vanWert.been], [[], false]);
});
test('the last day anyone who counts was there, for what has happened since a trip was saved', async () => {
  const {placesOf} = await load();
  const last = o => placesOf(data(o)).map(p => p.last);
  assert.deepEqual(last(), ['2026-01-02', '', ''], 'only yours');
  assert.deepEqual(last({goal: 'all'}), ['2026-01-05', '2026-01-05', ''], 'or whoever came last');
});
test('with the shared goal on, a friend counts, but only while there are friends', async () => {
  const {placesOf, together} = await load();
  assert.deepEqual(
    placesOf(data({goal: 'all'})).map(p => p.been),
    [true, true, false],
  );
  assert.equal(together(data({goal: 'all'})), true);
  assert.equal(together(data({goal: 'all', friends: new Map()})), false);
  assert.equal(together(data()), false);
});
test('the counts: yours, together, and whichever goal is on', async () => {
  const {placesOf, totals} = await load();
  assert.deepEqual(totals(placesOf(data())), {mine: 1, together: 2, goal: 1});
  assert.deepEqual(totals(placesOf(data({goal: 'all'}))), {mine: 1, together: 2, goal: 2});
  assert.deepEqual(totals(placesOf(data({friends: new Map()}))), {mine: 1, together: 1, goal: 1});
});
test('one friend can be shown alone, and then only their visits count with yours', async () => {
  const {placesOf, shownFriends, together, totals} = await load();
  const alex = data({showFriend: 'f-2', goal: 'all'});
  assert.deepEqual(
    shownFriends(alex).map(p => p.name),
    ['Alex'],
  );
  assert.deepEqual(
    placesOf(alex).map(p => [p.friends.map(f => f.name), p.been]),
    [
      [[], true],
      [['Alex'], true],
      [[], false],
    ],
  );
  assert.deepEqual(totals(placesOf(alex)), {mine: 1, together: 2, goal: 2});
  assert.equal(together(alex), true);
  for (const showFriend of ['', 'f-9'])
    assert.deepEqual(
      shownFriends(data({showFriend})).map(p => p.name),
      ['Sam', 'Alex'],
      'everyone, also when the one who was picked is gone',
    );
});
test('with only yours shown, no friend is on the map or counts, whichever goal is on', async () => {
  const {placesOf, shownFriends, together, totals} = await load();
  const mine = data({showFriend: 'mine', goal: 'all'});
  assert.deepEqual(shownFriends(mine), []);
  assert.equal(together(mine), false);
  const places = placesOf(mine);
  assert.deepEqual(
    places.map(p => [p.friends, p.been, p.last]),
    [
      [[], true, '2026-01-02'],
      [[], false, ''],
      [[], false, ''],
    ],
  );
  assert.deepEqual(totals(places), {mine: 1, together: 1, goal: 1});
});
