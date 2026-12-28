import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gap, far, mi, cap, clean, nearest, findTowns, known, full, about, route} from '../../docs/logic.js';
import {by, adams, delaware} from './made-up.js';
const towns = JSON.parse(fs.readFileSync(new URL('../../docs/towns.json', import.meta.url)));
const COLUMBUS = [39.9612, -82.9988], CLEVELAND = [41.4993, -81.6944];

test('distances are straight-line miles', () => {
  const d = gap(...COLUMBUS, ...CLEVELAND);
  assert.ok(d > 124 && d < 128, `Columbus to Cleveland came out as ${d}`);
  assert.equal(gap(...COLUMBUS, ...COLUMBUS), 0);
  assert.ok(Math.abs(d - gap(...CLEVELAND, ...COLUMBUS)) < 1e-9, 'same both ways');
  assert.ok(Math.abs(gap(40, -83, 41, -83) - 69.1) < .1, 'one degree north is about 69 miles');
});
test('distances in words', () => {
  assert.deepEqual([.4, 1, 1.4, 1.6, 23.5].map(far), ['Less than a mile', '1 mile', '1 mile', '2 miles', '24 miles']);
  assert.deepEqual([.4, 1, 23.5].map(mi), ['Under 1 mi', '1 mi', '24 mi']);
  assert.equal(cap('where you are'), 'Where you are');
});
test('a saved starting point comes back as it was', () => {
  const v = {on: true, miles: 30, lat: 40, lng: -83, label: 'Delaware', gps: false, setAt: ''};
  assert.deepEqual(clean(v), v);
});
test('an odd saved starting point is put right, not trusted', () => {
  for (const bad of [null, undefined, 'x', 5]) assert.equal(clean(bad), null);
  for (const miles of [0, 301, -5, '50', NaN]) assert.equal(clean({miles}).miles, 50, `miles ${miles}`);
  assert.equal(clean({miles: 12.6}).miles, 13);
  assert.equal('lat' in clean({on: true, miles: 50, lat: 28.5, lng: -81.4}), false, 'Florida is not kept');
  assert.equal(clean({lat: 40, lng: -83, label: ''}).label, 'your spot');
  assert.equal(clean({lat: 40, lng: -83, label: 'x'.repeat(200)}).label.length, 80);
  assert.equal(clean({on: 'yes'}).on, false);
  assert.equal(clean({lat: 40, lng: -83, setAt: 'nope'}).setAt, '');
});
test('the nearest town', () => {
  assert.equal(nearest(towns, ...COLUMBUS), 'Columbus');
  assert.equal(nearest(towns, 41.04, -83.65), 'Findlay');
  assert.equal(nearest([], ...COLUMBUS), '');
});
test('town search forgives how people type', () => {
  const first = s => findTowns(towns, s)[0]?.[0];
  for (const s of ['findlay', 'Findlay', ' FINDLAY ', 'findlay oh', 'Findlay, OH', 'findlay, ohio']) assert.equal(first(s), 'Findlay', s);
  assert.equal(first('mt vernon'), 'Mount Vernon'); assert.equal(first('Saint Marys'), first('St. Marys')); assert.match(first('Saint Marys'), /^St\.? Marys$/);
});
test('town search puts names that start with the text first, five at most', () => {
  const hits = findTowns(towns, 'co').map(t => t[0]);
  assert.equal(hits.length, 5); for (const h of hits) assert.match(h, /^co/i);
  assert.equal(findTowns(towns, ''), null); assert.equal(findTowns(towns, '  12 '), null); assert.deepEqual(findTowns(towns, 'zzzz'), []);
});
test('only real counties, and their second buildings, are accepted', () => {
  assert.equal(known('39001', by), true); assert.equal(known('39041-2', by), true);
  for (const bad of ['39002', '39002-2', '39001-3', '']) assert.equal(known(bad, by), false, bad);
});
test('addresses and directions', () => {
  assert.equal(full(adams.main), '1 Main St, West Union, OH 43000');
  const a = '1%20Main%20St%2C%20West%20Union%2C%20OH%2043000';
  assert.equal(route('apple', adams.main), 'https://maps.apple.com/?daddr=' + a);
  assert.equal(route('google', adams.main), 'https://www.google.com/maps/dir/?api=1&destination=' + a);
  assert.equal(route('waze', adams.main), 'https://waze.com/ul?navigate=yes&q=' + a);
  assert.equal(about(adams.main), 'Built 1900.'); assert.equal(about(delaware.also[0]), 'Courts.');
});
