// The files that leave the app: what goes in a backup, and which moment it is from.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fakeDb} from './fake-db.js';
import {counties, early, jpeg, loop, plainFile, sites, visit} from './made-up.js';
// before storage is loaded, because backupFile reads photos from it
globalThis.indexedDB = fakeDb().indexedDB;
const {makeShared, shared} = await import('../../app/state/state.ts');
const store = await import('../../app/state/store.ts');
const {backupFile, spreadsheetFile} = await import('../../app/state/files.ts');
const {readBackup} = await import('../../app/backup/backup.ts');
const {notKept} = await import('../../app/places/visits.ts');
const pause = () => new Promise(ok => setTimeout(ok, 5));
const codes = async f => readBackup(await f.arrayBuffer()).data.visits.map(v => v.place);
const left = () => notKept(shared.get());
shared.setPlaces({counties, sites});
await shared.load();
await shared.saveVisit('39001', visit('2026-01-02', 'Hi', ['p-abc123']), {
  add: [{id: 'p-abc123', type: 'image/jpeg', data: jpeg(1).buffer}],
});

test('a backup holds every visit and its photos, and then nothing is left to back up', async () => {
  await pause();
  const {file, at} = await backupFile(shared.get);
  const {zip, data} = readBackup(await file.arrayBuffer());
  assert.deepEqual(
    [data.visits.map(v => v.place), data.visits[0].photos.length, zip.size],
    [['39001'], 1, 2],
  );
  assert.match(file.name, /^ohio-courthouse-backup-\d{4}-\d\d-\d\d-\d{4}\.zip$/);
  assert.equal(left(), 1);
  shared.backedUp(at);
  assert.equal(left(), 0);
  assert.equal(data.madeAt, at, 'the file says the same moment');
});
test('files made a minute apart have different names, so the second one needs no new name', async t => {
  const start = new Date(2026, 11, 29, 15, 52);
  t.mock.timers.enable({apis: ['Date'], now: start});
  const names = async () => [
    (await backupFile(shared.get)).file.name,
    spreadsheetFile(shared.get()).name,
  ];
  assert.deepEqual(await names(), [
    'ohio-courthouse-backup-2026-12-29-1552.zip',
    'ohio-courthouse-visits-2026-12-29-1552.csv',
  ]);
  t.mock.timers.setTime(+start + 60_000);
  assert.deepEqual(await names(), [
    'ohio-courthouse-backup-2026-12-29-1553.zip',
    'ohio-courthouse-visits-2026-12-29-1553.csv',
  ]);
});
test('what is saved while the file is being made is not in it, so it still has to be backed up', async t => {
  const start = Date.now() + 1000;
  t.mock.timers.enable({apis: ['Date'], now: start});
  const making = backupFile(shared.get);
  t.mock.timers.setTime(start + 5);
  const saving = shared.saveVisit('39161', visit('2026-01-03'));
  t.mock.timers.setTime(start + 10);
  await saving;
  const {file, at} = await making;
  shared.backedUp(at);
  assert.deepEqual(await codes(file), ['39001']);
  assert.equal(left(), 1, 'the new visit');
  const next = await backupFile(shared.get);
  shared.backedUp(next.at);
  assert.deepEqual(await codes(next.file), ['39001', '39161']);
  assert.equal(left(), 0);
});
test('a photo the phone no longer has, or cannot read, is not in the backup, and the backup says so', async () => {
  assert.deepEqual((await backupFile(shared.get)).lost, [], 'nothing is missing');
  const ids = ['p-goneaa', 'p-gonebb', 'p-broken', 'p-empty1', 'p-herecc'];
  await shared.saveVisit('39161', visit('2026-01-03', '', ids), {
    add: [
      {id: 'p-broken', type: 'image/jpeg', data: new Uint8Array([1, 2, 3]).buffer},
      {id: 'p-empty1', type: 'image/jpeg', data: undefined},
      {id: 'p-herecc', type: 'image/jpeg', data: jpeg(2).buffer},
    ],
  });
  await shared.saveVisit('39001', visit('2026-01-02', 'Hi', ['p-abc123', 'p-gonedd']));
  const {file, lost} = await backupFile(shared.get);
  assert.deepEqual(lost, [
    {place: 'Adams County', photos: 1},
    {place: 'Van Wert County', photos: 4},
  ]);
  const {data, zip} = readBackup(await file.arrayBuffer());
  assert.deepEqual(
    data.visits.map(v => v.photos.map(p => p.id)),
    [
      ['p-abc123', 'p-gonedd'],
      ['p-goneaa', 'p-gonebb', 'p-broken', 'p-empty1', 'p-herecc'],
    ],
    'they are named, so another phone knows they were not deleted',
  );
  assert.deepEqual(
    data.visits.flatMap(v => v.photos.filter(p => p.file).map(p => p.id)),
    ['p-abc123', 'p-herecc'],
  );
  assert.equal(zip.size, 3, 'the visits and two photos');
  assert.deepEqual(shared.get().visits.get('39161').photoIds, ids, 'your visit is as it was');
});
test('a photo deleted while the file is being made was not lost: you deleted it', async t => {
  const pic = id => ({id, type: 'image/jpeg', data: jpeg(3).buffer});
  const v = visit('2026-01-03', '', ['p-first1', 'p-second']);
  await shared.saveVisit('39161', v, {add: v.photoIds.map(pic)});
  await shared.saveVisit('39001', visit('2026-01-02', 'Hi', ['p-abc123']));
  const start = Date.now() + 5000;
  t.mock.timers.enable({apis: ['Date'], now: start});
  const making = backupFile(shared.get);
  t.mock.timers.setTime(start + 5);
  const deleting = shared.saveVisit('39161', {...v, photoIds: ['p-first1']}, {drop: ['p-second']});
  const {file, at, lost} = await making;
  await deleting;
  const {data} = readBackup(await file.arrayBuffer());
  assert.deepEqual(
    data.visits.find(x => x.place === '39161').photos.map(p => p.id),
    ['p-first1'],
    'it was gone before it was read',
  );
  assert.deepEqual(lost, []);
  shared.backedUp(at);
  assert.equal(left(), 1, 'and the visit has changed since');
});
test('a backup asked for while a restore is being written has what was restored', async t => {
  t.mock.timers.enable({apis: ['Date'], now: Date.now() + 10000});
  const restoring = shared.restore(
    plainFile([{fips: '39041', visitedOn: '2020-01-02', updatedAt: early}]),
  );
  const {file, at} = await shared.atRest(() => backupFile(shared.get));
  assert.equal((await restoring).added, 1);
  assert.ok((await codes(file)).includes('39041'), 'it is in the file');
  shared.backedUp(at);
  assert.equal(left(), 0);
});
test('a backup holds the saved trips, and can hold nothing else', async () => {
  const {data} = readBackup(await (await backupFile(shared.get)).file.arrayBuffer());
  assert.deepEqual(data.trips, [], 'none yet');
  const s = makeShared(store);
  s.setPlaces({counties, sites, trips: [loop]});
  s.openTrip(loop.id);
  assert.deepEqual(await s.saveTrip('Spring loop'), {ok: true});
  const only = readBackup(await (await backupFile(s.get)).file.arrayBuffer());
  assert.deepEqual(only.data.visits, []);
  const [{updatedAt: _, ...own}] = s.get().savedTrips.values();
  assert.deepEqual(only.data.trips, [own]);
});
test('the spreadsheet has a line for each visit', async () => {
  assert.equal((await spreadsheetFile(shared.get()).text()).trim().split('\r\n').length, 4);
});
