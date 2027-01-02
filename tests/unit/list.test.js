import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listView, rowOf} from '../../app/list/listView.ts';
import {EVERYWHERE} from '../../app/places/search.ts';
import {visit} from './made-up.js';
const place = (id, county, town, more = {}) => ({
  id,
  list: 'courthouse',
  county,
  town,
  name: county,
  called: `${county} County`,
  president: '',
  at: [40, -83],
  visit: null,
  friends: [],
  been: !!more.visit,
  ...more,
});
const adams = place('39001', 'Adams', 'West Union');
const franklin = place('39049', 'Franklin', 'Columbus', {visit: visit('2026-01-02')});
const madison = place('39097', 'Madison', 'London');
const all = [adams, franklin, madison];
const shown = (places, {search = EVERYWHERE, ...look} = {}) =>
  listView(places, search, {tab: 'all', text: '', ready: true, ...look});
const view = (...a) => {
  const {rows, empty} = shown(...a);
  return [rows.map(r => r.name), empty];
};
// Neither near me nor a trip: the list only asks, so any kind of search will do. This
// one goes by how long the name is.
const short = (most, more = {}) => ({
  ...EVERYWHERE,
  byName: false,
  includes: p => p.county.length <= most,
  order: (a, b) => b.county.length - a.county.length,
  label: p => `${p.county.length} letters`,
  ...more,
});

test('a row says what is known about the place', () => {
  assert.deepEqual(rowOf(adams, EVERYWHERE), {
    id: '39001',
    name: 'Adams',
    detail: 'West Union',
    label: '',
    note: '',
    look: '',
    number: '',
  });
  assert.deepEqual(
    rowOf(
      {...adams, visit: visit('2026-01-02', 'Nice', ['p-abc123'])},
      short(9, {number: () => '7'}),
    ),
    {
      id: '39001',
      name: 'Adams',
      detail: 'West Union · notes · 1 photo',
      label: '5 letters',
      note: 'Jan 2, 2026',
      look: 'lit sub',
      number: '7',
    },
  );
  assert.equal(
    rowOf({...adams, visit: visit('2026-01-02', '', ['p-abc123', 'p-abc124'])}, EVERYWHERE).detail,
    'West Union · 2 photos',
  );
});
test('a friend is named where the date would be, or after your own visit', () => {
  const r = rowOf({...adams, friends: [{name: 'Sam'}, {name: 'Alex'}]}, EVERYWHERE);
  assert.deepEqual([r.note, r.detail, r.look], ['Sam and Alex', 'West Union', '']);
  const both = rowOf({...franklin, friends: [{name: 'Sam'}]}, EVERYWHERE);
  assert.deepEqual(
    [both.note, both.detail, both.look],
    ['Jan 2, 2026', 'Columbus · also Sam', 'lit'],
  );
});
test('search looks at the county and the county seat', () => {
  assert.deepEqual(view(all, {text: ' COLUM '}), [['Franklin'], '']);
  assert.deepEqual(view(all, {text: 'mad'}), [['Madison'], '']);
  assert.deepEqual(view(all, {text: 'on'}), [['Adams', 'Madison'], '']);
  assert.deepEqual(view(all, {text: ' Zzz '}), [[], 'No county or county seat matches “Zzz”.']);
});
test('the tabs go by the goal that is switched on, so a friend can count', () => {
  assert.deepEqual(view(all, {tab: 'done'}), [['Franklin'], '']);
  assert.deepEqual(view(all, {tab: 'todo'}), [['Adams', 'Madison'], '']);
  const together = [{...adams, friends: [{name: 'Sam'}], been: true}, franklin, madison];
  assert.deepEqual(view(together, {tab: 'done'})[0], ['Adams', 'Franklin']);
  assert.deepEqual(view(together, {tab: 'todo'})[0], ['Madison']);
});
test('an empty tab says why', () => {
  assert.equal(
    view([adams], {tab: 'done'})[1],
    'No visits yet. Tap a county to log your first one.',
  );
  assert.equal(view([adams], {tab: 'done', ready: false})[1], 'Your visits have not loaded yet.');
  assert.equal(view([franklin], {tab: 'todo'})[1], 'Every courthouse is visited.');
  assert.deepEqual(view([]), [[], ''], 'nothing is said before the map has loaded');
});
test('any search decides which places there are, in what order, and leaves the search box alone', () => {
  assert.deepEqual(view(all, {search: short(9)}), [['Franklin', 'Madison', 'Adams'], '']);
  assert.deepEqual(view(all, {search: short(7)}), [['Madison', 'Adams'], '']);
  assert.deepEqual(view(all, {search: short(9), text: 'adams'})[0], [
    'Franklin',
    'Madison',
    'Adams',
  ]);
  assert.deepEqual(
    all.map(p => p.county),
    ['Adams', 'Franklin', 'Madison'],
    'the list it was given is not reordered',
  );
});
test('a search can say why a tab is empty, and is asked with the tab and whether the visits have loaded', () => {
  const asked = [];
  const search = short(3, {
    empty: (...a) => {
      asked.push(a);
      return 'Too long.';
    },
  });
  assert.equal(view(all, {search})[1], 'Too long.');
  assert.equal(view(all, {search, tab: 'done', ready: false})[1], 'Too long.');
  assert.deepEqual(asked, [
    ['all', true],
    ['done', false],
  ]);
  assert.equal(
    view(all, {search: short(3)})[1],
    'Every courthouse is visited.',
    'or else the usual words',
  );
  assert.deepEqual(view([], {search}), [[], ''], 'nothing is said before the map has loaded');
  assert.equal(
    view(all, {search: short(9, {empty: () => 'Too long.'})})[1],
    '',
    'or when there is something',
  );
});

