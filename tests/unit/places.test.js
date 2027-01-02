import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildingFacts,
  directionsLink,
  fullAddress,
  isMapsApp,
} from '../../app/places/directions.ts';
import * as directions from '../../app/places/directions.ts';
import {
  cleanNear,
  findTowns,
  milesBetween,
  milesInWords,
  nearestTown,
  shortMiles,
} from '../../app/places/distance.ts';
import {capitalized} from '../../app/near/nearView.ts';
import {adams, delaware} from './made-up.js';
const towns = JSON.parse(fs.readFileSync(new URL('../../app/public/towns.json', import.meta.url)));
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
  assert.equal(buildingFacts(adams.main), 'Built 1900.');
  assert.equal(buildingFacts(delaware.also[0]), 'Courts.');
});
test('Google Maps gets the ID of the building beside the address, so it has nothing to read wrong', () => {
  const main = {...adams.main, google: 'ChIJ-adams'};
  const q = link => new URL(link).searchParams;
  const street = '1 Main St, West Union, OH 43000';
  const one = q(directionsLink('google', main));
  assert.equal(
    one.get('destination'),
    street,
    'what the app shows, and what counts without the ID',
  );
  assert.equal(one.get('destination_place_id'), 'ChIJ-adams');
  // the same with several stops: one ID for each on the way, in the same order
  const stops = ['a', 'b', 'c'].map(google => ({...adams.main, google}));
  const several = (app, left, end = null) => q(directions.severalLink(app, left, end).href);
  const all = several('google', stops);
  assert.equal(all.get('waypoint_place_ids'), 'a|b');
  assert.equal(all.get('destination_place_id'), 'c');
  // a town at the end has no ID, and it doesn't get the one of the last courthouse
  const on = several('google', stops, END);
  assert.equal(on.get('destination'), 'Cleveland, OH');
  assert.equal(on.get('waypoint_place_ids'), 'a|b|c');
  assert.equal(on.has('destination_place_id'), false);
  // they go by their order, so with one missing the others would name the wrong places
  const gap = several('google', [stops[0], adams.main, stops[2]]);
  assert.equal(gap.has('waypoint_place_ids'), false);
  assert.equal(gap.get('destination_place_id'), 'c');
  // the other apps have no use for it
  for (const link of [
    directionsLink('apple', main),
    several('apple', stops),
    directionsLink('waze', main),
  ])
    assert.doesNotMatch(String(link), /place|ChIJ/);
});
test('Waze gets the position, because it has no IDs', () => {
  const q = b => [...new URL(directionsLink('waze', b)).searchParams];
  assert.deepEqual(q({...adams.main, at: [38.79487, -83.54585]}), [
    ['ll', '38.79487,-83.54585'],
    ['navigate', 'yes'],
  ]);
  // the second building of a county has an address and no position
  const {at, ...other} = adams.main;
  assert.ok(at);
  assert.deepEqual(q(other), [
    ['q', fullAddress(other)],
    ['navigate', 'yes'],
  ]);
});
/* ---------- several stops at once ---------- */
const streets = n =>
  Array.from({length: n}, (_, i) => ({...adams.main, street: `${i + 1} Main St`}));
const many = (app, n, end = null) => directions.severalLink(app, streets(n), end);
const end = (town, spot = false) => ({lat: CLEVELAND[0], lng: CLEVELAND[1], town, spot});
const END = end('Cleveland');
// where a link leads to, in order, the last one too
function placesIn(href) {
  const q = new URL(href).searchParams;
  const on = href.includes('apple') ? q.getAll('waypoint') : q.get('waypoints').split('|');
  return [...on, q.get('destination')];
}
test('several stops open in one go, in their order, from where the phone is', () => {
  const street = i => `${i} Main St, West Union, OH 43000`;
  for (const [app, name, start] of [
    ['apple', 'Apple Maps', 'https://maps.apple.com/directions?mode=driving&destination='],
    [
      'google',
      'Google Maps',
      'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=',
    ],
  ]) {
    const {href, ...rest} = many(app, 3);
    assert.deepEqual(rest, {name, stops: 3, end: false});
    assert.ok(href.startsWith(start), href);
    assert.doesNotMatch(href, /source|origin|saddr|[ |]/);
    assert.deepEqual(placesIn(href), [1, 2, 3].map(street));
    const on = many(app, 2, END);
    assert.deepEqual([on.stops, on.end], [2, true]);
    assert.deepEqual(placesIn(on.href), [street(1), street(2), 'Cleveland, OH']);
  }
});
test('a town at the end goes by its name, and a spot by its position', () => {
  // the middle of a town can be a place nobody can drive to
  const last = e => placesIn(many('google', 2, e).href).at(-1);
  assert.equal(last(end('Pittsburgh, PA')), 'Pittsburgh, PA', 'some names have the state');
  const at = CLEVELAND.join();
  assert.equal(last(end('Cleveland', true)), at, 'only close to the town');
  assert.equal(last(end('', true)), at);
  assert.equal(last({...end('', true), lat: CLEVELAND[0] + 1e-7}), at, 'to the yard is enough');
  assert.equal(last(end('Oakwood (near Cleveland)')), at, 'there are two of them');
});
test('ten places go together at most, and the end is never left over on its own', () => {
  const taken = (n, end) => {
    const {stops, end: on, href} = many('google', n, end);
    assert.equal(placesIn(href).length, stops + (on ? 1 : 0));
    assert.ok(placesIn(href).length <= 10 && href.length < 2048);
    return [stops, on];
  };
  assert.deepEqual(taken(10), [10, false]);
  assert.deepEqual(taken(16), [10, false]);
  assert.deepEqual(taken(9, END), [9, true]);
  assert.deepEqual(taken(10, END), [9, false], 'or nothing would lead to the end any more');
  assert.deepEqual(taken(11, END), [10, false]);
  assert.deepEqual(taken(1, END), [1, true]);
});
test('with one place to go to, or an app that takes no more than one, there is no such link', () => {
  for (const app of ['apple', 'google']) assert.equal(many(app, 1), null);
  assert.equal(many('google', 0, END), null, 'the trip is finished');
  assert.equal(many('waze', 5), null);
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

// "Spiegel Grove, Fremont, OH 43420" is all the address the Hayes site has, and Apple Maps took it
// for the middle of the ZIP code
test('Apple Maps gets the position of a place whose address has no house number', () => {
  const list = JSON.parse(
    fs.readFileSync(new URL('../../app/public/presidential.json', import.meta.url), 'utf8'),
  );
  const [hayes, taft] = ['oh-hayes-library', 'oh-taft-home'].map(
    id => list.find(s => s.id === id).main,
  );
  assert.equal(
    directionsLink('apple', hayes),
    'https://maps.apple.com/?daddr=' + encodeURIComponent(hayes.at.join()),
  );
  assert.match(directionsLink('apple', taft), /daddr=2038%20Auburn/);
  assert.match(
    directions.severalLink('apple', [taft, hayes], null).href,
    /&destination=41\.34155%2C-83\.12863&waypoint=2038%20Auburn/,
  );
  assert.match(directionsLink('google', hayes), /destination=Spiegel%20Grove%2C%20Fremont/);
});
