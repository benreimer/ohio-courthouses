// Miles driven: one number for a day, typed in or taken from a finished trip. They are saved like
// visits, and go in backups.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {fakeDb} from './fake-db.js';
import {inWords} from './in-words.js';
import {readBackup} from '../../app/backup/backup.ts';
import {writeBackup} from '../../app/backup/backupKinds.ts';
import {today} from '../../app/shared/dates.ts';
import {planRestore} from '../../app/backup/restore.ts';
import {makeZip} from '../../app/backup/zip.ts';
import {
  byAll,
  counties,
  early,
  everywhere,
  home,
  late,
  loop,
  me,
  plainFile,
  visit,
} from './made-up.js';
const rules = () => import('../../app/trips/drives.ts');
const words = () => import('../../app/trips/drivesView.ts');
const drive = (day, miles, updatedAt = early) => ({day, miles, updatedAt});
const map = (...drives) => new Map(drives.map(d => [d.day, d]));

test('miles are read from what people type, to a tenth, and nothing odd is taken', async () => {
  const {readMiles, MOST_MILES} = await rules();
  assert.equal(MOST_MILES, 2000);
  for (const [typed, miles] of [
    ['212', 212],
    [' 212.46 ', 212.5],
    ['1,204', 1204],
    ['0.3', 0.3],
    ['2000', 2000],
    ['', null],
    ['0', null],
    ['-5', null],
    ['2001', null],
    ['12 miles', null],
    ['1e3', null],
    ['1.2.3', null],
  ])
    assert.equal(readMiles(typed), miles, `“${typed}”`);
});
test('what the phone or a file says is checked, one day at a time', async () => {
  const {cleanDrives} = await rules();
  const good = drive('2026-10-12', 212.5);
  const rows = [
    good,
    {...good, day: '2026-02-30'},
    {...good, day: '2999-01-01'},
    {...good, miles: '5'},
    {...good, miles: 0},
    {...good, miles: 5000},
    null,
    'x',
    {day: '2026-10-13', miles: 20.04, updatedAt: 'then'},
  ];
  assert.deepEqual(
    [...cleanDrives(rows).values()],
    [good, {day: '2026-10-13', miles: 20, updatedAt: ''}],
  );
});
test('they add up, in all and by year', async () => {
  const {sumOfDrives} = await rules();
  const drives = map(
    drive('2025-05-01', 100.4),
    drive('2026-05-01', 50.3),
    drive('2026-06-01', 10),
  );
  assert.deepEqual(sumOfDrives(drives), {
    miles: 160.7,
    days: 3,
    years: [
      {year: '2026', miles: 60.3},
      {year: '2025', miles: 100.4},
    ],
  });
  assert.deepEqual(sumOfDrives(new Map()), {miles: 0, days: 0, years: []});
});
test('a finished trip offers its miles for the day of its last visit, until that day has some', async () => {
  const {offerFor} = await rules();
  const on = (...days) => days.map(d => ({visit: d && visit(d)}));
  // the loop is 60 + 30 + 25 miles
  const all = on('2026-05-01', '2026-05-03', '2026-05-02');
  assert.deepEqual(offerFor(loop, all, new Map()), {day: '2026-05-03', miles: 115, has: null});
  assert.deepEqual(offerFor(loop, all, map(drive('2026-05-03', 90))), {
    day: '2026-05-03',
    miles: 115,
    has: 90,
  });
  assert.equal(offerFor(loop, on('2026-05-01', null, '2026-05-02'), new Map()), null);
  assert.equal(offerFor(loop, [], new Map()), null);
  // seen one by one over the years, it was never driven as one trip
  const weekLater = on('2026-05-01', '2026-05-03', '2026-05-08');
  assert.equal(offerFor(loop, weekLater, new Map()).day, '2026-05-08');
  assert.equal(offerFor(loop, on('2026-05-01', '2026-05-03', '2026-05-09'), new Map()), null);
});
test('what is said about them', async () => {
  const w = await words();
  assert.equal(w.milesSaid(212.5), '212.5 miles');
  assert.equal(w.milesSaid(1), '1 mile');
  assert.equal(w.milesSaid(1204), '1,204 miles');
  assert.equal(w.savedLine(drive('2026-10-12', 212)), 'Saved: 212 miles on Oct 12, 2026.');
  assert.equal(w.removedLine('2026-10-12'), 'Removed the miles of Oct 12, 2026.');
  const offer = {day: '2026-10-12', miles: 347, has: null};
  assert.deepEqual(w.offerLines(offer), {
    text: 'Did you drive it as planned?',
    button: 'Add 347 miles to Oct 12, 2026',
  });
  assert.deepEqual(w.offerLines({...offer, has: 360}), {
    text: 'Your numbers have 360 miles on Oct 12, 2026.',
    button: '',
  });
  assert.deepEqual(w.daysInOrder(map(drive('2026-05-01', 5), drive('2026-06-01', 7.5))), [
    {day: '2026-06-01', date: 'Jun 1, 2026', miles: '7.5 miles'},
    {day: '2026-05-01', date: 'May 1, 2026', miles: '5 miles'},
  ]);
  assert.match(w.BAD_MILES, /between 0\.1 and 2,000/);
  // what was visited on the day that is picked
  const places = [
    {name: 'Adams', visit: visit('2026-10-12')},
    {name: 'Allen', visit: visit('2026-10-12')},
    {name: 'Lima', visit: null},
  ];
  assert.equal(w.visitedOn('2026-10-12', places), 'You visited Adams and Allen that day.');
  assert.equal(w.visitedOn('2026-10-13', places), '');
});

