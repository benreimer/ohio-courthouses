// What your numbers, the badges and the picture of a badge say.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {realSites, visit} from './made-up.js';
const view = () => import('../../app/numbers/numbersView.ts');
const {badgesOf} = await import('../../app/numbers/badges.ts').catch(() => ({}));
const {numbersOf} = await import('../../app/numbers/numbers.ts').catch(() => ({}));
const sites = realSites();
const trips = JSON.parse(fs.readFileSync(new URL('../../app/public/trips.json', import.meta.url)));
const some = (n, day = '2026-03-01') => new Map(sites.slice(0, n).map(s => [s.id, visit(day)]));
const badge = (id, visits) => badgesOf({sites, trips, visits}).find(b => b.id === id);

test('each badge has a title, and no two are the same', async () => {
  const {badgeSays} = await view();
  const titles = badgesOf({sites, trips, visits: new Map()}).map(b => badgeSays(b).title);
  assert.deepEqual(titles, [
    'First courthouse',
    'Ten courthouses',
    'A quarter of Ohio',
    'Halfway',
    'Three quarters of Ohio',
    'All 88 courthouses',
    'All of Central Ohio',
    'All of Northeast Ohio',
    'All of Northwest Ohio',
    'All of Southeast Ohio',
    'All of Southwest Ohio',
    'Five in one day',
    'The four edges of Ohio',
    'Every one from before 1850',
    'Every one built since 1950',
    'Photos at ten courthouses',
  ]);
});
test('one that is earned says when, and one that is not says how far it is', async () => {
  const {badgeSays} = await view();
  const line = (id, n, day) => badgeSays(badge(id, some(n, day))).line;
  assert.equal(line('ten', 10, '2026-11-05'), 'Nov 5, 2026');
  assert.equal(line('ten', 9), '1 to go');
  assert.equal(line('half', 22), '22 to go');
  assert.equal(line('central-ohio', 0), '0 of 14');
  assert.equal(line('one-day', 4), 'Best so far: 4');
  assert.equal(line('one-day', 0), 'None yet');
  assert.equal(line('photos', 20), '0 of 10');
  assert.equal(line('edges', 4), 'Still to see: Jefferson, Lawrence, Preble');
});
test('the earned ones come first, the latest at the top, and the others keep their order', async () => {
  const {badgesInOrder} = await view();
  const visits = some(10, '2026-03-01');
  visits.set(sites[0].id, visit('2025-01-01'));
  const ids = badgesInOrder(badgesOf({sites, trips, visits})).map(b => b.id);
  assert.deepEqual(ids.slice(0, 4), ['ten', 'one-day', 'first', 'quarter']);
  assert.equal(ids.length, 16);
});
test('the picture says what it is for, how much that was, and when', async () => {
  const {pictureSays} = await view();
  const says = (id, visits) => pictureSays(badge(id, visits), 88);
  assert.deepEqual(says('half', some(50, '2026-11-05')), {
    title: 'Halfway',
    fact: '44 of 88 courthouses',
    date: 'Nov 5, 2026',
    name: 'ohio-courthouses-half.png',
  });
  assert.equal(says('first', some(1)).fact, '1 of 88 courthouses');
  assert.equal(says('one-day', some(6)).fact, '6 courthouses');
  const every = some(88);
  assert.equal(says('central-ohio', every).fact, '14 of 14 courthouses');
  assert.equal(says('edges', every).fact, 'North, south, east and west');
  assert.equal(says('before-1850', every).fact, '5 of 5 courthouses');
});
test('the numbers at the top: what they are, and where or when', async () => {
  const {tilesOf} = await view();
  const visits = new Map([
    ...some(3, '2026-05-02'),
    [sites.find(s => s.county === 'Seneca').id, visit('2026-07-04')],
  ]);
  assert.deepEqual(
    tilesOf(numbersOf({sites, list: 'courthouse', drives: new Map(), trips, visits})),
    [
      {label: 'Visited', value: '4 of 88', small: '84 to go'},
      {label: 'Most in one day', value: '3', small: 'May 2, 2026'},
      {label: 'First visit', value: 'May 2, 2026', small: 'Adams and 2 others'},
      {label: 'Latest visit', value: 'Jul 4, 2026', small: 'Seneca'},
      {label: 'Oldest so far', value: '1882', small: 'Allen'},
      {label: 'Newest so far', value: '2018', small: 'Seneca'},
    ],
  );
  assert.deepEqual(
    tilesOf(numbersOf({sites, list: 'courthouse', drives: new Map(), trips, visits: new Map()})),
    [],
  );
  assert.equal(
    tilesOf(numbersOf({sites, list: 'courthouse', drives: new Map(), trips, visits: some(88)}))[0]
      .small,
    'Every one',
  );
});
test('a region goes by its short name beside its bar', async () => {
  const {barsOf} = await view();
  const {groups, years} = barsOf(
    numbersOf({
      sites,
      list: 'courthouse',
      drives: new Map(),
      trips,
      visits: some(88, '2026-05-02'),
    }),
  );
  assert.deepEqual(groups[0], {label: 'Central', part: 1, text: '14 of 14'});
  assert.deepEqual(years, [{label: '2026', part: 1, text: '88'}]);
});
test('a president goes by the last name, and two with the same one also by their initials', async () => {
  const {barsOf} = await view();
  const counted = {sites, drives: new Map(), trips, visits: new Map()};
  const labels = list => barsOf(numbersOf({...counted, list})).groups.map(g => g.label);
  assert.deepEqual(labels('presidential'), [
    'W. H. Harrison',
    'Grant',
    'Hayes',
    'Garfield',
    'B. Harrison',
    'McKinley',
    'Taft',
    'Harding',
  ]);
  assert.deepEqual(labels('courthouse').slice(0, 2), ['Central', 'Northeast']);
});
