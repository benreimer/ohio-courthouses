// What the phone remembers apart from visits, photos and friends. Phones already hold these, so a
// name or a shape that changes would lose someone's settings.
import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {fakeDb} from './fake-db.js';
import {counties, late, me, plainFile} from './made-up.js';
const load = () => import('../../app/savedSettings.ts');
const trips = [
  {
    id: 'oh-loop-test',
    name: 'Test loop',
    hours: [1, 2],
    stops: [
      ['39001', 1, 2],
      ['39041', 1, 2],
    ],
  },
];
const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const lima = {on: true, miles: 30, lat: 40.74, lng: -84.1, label: 'Lima', gps: false, setAt: ''};
const good = {
  near: lima,
  trip: {id: 'oh-loop-test', from: '39041'},
  goal: 'all',
  showFriend: 'f-0a1b2c3d',
  mapsApp: 'waze',
  lastBackup: late,
  me,
  restored: {39001: late, '39041-2': late},
};
const device = userAgent =>
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {userAgent}});
afterEach(() => {
  if (real) Object.defineProperty(globalThis, 'navigator', real);
  else delete globalThis.navigator;
});

test('the settings, and what each one is until someone chooses', async () => {
  const {firstSettings} = await load();
  device('Android');
  assert.deepEqual(firstSettings(), {
    near: {on: false, miles: 50},
    trip: null,
    goal: 'mine',
    showFriend: '',
    mapsApp: 'google',
    lastBackup: '',
    me: '',
    restored: {},
  });
  for (const [who, app] of [
    ['iPhone', 'apple'],
    ['iPad', 'apple'],
    ['Macintosh', 'apple'],
    ['Windows', 'google'],
  ]) {
    device(who);
    assert.equal(firstSettings().mapsApp, app, who);
  }
});
test('what a phone already holds is read as it was written', async () => {
  const {readSettings} = await load();
  assert.deepEqual(readSettings(good, trips), good);
  for (const showFriend of ['', 'mine'])
    assert.deepEqual(readSettings({showFriend}, trips), {showFriend});
});
test('anything odd is left out, and so is a setting this version does not know', async () => {
  const {readSettings} = await load();
  assert.deepEqual(readSettings({}, trips), {});
  assert.deepEqual(readSettings({theme: 'dark', constructor: 1, goal: 'all'}, trips), {
    goal: 'all',
  });
  const odd = {
    near: [null, 5, 'Lima'],
    trip: [null, {}, {id: 'oh-loop-gone', from: '39001'}],
    goal: ['theirs', '', 1],
    showFriend: [null, 5, 'Sam', 'u-0a1b2c3d', 'Mine'],
    mapsApp: ['bing', 'constructor', null],
    lastBackup: ['yesterday', '', 5],
    me: ['x', 'u-1', null],
    restored: [null, 5, 'x', [late]],
  };
  for (const [name, values] of Object.entries(odd))
    for (const value of values)
      assert.deepEqual(
        readSettings({[name]: value}, trips),
        {},
        `${name}: ${JSON.stringify(value)}`,
      );
  assert.deepEqual(
    readSettings({near: {on: true, miles: 9999, lat: 10, lng: 10}}, trips),
    {near: {on: true, miles: 50}},
    'put right where it can be',
  );
  assert.deepEqual(
    readSettings({restored: {39001: late, 39041: 'yesterday', 39161: 5}}, trips),
    {restored: {39001: late}},
    'and so is each moment by itself',
  );
});
test('whatever the app saves is a setting on the list, and comes back the same', async () => {
  const db = fakeDb();
  globalThis.indexedDB = db.indexedDB;
  const store = await import('../../app/store.ts?settings');
  const {makeShared} = await import('../../app/state.ts');
  const {readSettings, firstSettings} = await load();
  const open = async () => {
    const s = makeShared(store);
    s.setPlaces(counties, [], trips);
    await s.load();
    return s;
  };
  const s = await open();
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  for (const change of [
    () => s.setGoal('all'),
    () => s.showOnly('f-0a1b2c3d'),
    () => s.useMapsApp('waze'),
    () => s.backedUp(late),
    () => s.restore(plainFile([{fips: '39001', visitedOn: '2026-01-02'}])),
    () => s.moveNear(lima),
    () => wait(430),
    () => s.openTrip('oh-loop-test'),
    () => s.startTripAt('39041'),
  ]) {
    await change();
  }
  await wait(15);
  const {settings} = await store.loadAll();
  const {me: mine, near, restored, ...rest} = settings;
  assert.deepEqual(Object.keys(settings).sort(), Object.keys(firstSettings()).sort());
  assert.deepEqual(readSettings(settings, trips), settings);
  assert.deepEqual(rest, {
    goal: 'all',
    showFriend: 'f-0a1b2c3d',
    mapsApp: 'waze',
    lastBackup: late,
    trip: {id: 'oh-loop-test', from: '39041'},
  });
  assert.deepEqual(near, {...lima, on: false});
  assert.match(mine, /^u-[0-9a-f]{16}$/);
  assert.deepEqual(Object.keys(restored), ['39001']);
  const {showing, goal, mapsApp, lastBackup, me: same, near: reach} = (await open()).get();
  const {on, ...spot} = near;
  assert.deepEqual(
    [showing, goal, mapsApp, lastBackup, same, reach],
    [{what: 'trip', id: 'oh-loop-test', from: '39041'}, 'all', 'waze', late, mine, spot],
  );
});
