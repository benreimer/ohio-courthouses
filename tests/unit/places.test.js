import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {buildingFacts, directionsLink, fullAddress, isMapsApp} from '../../app/directions.ts';
import * as directions from '../../app/directions.ts';
import {
  cleanNear,
  findTowns,
  milesBetween,
  milesInWords,
  nearestTown,
  shortMiles,
} from '../../app/distance.ts';
import {capitalized} from '../../app/nearView.ts';
import {adams, delaware} from './made-up.js';
const towns = JSON.parse(fs.readFileSync(new URL('../../app/towns.json', import.meta.url)));
const COLUMBUS = [39.9612, -82.9988];
const CLEVELAND = [41.4993, -81.6944];

test('distances are straight-line miles', () => {
  const d = milesBetween(...COLUMBUS, ...CLEVELAND);
  assert.ok(d > 124 && d < 128, `Columbus to Cleveland came out as ${d}`);
  assert.equal(milesBetween(...COLUMBUS, ...COLUMBUS), 0);
  assert.ok(Math.abs(d - milesBetween(...CLEVELAND, ...COLUMBUS)) < 1e-9, 'same both ways');
  assert.ok(
    Math.abs(milesBetween(40, -83, 41, -83) - 69.1) < 0.1,
    'one degree north is about 69 miles',
  );
});
test('distances in words', () => {
  assert.deepEqual([0.4, 1, 1.4, 1.6, 23.5].map(milesInWords), [
    'Less than a mile',
    '1 mile',
    '1 mile',
    '2 miles',
    '24 miles',
  ]);
  assert.deepEqual([0.4, 1, 23.5].map(shortMiles), ['Under 1 mi', '1 mi', '24 mi']);
  assert.equal(capitalized('where you are'), 'Where you are');
});
test('a saved starting point comes back as it was', () => {
  const v = {on: true, miles: 30, lat: 40, lng: -83, label: 'Delaware', gps: false, setAt: ''};
  assert.deepEqual(cleanNear(v), v);
});
test('an odd saved starting point is put right, not trusted', () => {
  for (const bad of [null, undefined, 'x', 5]) assert.equal(cleanNear(bad), null);
  for (const miles of [0, 301, -5, '50', NaN])
    assert.equal(cleanNear({miles}).miles, 50, `miles ${miles}`);
  assert.equal(cleanNear({miles: 12.6}).miles, 13);
  assert.equal(
    'lat' in cleanNear({on: true, miles: 50, lat: 28.5, lng: -81.4}),
    false,
    'Florida is not kept',
  );
  assert.equal(cleanNear({lat: 40, lng: -83, label: ''}).label, 'your spot');
  assert.equal(cleanNear({lat: 40, lng: -83, label: 'x'.repeat(200)}).label.length, 80);
  assert.equal(cleanNear({on: 'yes'}).on, false);
  assert.equal(cleanNear({lat: 40, lng: -83, setAt: 'nope'}).setAt, '');
});
test('the nearest town', () => {
  assert.equal(nearestTown(towns, ...COLUMBUS), 'Columbus');
  assert.equal(nearestTown(towns, 41.04, -83.65), 'Findlay');
  assert.equal(nearestTown([], ...COLUMBUS), '');
});
test('town search forgives how people type', () => {
  const first = s => findTowns(towns, s)[0]?.[0];
  for (const s of ['findlay', 'Findlay', ' FINDLAY ', 'findlay oh', 'Findlay, OH', 'findlay, ohio'])
    assert.equal(first(s), 'Findlay', s);
  assert.equal(first('mt vernon'), 'Mount Vernon');
  assert.equal(first('Saint Marys'), first('St. Marys'));
  assert.match(first('Saint Marys'), /^St\.? Marys$/);
});
test('town search puts names that start with the text first, five at most', () => {
  const hits = findTowns(towns, 'co').map(t => t[0]);
  assert.equal(hits.length, 5);
  for (const h of hits) assert.match(h, /^co/i);
  assert.equal(findTowns(towns, ''), null);
  assert.equal(findTowns(towns, '  12 '), null);
  assert.deepEqual(findTowns(towns, 'zzzz'), []);
});
test('addresses and directions', () => {
  assert.equal(fullAddress(adams.main), '1 Main St, West Union, OH 43000');
  const a = '1%20Main%20St%2C%20West%20Union%2C%20OH%2043000';
  assert.equal(directionsLink('apple', adams.main), 'https://maps.apple.com/?daddr=' + a);
  assert.equal(
    directionsLink('google', adams.main),
    'https://www.google.com/maps/dir/?api=1&destination=' + a,
  );
  assert.equal(directionsLink('waze', adams.main), 'https://waze.com/ul?navigate=yes&q=' + a);
  assert.equal(buildingFacts(adams.main), 'Built 1900.');
  assert.equal(buildingFacts(delaware.also[0]), 'Courts.');
});
test('the maps apps to choose from: each has a name to show and a link that opens it', () => {
  assert.deepEqual(
    directions.MAPS_APPS.map(a => [a.id, a.name]),
    [
      ['apple', 'Apple Maps'],
      ['google', 'Google Maps'],
      ['waze', 'Waze'],
    ],
  );
  for (const {id} of directions.MAPS_APPS) {
    assert.equal(isMapsApp(id), true);
    assert.match(directionsLink(id, adams.main), /^https:/);
  }
  for (const x of ['', 'bing', 'toString', null, 1]) assert.equal(isMapsApp(x), false, String(x));
});
