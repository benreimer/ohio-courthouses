// What the shared data says about each county: used by the map, the list and the counts alike.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {counties, visit} from './made-up.js';
const load = () => import('../../app/places.ts');
const pal = (id, name, ...codes) => [
  id,
  {
    id,
    name,
    owner: '',
    mergedAt: '',
    visits: Object.fromEntries(
      codes.map(c => [c, {visitedOn: '2026-01-05', notes: '', photoIds: []}]),
    ),
  },
];
const data = o => ({
  counties,
  visits: new Map([
    ['39001', visit('2026-01-02')],
    ['39041-2', visit('2026-01-03')],
  ]),
  friends: new Map([pal('f-1', 'Sam', '39041', '39001'), pal('f-2', 'Alex', '39041', '39161-2')]),
  goal: 'mine',
  ...o,
});

test('each county carries your visit, the friends who have been, and whether it counts', async () => {
  const {placesOf} = await load();
  const [adams, delaware, vanWert] = placesOf(data());
  assert.deepEqual(adams, {
    id: '39001',
    county: 'Adams',
    seat: 'West Union',
    at: [40, -83],
    visit: visit('2026-01-02'),
    friends: ['Sam'],
    been: true,
    last: '2026-01-02',
  });
  assert.deepEqual(
    [delaware.visit, delaware.friends, delaware.been],
    [null, ['Sam', 'Alex'], false],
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
  const {totals} = await load();
  assert.deepEqual(totals(data()), {mine: 1, together: 2, goal: 1});
  assert.deepEqual(totals(data({goal: 'all'})), {mine: 1, together: 2, goal: 2});
  assert.deepEqual(totals(data({friends: new Map()})), {mine: 1, together: 1, goal: 1});
});
