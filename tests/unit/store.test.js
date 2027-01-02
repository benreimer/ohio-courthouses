// The storage file on its own, against a stand-in database. The whole-app
// tests use the browser's real one.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {fakeDb} from './fake-db.js';
import {jpeg, late, saved, visit} from './made-up.js';
let db;
let store;
let n = 0;
// a fresh copy each time, as if the app had just opened
beforeEach(async () => {
  db = fakeDb();
  globalThis.indexedDB = db.indexedDB;
  store = await import(`../../app/state/store.ts?${++n}`);
});
const pic = id => ({id, type: 'image/jpeg', data: jpeg(1).buffer});
const full = {name: 'QuotaExceededError'};

test('a visit is saved with its photos, and read back', async () => {
  await store.saveVisit('39001', visit('2026-01-02', 'Hi', ['p-abc123']), {add: [pic('p-abc123')]});
  const {visits, friends, settings} = await store.loadAll();
  assert.deepEqual(visits, [
    {
      id: '39001',
      visitedOn: '2026-01-02',
      notes: 'Hi',
      photoIds: ['p-abc123'],
      updatedAt: '2026-01-01T10:00:00.000Z',
    },
  ]);
  assert.deepEqual([friends, settings], [[], {}]);
  assert.equal((await store.photo('p-abc123')).id, 'p-abc123');
  assert.equal(await store.photo('p-other1'), undefined);
});
test('a photo asked for while it is still being saved is found', async () => {
  const job = store.saveVisit('39001', visit('2026-01-02', '', ['p-abc123']), {
    add: [pic('p-abc123')],
  });
  const asked = store.photo('p-abc123');
  assert.equal((await asked)?.id, 'p-abc123');
  await job;
});
test('removing a visit takes its photos with it', async () => {
  await store.saveVisit('39001', visit('2026-01-02', '', ['p-abc123']), {add: [pic('p-abc123')]});
  await store.saveVisit('39001', null, {drop: ['p-abc123']});
  assert.deepEqual([db.rows('visits'), db.rows('photos')], [[], []]);
});
test('visits are written in the order they were made, even after one fails', async () => {
  db.full = 'p-toobig';
  const done = [];
  const jobs = [
    store.saveVisit('39001', visit('2026-01-01')),
    store.saveVisit('39001', visit('2026-01-02', '', ['p-toobig']), {add: [pic('p-toobig')]}),
    store.saveVisit('39001', visit('2026-01-03')),
  ];
  jobs.forEach((j, i) =>
    j.then(
      () => done.push(i),
      () => done.push(`${i} failed`),
    ),
  );
  await store.settled();
  assert.deepEqual(done, [0, '1 failed', 2]);
  assert.equal(db.most, 1, 'one at a time');
  assert.equal(db.rows('visits')[0].visitedOn, '2026-01-03');
});
test('when the phone is full nothing is half saved, and it is not tried twice', async () => {
  await store.saveVisit('39003', visit('2026-01-01'));
  db.full = 'p-toobig';
  const before = db.opened;
  await assert.rejects(
    store.saveVisit('39001', visit('2026-01-02'), {add: [pic('p-toobig')]}),
    full,
  );
  await assert.rejects(
    store.applyRestore({
      take: [['39005', visit('2026-01-02')]],
      photos: [pic('p-toobig')],
      drop: [],
      trips: [saved()],
      drives: [],
    }),
    full,
  );
  await assert.rejects(store.saveFriend({id: 'f-1', visits: {}}, {add: [pic('p-toobig')]}), full);
  assert.deepEqual(
    db.rows('visits').map(v => v.id),
    ['39003'],
  );
  assert.deepEqual([db.rows('friends'), db.rows('photos'), db.opened], [[], [], before]);
});
test('if the phone drops the database in the background, the save opens it again', async () => {
  await store.saveVisit('39001', visit('2026-01-02'));
  db.dropped = true;
  await store.saveVisit('39003', visit('2026-01-03'));
  assert.deepEqual(
    db.rows('visits').map(v => v.id),
    ['39001', '39003'],
  );
  assert.equal(db.opened, 2);
});
test('one refusal to open is tried again, and a second one is reported', async () => {
  db.refuse = 1;
  assert.deepEqual((await store.loadAll()).visits, []);
  const again = await import(`../../app/state/store.ts?${++n}`);
  db.refuse = 99;
  await assert.rejects(again.saveVisit('39001', visit('2026-01-02')), {name: 'UnknownError'});
  db.refuse = 0;
  await again.saveVisit('39001', visit('2026-01-02'));
  assert.equal(db.rows('visits').length, 1, 'a later save still works');
});
test('a restore is written in one go', async () => {
  await store.saveVisit('39001', visit('2026-01-02', '', ['p-old111']), {add: [pic('p-old111')]});
  await store.applyRestore({
    take: [
      ['39001', visit('2026-01-05', 'file', ['p-new111'], late)],
      ['39041-2', visit('2026-02-01')],
    ],
    photos: [pic('p-new111')],
    drop: ['p-old111'],
    trips: [saved()],
    drives: [],
  });
  assert.deepEqual((await store.loadAll()).savedTrips, [saved()]);
  assert.deepEqual(
    db.rows('visits').map(v => [v.id, v.visitedOn]),
    [
      ['39001', '2026-01-05'],
      ['39041-2', '2026-02-01'],
    ],
  );
  assert.deepEqual(
    db.rows('photos').map(p => p.id),
    ['p-new111'],
  );
});
test('removing a friend takes their photos, and never yours', async () => {
  const sam = {
    id: 'f-1',
    name: 'Sam',
    visits: {39001: {photoIds: ['f-1-a']}, 39003: {photoIds: ['f-1-b']}},
  };
  await store.saveVisit('39001', visit('2026-01-02', '', ['p-mine11']), {add: [pic('p-mine11')]});
  await store.saveFriend(sam, {add: [pic('f-1-a'), pic('f-1-b'), pic('f-1-old')]});
  await store.saveFriend({...sam, name: 'Samuel'}, {drop: ['f-1-old']});
  assert.deepEqual([db.rows('friends')[0].name, db.rows('photos').length], ['Samuel', 3]);
  await store.removeFriend(sam);
  assert.deepEqual(
    [db.rows('friends'), db.rows('photos').map(p => p.id), db.rows('visits').length],
    [[], ['p-mine11'], 1],
  );
});
test('settings are kept, and losing one is not an error', async () => {
  await store.setSetting('goal', 'all');
  await store.setSetting('goal', 'mine');
  assert.deepEqual((await store.loadAll()).settings, {goal: 'mine'});
  db.full = 'near';
  await store.setSetting('near', {});
  assert.deepEqual((await store.loadAll()).settings, {goal: 'mine'});
});
test('each saved trip is written by itself, apart from the settings, and a full phone says so', async () => {
  const a = saved();
  const b = saved({id: 't-ba9876543210', name: 'Fall loop'});
  await store.setSetting('goal', 'all');
  await store.saveTrip(a);
  await store.saveTrip(b);
  await store.saveTrip({...a, name: 'Summer loop'});
  assert.deepEqual((await store.loadAll()).savedTrips, [{...a, name: 'Summer loop'}, b]);
  assert.deepEqual((await store.loadAll()).settings, {goal: 'all'}, 'not one of the settings');
  db.full = a.id;
  await assert.rejects(store.saveTrip({...a, name: 'Too big'}), store.isFull);
  await store.removeTrip(b.id);
  assert.deepEqual(
    (await store.loadAll()).savedTrips.map(t => t.name),
    ['Summer loop'],
  );
});
test('a full phone is told apart from any other trouble', () => {
  assert.equal(store.isFull(full), true);
  for (const e of [new Error('x'), null, undefined, 'full']) assert.equal(store.isFull(e), false);
});
test('no other file in the app touches the database', () => {
  const app = new URL('../../app/', import.meta.url);
  const others = fs
    .readdirSync(app, {recursive: true})
    .filter(f => /\.(html|js|ts|tsx)$/.test(f) && !/\bstore\.ts$/.test(f));
  assert.ok(others.length > 100, 'it looks in the folders too');
  for (const f of others)
    assert.doesNotMatch(
      fs.readFileSync(new URL(f, app), 'utf8'),
      /indexedDB|objectStore|\.transaction\(/,
      f,
    );
});