/* the number on each tab */
const counts = (...a) => shown(...a).counts;
test('each tab is counted, whichever one is open', () => {
  for (const tab of ['all', 'todo', 'done'])
    assert.deepEqual(counts(all, {tab}), {all: 3, todo: 2, done: 1});
  assert.deepEqual(counts([adams]), {all: 1, todo: 1, done: 0}, 'none is 0, not blank');
});
test('a tab counts the goal that is switched on, so a friend can count', () => {
  assert.deepEqual(counts([{...adams, friends: [{name: 'Sam'}], been: true}, franklin, madison]), {
    all: 3,
    todo: 1,
    done: 2,
  });
  assert.deepEqual(counts([{...adams, friends: [{name: 'Sam'}]}, franklin, madison]), {
    all: 3,
    todo: 2,
    done: 1,
  });
});
test('a tab counts only what the search box, or any other search, leaves in the list', () => {
  assert.deepEqual(counts(all, {text: 'on'}), {all: 2, todo: 2, done: 0});
  assert.deepEqual(counts(all, {text: 'zzz'}), {all: 0, todo: 0, done: 0});
  assert.deepEqual(counts(all, {search: short(8)}), {all: 3, todo: 2, done: 1});
  assert.deepEqual(counts(all, {search: short(7)}), {all: 2, todo: 2, done: 0});
  assert.deepEqual(counts(all, {search: short(1)}), {all: 0, todo: 0, done: 0});
  assert.deepEqual(
    counts(all, {search: short(9), text: 'adams'}),
    {all: 3, todo: 2, done: 1},
    'only one of them at a time',
  );
});
test('the number on a tab is always how many rows it opens', () => {
  const some = [
    {...adams, friends: [{name: 'Sam'}], been: true},
    franklin,
    madison,
    place('39041', 'Delaware', 'Delaware'),
  ];
  for (const text of ['', 'a', 'on', 'zzz'])
    for (const search of [EVERYWHERE, short(1), short(7), short(9)])
      for (const tab of ['all', 'todo', 'done'])
        assert.equal(
          counts(some, {text, search})?.[tab],
          shown(some, {tab, text, search}).rows.length,
          JSON.stringify({text, tab}),
        );
});
test('nothing is counted until the visits have loaded', () => {
  assert.equal(counts(all, {ready: false}), null);
  assert.equal(counts([], {ready: false}), null);
  assert.equal(counts([]), null, 'or before the map has');
});