/* ---------- saving ---------- */
let store;
let db;
let n = 0;
beforeEach(async () => {
  db = fakeDb();
  globalThis.indexedDB = db.indexedDB;
  store = await import(`../../app/state/store.ts?drives${++n}`);
});
async function open() {
  const shared = inWords((await import('../../app/state/state.ts')).makeShared(store));
  shared.setPlaces({counties, sites: everywhere, towns: [], trips: [loop]});
  await shared.load();
  return shared;
}
test('the miles of a day are saved, changed and removed, and are there after closing the app', async () => {
  const s = await open();
  assert.equal(await s.saveDrive('2026-10-12', 212), '');
  assert.equal(await s.saveDrive('2026-10-13', 40), '');
  assert.equal(await s.saveDrive('2026-10-12', 215.5), '');
  const miles = x => [...x.get().drives.values()].map(d => [d.day, d.miles]);
  assert.deepEqual(miles(s).sort(), [
    ['2026-10-12', 215.5],
    ['2026-10-13', 40],
  ]);
  assert.match(s.get().drives.get('2026-10-12').updatedAt, /^\d{4}-.*Z$/);
  assert.equal(await s.saveDrive('2026-10-13', null), '');
  assert.deepEqual(miles(await open()), [['2026-10-12', 215.5]]);
});
test('a full phone says so, and nothing changes', async () => {
  const s = await open();
  await s.saveDrive('2026-10-12', 212);
  db.full = 'm-2026-10-12';
  assert.equal(
    await s.saveDrive('2026-10-12', 1),
    "That didn't save: the phone is out of storage.",
  );
  assert.equal(s.get().drives.get('2026-10-12').miles, 212);
});
test('each day has a row of its own beside the settings, which older versions leave alone', async () => {
  const s = await open();
  await s.saveDrive('2026-10-12', 212);
  const {settings, drives, savedTrips} = await store.loadAll();
  assert.deepEqual(Object.keys(settings), ['me']);
  assert.deepEqual([drives.length, savedTrips.length], [1, 0]);
});

/* ---------- in a backup ---------- */
const fileWith = async (drives, visits = []) =>
  readBackup(await makeZip(writeBackup(me, late, visits, [], drives)).arrayBuffer());
test('a backup has them, and a restore adds the days that are missing or older here', async () => {
  const file = await fileWith([
    drive('2026-10-12', 212, late),
    drive('2026-10-13', 40, early),
    drive('2026-10-14', 7, late),
  ]);
  const here = map(drive('2026-10-12', 1, early), drive('2026-10-13', 41, late));
  const plan = planRestore(file, byAll, new Map(), new Map(), here);
  assert.deepEqual(
    plan.drives.map(d => [d.day, d.miles]),
    [
      ['2026-10-12', 212],
      ['2026-10-14', 7],
    ],
  );
  assert.equal(plan.drivesHere, 1);
});
test('restoring brings them to a new phone, says so, and they count as changed since the last backup there', async () => {
  const {drivesNotKept} = await rules();
  const s = await open();
  s.backedUp(new Date(Date.now() - 1000).toISOString());
  const said = await s.restore(await fileWith([drive('2026-10-12', 212), drive('2026-10-13', 4)]));
  assert.equal(said, 'Miles of 2 days added.');
  assert.equal(s.get().drives.get('2026-10-12').miles, 212);
  assert.equal(s.get().drives.get('2026-10-12').updatedAt, early, 'it is as old as the file says');
  assert.equal(drivesNotKept(s.get()), 2);
  s.backedUp(new Date(Date.now() + 1000).toISOString());
  assert.equal(drivesNotKept(s.get()), 0);
  assert.equal(
    await s.restore(await fileWith([drive('2026-10-12', 212)])),
    'Miles of 1 day already here.',
  );
});
test('an older backup has none, and still restores', async () => {
  const s = await open();
  assert.equal(
    await s.restore(plainFile([{fips: '39001', visitedOn: '2026-01-02'}])),
    '1 visit added.',
  );
  assert.equal(s.get().drives.size, 0);
});
test('a friend never gets your miles from your file', async () => {
  const s = await open();
  const site = {site: everywhere[0], v: visit('2026-01-02'), w: null, photos: []};
  await s.merge(await fileWith([drive('2026-10-12', 212)], [site]), undefined, 'Sam');
  assert.equal(s.get().friends.size, 1);
  assert.equal(s.get().drives.size, 0);
});

/* ---------- visits to places this version doesn't have ---------- */
test('a visit to a place this version does not know is told, and never left out in silence', async () => {
  const s = await open();
  const elsewhere = {...home, id: 'oh-not-here-yet'};
  const visits = [home, elsewhere].map(site => ({
    site,
    v: visit('2026-01-02'),
    w: null,
    photos: [],
  }));
  const file = await fileWith([], visits);
  const left =
    "1 visit is to a place this version doesn't have, so it was left out. Update the app and use the file again.";
  assert.equal(await s.restore(file), `1 visit added. ${left}`);
  assert.equal(await s.merge(file, undefined, 'Sam'), `Merged Sam's file: 1 visit. ${left}`);
});
test('today can have miles, and tomorrow cannot', async () => {
  const {cleanDrives} = await rules();
  const tomorrow = today(new Date(Date.now() + 36 * 3600_000));
  assert.deepEqual([...cleanDrives([drive(today(), 5), drive(tomorrow, 5)]).keys()], [today()]);
});
