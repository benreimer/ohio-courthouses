import {test} from 'node:test';
import assert from 'node:assert/strict';
import {listView, rowOf} from '../../app/listView.ts';
import {visit} from './made-up.js';
const place = (id, county, seat, more = {}) => ({id, county, seat, visit: null, friends: [], been: !!more.visit, miles: null, ...more});
const adams = place('39001', 'Adams', 'West Union'), franklin = place('39049', 'Franklin', 'Columbus', {visit: visit('2026-01-02')}), madison = place('39097', 'Madison', 'London'), all = [adams, franklin, madison];
const view = (places, search = {}) => { const {rows, empty} = listView(places, {tab: 'all', text: '', within: null, ready: true, ...search}); return [rows.map(r => r.name), empty]; };

test('a row says what is known about the place', () => {
  assert.deepEqual(rowOf(adams), {id: '39001', name: 'Adams', detail: 'West Union', distance: '', note: '', look: '', stop: ''});
  assert.deepEqual(rowOf({...adams, visit: visit('2026-01-02', 'Nice', ['p-abc123']), miles: 12.4}), {id: '39001', name: 'Adams', detail: 'West Union · notes · 1 photo', distance: '12 mi', note: 'Jan 2, 2026', look: 'lit near', stop: ''});
  assert.equal(rowOf({...adams, visit: visit('2026-01-02', '', ['p-abc123', 'p-abc124'])}).detail, 'West Union · 2 photos');
});
test('a friend is named where the date would be, or after your own visit', () => {
  const r = rowOf({...adams, friends: ['Sam', 'Alex']}); assert.deepEqual([r.note, r.detail, r.look], ['Sam and Alex', 'West Union', '']);
  const both = rowOf({...franklin, friends: ['Sam']}); assert.deepEqual([both.note, both.detail, both.look], ['Jan 2, 2026', 'Columbus · also Sam', 'lit']);
});
test('search looks at the county and the county seat', () => {
  assert.deepEqual(view(all, {text: ' COLUM '}), [['Franklin'], '']); assert.deepEqual(view(all, {text: 'mad'}), [['Madison'], '']); assert.deepEqual(view(all, {text: 'on'}), [['Adams', 'Madison'], '']);
  assert.deepEqual(view(all, {text: ' Zzz '}), [[], 'No county or county seat matches “Zzz”.']);
});
test('the tabs go by the goal that is switched on, so a friend can count', () => {
  assert.deepEqual(view(all, {tab: 'done'}), [['Franklin'], '']); assert.deepEqual(view(all, {tab: 'todo'}), [['Adams', 'Madison'], '']);
  const together = [{...adams, friends: ['Sam'], been: true}, franklin, madison]; assert.deepEqual(view(together, {tab: 'done'})[0], ['Adams', 'Franklin']); assert.deepEqual(view(together, {tab: 'todo'})[0], ['Madison']);
});
test('an empty tab says why', () => {
  assert.equal(view([adams], {tab: 'done'})[1], 'No visits yet. Tap a county to log your first one.'); assert.equal(view([adams], {tab: 'done', ready: false})[1], 'Your visits have not loaded yet.');
  assert.equal(view([franklin], {tab: 'todo'})[1], 'Every courthouse is visited.'); assert.deepEqual(view([]), [[], ''], 'nothing is said before the map has loaded');
});
test('near me sorts by distance, stops at the edge, and leaves the search alone', () => {
  const near = [{...adams, miles: 60}, {...franklin, miles: 3}, {...madison, miles: 25}];
  assert.deepEqual(view(near, {within: 50}), [['Franklin', 'Madison'], '']); assert.deepEqual(view(near, {within: 25})[0], ['Franklin', 'Madison']); assert.deepEqual(view(near, {within: 24.9})[0], ['Franklin']);
  assert.deepEqual(view(near, {within: 100, text: 'adams'})[0], ['Franklin', 'Madison', 'Adams']); assert.deepEqual(near.map(p => p.county), ['Adams', 'Franklin', 'Madison'], 'the list it was given is not reordered');
});
test('near me says what is left when nothing is in range', () => {
  const near = [{...adams, miles: 60}, {...franklin, miles: 3}, {...madison, miles: 25.4}];
  assert.deepEqual(view(near, {within: 10, tab: 'todo'}), [[], 'Nothing left to visit in this range. The closest one left is Madison County, 25 miles away.']);
  assert.deepEqual(view(near.slice(0, 1), {within: 10, tab: 'done'}), [[], 'No visits in this range yet.']); assert.deepEqual(view([{...franklin, miles: 90}], {within: 10}), [[], 'Every courthouse is visited.']);
});

/* the number on each tab */
const counts = (places, search = {}) => listView(places, {tab: 'all', text: '', within: null, ready: true, ...search}).counts;
test('each tab is counted, whichever one is open', () => {
  for (const tab of ['all', 'todo', 'done']) assert.deepEqual(counts(all, {tab}), {all: 3, todo: 2, done: 1});
  assert.deepEqual(counts([adams]), {all: 1, todo: 1, done: 0}, 'none is 0, not blank');
});
test('a tab counts the goal that is switched on, so a friend can count', () => {
  assert.deepEqual(counts([{...adams, friends: ['Sam'], been: true}, franklin, madison]), {all: 3, todo: 1, done: 2}); assert.deepEqual(counts([{...adams, friends: ['Sam']}, franklin, madison]), {all: 3, todo: 2, done: 1});
});
test('a tab counts only what a search or near me leaves in the list', () => {
  assert.deepEqual(counts(all, {text: 'on'}), {all: 2, todo: 2, done: 0}); assert.deepEqual(counts(all, {text: 'zzz'}), {all: 0, todo: 0, done: 0});
  const near = [{...adams, miles: 60}, {...franklin, miles: 3}, {...madison, miles: 25}]; assert.deepEqual(counts(near, {within: 25}), {all: 2, todo: 1, done: 1}); assert.deepEqual(counts(near, {within: 1}), {all: 0, todo: 0, done: 0});
  assert.deepEqual(counts(near, {within: 100, text: 'adams'}), {all: 3, todo: 2, done: 1}, 'near me has no search box');
});
test('the number on a tab is always how many rows it opens', () => {
  const near = [{...adams, miles: 60, friends: ['Sam'], been: true}, {...franklin, miles: 3}, {...madison, miles: 25}, place('39041', 'Delaware', 'Delaware')];
  for (const text of ['', 'a', 'on', 'zzz']) for (const within of [null, 1, 25, 300]) for (const tab of ['all', 'todo', 'done'])
    assert.equal(counts(near, {text, within})?.[tab], listView(near, {tab, text, within, ready: true}).rows.length, JSON.stringify({text, within, tab}));
});
test('nothing is counted until the visits have loaded', () => {
  assert.equal(counts(all, {ready: false}), null); assert.equal(counts([], {ready: false}), null); assert.equal(counts([]), null, 'or before the map has');
});
