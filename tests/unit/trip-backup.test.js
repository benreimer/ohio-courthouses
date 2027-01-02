// What of a saved trip goes in a backup. The file can go to friends, so it never says where someone
// started or ended, only which town that is closest to.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AROUND} from '../../app/places/ohio.ts';
import {saved} from './made-up.js';
const load = () => import('../../app/backup/tripBackup.ts');
const roads = () => import('../../app/routing/roadLine.ts');

// a spot of someone's own, and another one
const HOME = [39.9612, -82.9988];
const LAKE = [41.4993, -81.6944];
const [DELAWARE, FINDLAY] = [
  [40.3, -83.07],
  [41.04, -83.65],
];
const towns = [
  ['Bexley', 39.9, -82.9],
  ['Lakewood', 41.5, -81.8],
  ['Marion', 40.6, -83.1],
];
const byId = new Map(
  [
    ['39041', DELAWARE],
    ['39063', FINDLAY],
  ].map(([id, at]) => [id, {id, main: {at}}]),
);
const end = ([lat, lng], town, spot) => ({lat, lng, town, spot});
// through both courthouses
const line = [HOME, [40.1, -83], DELAWARE, [40.6, -83.1], FINDLAY, [41.3, -83], LAKE];
const oneWay = (from, to, more = {}) => {
  const {hours, ...trip} = saved({
    from: '39041',
    stops: [
      ['39041', 61.3, 70.2],
      ['39063', 118.4, 133.3],
    ],
    way: {from, to, first: [26.4, 38.1], line},
    ...more,
  });
  return trip;
};
const toBackup = async trip => (await load()).tripForBackup(trip, {towns, byId});
const town = i => end(towns[i].slice(1), towns[i][0], false);
const home = end(HOME, 'Bexley', true);
const lake = end(LAKE, 'Lakewood', true);

test('a trip without a spot of your own goes in as it is, apart from when it last changed here', async () => {
  const loop = saved({days: 8, already: ['39161']});
  const {updatedAt, ...rest} = loop;
  assert.ok(updatedAt);
  assert.deepEqual(await toBackup(loop), rest);
  const between = oneWay(town(0), town(1));
  const {updatedAt: _, ...same} = between;
  assert.deepEqual(await toBackup(between), same, 'towns are nobody’s own');
});
test('a start of your own is the closest town, and the road to the first stop is gone', async () => {
  const {way, stops} = await toBackup(oneWay(home, town(1)));
  assert.deepEqual(way.from, end([39.9, -82.9], 'Bexley', true));
  assert.deepEqual(way.to, town(1), 'the other end is a town already');
  assert.deepEqual(way.line, [[39.9, -82.9], DELAWARE, ...line.slice(3)]);
  assert.deepEqual(way.first, [25, 40], 'to the nearest five');
  assert.deepEqual(stops, oneWay(home, town(1)).stops, 'the drive between towns and stops stays');
});
test('so is an end of your own, and the road after the last stop', async () => {
  const trip = oneWay(town(0), lake);
  const {way, stops} = await toBackup(trip);
  assert.deepEqual(way.from, town(0));
  assert.deepEqual(way.to, end([41.5, -81.8], 'Lakewood', true));
  assert.deepEqual(way.line, [...line.slice(0, 5), [41.5, -81.8]]);
  assert.deepEqual(way.first, [26.4, 38.1]);
  assert.deepEqual(stops, [
    ['39041', 61.3, 70.2],
    ['39063', 120, 135],
  ]);
  assert.deepEqual(
    trip.stops.at(-1),
    ['39063', 118.4, 133.3],
    'the trip on the phone is as it was',
  );
});
test('nothing in the backup says where either one was', async () => {
  const text = JSON.stringify(await toBackup(oneWay(home, lake)));
  for (const n of [...HOME, ...LAKE, 26.4, 38.1, 118.4, 133.3])
    assert.ok(!text.includes(String(n)), `${n} is in it`);
  assert.ok(!text.includes('40.1,'), 'nor the road there');
});
test('a drive of a mile or two says five, not nothing', async () => {
  const trip = oneWay(home, lake);
  const {way, stops} = await toBackup({
    ...trip,
    stops: [trip.stops[0], ['39063', 0, 0]],
    way: {...trip.way, first: [1.2, 2]},
  });
  assert.deepEqual(
    [way.first, stops.at(-1)],
    [
      [5, 5],
      ['39063', 5, 5],
    ],
  );
});
test('one stop between two spots', async () => {
  const {way, stops} = await toBackup(oneWay(home, lake, {stops: [['39041', 150.2, 160.7]]}));
  assert.deepEqual(way.line, [[39.9, -82.9], DELAWARE, [41.5, -81.8]]);
  assert.deepEqual([way.first, stops], [[25, 40], [['39041', 150, 160]]]);
});
test('a spot that is close to no town still has no name, and is moved to one', async () => {
  const {way} = await toBackup(oneWay(end([44, -89], '', true), town(1)));
  const [, ...chicago] = AROUND.find(([name]) => name === 'Chicago, IL');
  assert.deepEqual(way.from, end(chicago, '', true));
});
test('a trip that came from a backup goes into the next one the same', async () => {
  const once = await toBackup(oneWay(home, lake));
  assert.deepEqual(await toBackup({...once, updatedAt: once.savedAt}), once);
});
test('a start next to a courthouse, where the way there goes around the block', async () => {
  // it passes the courthouse at once, and only gets there after a detour past its own door
  const [lat, lng] = DELAWARE;
  const door = [lat + 0.002, lng];
  const block = [door, [lat - 0.002, lng], [lat - 0.008, lng + 0.01], door, [lat, lng + 0.001]];
  const trip = oneWay(end(door, 'Bexley', true), town(1));
  const {way} = await toBackup({...trip, way: {...trip.way, line: [...block, ...line.slice(3)]}});
  assert.deepEqual(way.line, [towns[2].slice(1), DELAWARE, ...line.slice(3)]);
});
test('the road from where it passes a place, once it is a mile away', async () => {
  const {roadFrom} = await roads();
  const at = [40.3, -83];
  const north = [
    [40.6, -83],
    [41, -83],
  ];
  assert.deepEqual(roadFrom([[40, -83], ...north], at), [at, ...north]);
  const back = [
    [40.2, -83],
    [40.2, -84],
  ];
  assert.deepEqual(roadFrom([[40, -83], at, ...back], at), [at, ...back], 'there and back');
  assert.deepEqual(
    roadFrom([[40, -83], at, [40.5, -83], at, [40.3, -84]], at),
    [at, [40.3, -84]],
    'past it, and back to it: from the last time',
  );
  assert.deepEqual(roadFrom([[40, -83], [at[0] + 0.005, -83], [at[0] + 0.01, -83], ...north], at), [
    at,
    ...north,
  ]);
  assert.deepEqual(
    roadFrom(
      [
        [40, -83],
        [at[0] - 0.01, -83],
      ],
      at,
    ),
    [at],
    'it ends there',
  );
});
