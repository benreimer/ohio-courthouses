// What the shared data says about each county: used by the map, the list and the counts alike.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {counties, visit} from './made-up.js';
const load = () => import('../../app/places.ts');
const pal = (id, name, ...codes) => [id, {id, name, owner: '', mergedAt: '', visits: Object.fromEntries(codes.map(c => [c, {visitedOn: '2026-01-05', notes: '', photoIds: []}]))}];
const data = o => ({counties, visits: new Map([['39001', visit('2026-01-02')], ['39041-2', visit('2026-01-03')]]), friends: new Map([pal('f-1', 'Sam', '39041', '39001'), pal('f-2', 'Alex', '39041', '39161-2')]), goal: 'mine', near: {on: false, miles: 50}, ...o});

test('each county carries your visit, the friends who have been, and whether it counts', async () => {
  const {placesOf} = await load(), [adams, delaware, vanWert] = placesOf(data()); assert.deepEqual(adams, {id: '39001', county: 'Adams', seat: 'West Union', visit: visit('2026-01-02'), friends: ['Sam'], been: true, miles: null, stop: null});
  assert.deepEqual([delaware.visit, delaware.friends, delaware.been], [null, ['Sam', 'Alex'], false], 'the second building is not the county'); assert.deepEqual([vanWert.friends, vanWert.been], [[], false]);
});
test('with the shared goal on, a friend counts, but only while there are friends', async () => {
  const {placesOf, together} = await load(); assert.deepEqual(placesOf(data({goal: 'all'})).map(p => p.been), [true, true, false]); assert.equal(together(data({goal: 'all'})), true); assert.equal(together(data({goal: 'all', friends: new Map()})), false); assert.equal(together(data()), false);
});
test('distances are there only when near me is on and has a starting point', async () => {
  const {placesOf, nearing} = await load(), here = {lat: 40, lng: -83}; assert.deepEqual(placesOf(data({near: {on: true, miles: 50, ...here}})).map(p => p.miles), [0, 0, 0]); assert.ok(placesOf(data({near: {on: true, miles: 50, lat: 41, lng: -83}}))[0].miles > 68);
  for (const near of [{on: false, miles: 50, ...here}, {on: true, miles: 50}]) { assert.equal(nearing(near), false); assert.deepEqual(placesOf(data({near})).map(p => p.miles), [null, null, null]); }
});
test('the counts: yours, together, and whichever goal is on', async () => {
  const {totals} = await load(); assert.deepEqual(totals(data()), {mine: 1, together: 2, goal: 1}); assert.deepEqual(totals(data({goal: 'all'})), {mine: 1, together: 2, goal: 2}); assert.deepEqual(totals(data({friends: new Map()})), {mine: 1, together: 1, goal: 1});
});
