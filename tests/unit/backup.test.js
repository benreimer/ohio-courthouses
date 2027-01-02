import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NewerFile, pictureIn, readBackup, readVisits} from '../../app/backup/backup.ts';
import {FORMAT, writeBackup} from '../../app/backup/backupKinds.ts';
import {planRestore} from '../../app/backup/restore.ts';
import {csv} from '../../app/backup/spreadsheet.ts';
import {sitesWithVisits} from '../../app/places/visits.ts';
import {restoreSaid, unreadable} from '../../app/backup/backupView.ts';
import {planMerge} from '../../app/friends/friends.ts';
import {isOwnerId, isPhotoId, newPhotoId, randomHex} from '../../app/shared/ids.ts';
import {
  by,
  bytes,
  claudeFile,
  sites,
  delaware,
  early,
  everywhere,
  file,
  home,
  jpeg,
  late,
  me,
  saved,
  vanWert,
  visit,
  zipped,
} from './made-up.js';

test('ids', () => {
  assert.equal(isPhotoId(newPhotoId()), true);
  assert.notEqual(newPhotoId(), newPhotoId());
  assert.equal(isOwnerId('u-' + randomHex(8)), true);
  for (const bad of ['u-123', me + '0', 'x', null])
    assert.equal(isOwnerId(bad), false, String(bad));
});
test('the spreadsheet has one row for each place, in the order of the lists, and says which kind it is', () => {
  const saved = new Map([
    ['39161', visit('2026-03-01')],
    ['39001', visit('2026-01-02', 'Nice', ['p-abc123'])],
    ['39041-2', visit('2026-02-01')],
  ]);
  assert.deepEqual(csv(sitesWithVisits(sites, saved)).split('\r\n'), [
    '\ufeffCounty,Place,Kind,Address,Date visited,Notes,Photos,Second building,Second building seen',
    'Adams,Adams County Courthouse,Courthouse,"1 Main St, West Union, OH 43000",2026-01-02,Nice,1,,',
    'Delaware,Delaware County Courthouse,Courthouse,"1 Main St, Delaware, OH 43000",,,0,Current courthouse,2026-02-01',
    'Van Wert,Van Wert County Courthouse,Courthouse,"1 Main St, Van Wert, OH 43000",2026-03-01,,0,,',
    '',
  ]);
  const site = csv(sitesWithVisits(everywhere, new Map([[home.id, visit('2026-07-04')]])));
  assert.equal(
    site.split('\r\n')[1],
    'Adams,Test Home,Presidential site,"3 River St, Manchester, OH 45144",2026-07-04,,0,,',
  );
});
test('notes with commas, quotes and new lines stay in one cell, and are never run as a formula', () => {
  const cell = n =>
    csv(sitesWithVisits(sites, new Map([['39001', visit('2026-01-02', n)]])))
      .split('2026-01-02,')[1]
      .split(',1,,')[0]
      .replace(/,0,,\r\n$/, '');
  assert.equal(cell('Tall, old'), '"Tall, old"');
  assert.equal(cell('"Lady Justice"'), '"""Lady Justice"""');
  assert.equal(cell('one\ntwo'), '"one\ntwo"');
  for (const n of ['=1+1', '+1', '-1', '@x']) assert.equal(cell(n), `" ${n}"`);
});

test('a backup can be read again', async () => {
  const v = visit('2026-01-02', 'Clock ⚖ tower', ['p-abc123']);
  const files = writeBackup(me, late, [
    {site: vanWert, v, w: null, photos: [{id: 'p-abc123', bytes: jpeg(1, 2)}]},
    {site: delaware, v: null, w: visit('2026-02-01'), photos: []},
  ]);
  assert.deepEqual(
    files.map(([name]) => name),
    ['visits.json', 'photos/Van-Wert-2026-01-02-p-abc123.jpg'],
  );
  const b = readBackup(await zipped(files));
  assert.equal(b.owner, me);
  assert.equal(b.data.format, FORMAT);
  assert.equal(b.data.visits[0].notes, 'Clock ⚖ tower');
  assert.deepEqual(b.data.visits[1].secondBuilding, {
    name: 'Current courthouse',
    address: '2 Main St, Delaware, OH 43001',
    seenOn: '2026-02-01',
    updatedAt: early,
  });
  const plan = planRestore(b, by, new Map());
  assert.deepEqual(plan.take, [
    ['39161', v],
    ['39041-2', visit('2026-02-01')],
  ]);
  assert.deepEqual(
    plan.photos.map(p => [p.id, [...new Uint8Array(p.data)]]),
    [['p-abc123', [...jpeg(1, 2)]]],
  );
});
test('files that are not backups are refused', async () => {
  for (const bad of ['', 'hello', '[]', '{}', '{"visits":5}', 'null'])
    assert.throws(() => readBackup(bytes(bad).buffer), undefined, bad);
  assert.throws(() => readBackup(jpeg(1, 2, 3).buffer));
  const other = await zipped([['other.txt', bytes('hello')]]);
  assert.throws(() => readBackup(other));
});
test('a file from a newer version of the app is refused, so nothing in it is lost without a word', async () => {
  const made = (...format) =>
    bytes({
      visits: [{fips: '39001', visitedOn: '2026-01-02'}],
      ...(format.length ? {format: format[0]} : {}),
    }).buffer;
  for (const newer of [FORMAT + 1, FORMAT + 0.5, 99, '9', 'three', {}])
    assert.throws(() => readBackup(made(newer)), NewerFile, String(newer));
  for (const fine of [[], [FORMAT], [1]])
    assert.equal(readBackup(made(...fine)).data.visits.length, 1, String(fine));
  const inZip = await zipped([['visits.json', bytes({visits: [], format: FORMAT + 1})]]);
  assert.throws(() => readBackup(inZip), NewerFile);
});
test('the message says whether to update the app or to pick another file', () => {
  assert.match(
    unreadable('a.zip', new NewerFile()),
    /^“a\.zip” was made by a newer version of this app\. .*Nothing was changed\.$/,
  );
  assert.equal(
    unreadable('a.zip', new Error()),
    "“a.zip” isn't a backup this app can read. Nothing was changed.",
  );
});
test('restore and merge read a file the same way', async () => {
  const b = await file(
    [
      {
        fips: '39001',
        visitedOn: '2026-01-02',
        notes: 'Hi',
        updatedAt: early,
        photos: [
          {id: 'p-abc123', file: 'photos/a.jpg'},
          {id: 'p-gone11', file: 'photos/gone.jpg'},
        ],
      },
      {
        fips: '39041',
        visitedOn: '2024-13-45',
        secondBuilding: {seenOn: '2026-02-01', updatedAt: 'odd'},
      },
      {fips: '39161', visitedOn: '2024-02-30'},
    ],
    {'photos/a.jpg': jpeg(1)},
  );
  const read = readVisits(b, by);
  assert.deepEqual(
    read.map(x => [x.id, x.visit, x.photos.length, x.missing]),
    [
      ['39001', visit('2026-01-02', 'Hi', ['p-abc123']), 1, 1],
      ['39041-2', visit('2026-02-01', '', [], ''), 0, 0],
    ],
  );
  assert.deepEqual(
    planRestore(b, by, new Map()).take.map(t => t[0]),
    read.map(x => x.id),
  );
  assert.deepEqual(
    Object.keys(planMerge(b, by, 'f-1').visits),
    read.map(x => x.id),
  );
  assert.equal(planRestore(b, by, new Map()).missing, planMerge(b, by, 'f-1').missing);
});
test('an owner id that is not ours is ignored', async () => {
  assert.equal((await file([], {}, '<b>')).owner, '');
});

const restoredText = restored => restoreSaid({ok: true, ...restored});
const restore = (b, saved = new Map()) => {
  const plan = planRestore(b, by, saved);
  return {...plan, text: restoredText(plan)};
};
test('restore adds what is missing', async () => {
  const r = restore(
    await file([{fips: '39001', visitedOn: '2026-01-02', notes: 'Hi', updatedAt: early}]),
  );
  assert.deepEqual(r.take, [['39001', visit('2026-01-02', 'Hi')]]);
  assert.equal(r.text, '1 visit added.');
});
test('restore keeps what is here unless the file is newer', async () => {
  const saved = new Map([['39001', visit('2026-01-02', 'mine', ['p-old111', 'p-both11'], early)]]);
  const go = async at =>
    restore(
      await file(
        [
          {
            fips: '39001',
            visitedOn: '2026-01-03',
            notes: 'file',
            updatedAt: at,
            photos: [{id: 'p-both11', file: 'photos/a.jpg'}],
          },
        ],
        {'photos/a.jpg': jpeg(1)},
      ),
      saved,
    );
  for (const at of [early, '2025-01-01T00:00:00.000Z', undefined, 'zzz']) {
    const r = await go(at);
    assert.deepEqual(
      [r.take, r.photos, r.drop, r.text],
      [[], [], [], '1 visit already here.'],
      String(at),
    );
  }
  const r = await go(late);
  assert.equal(r.take[0][1].notes, 'file');
  assert.deepEqual(r.drop, ['p-old111'], 'only the photo that is no longer used is deleted');
  assert.equal(r.text, '1 visit updated.');
});
const pictured = (photos, updatedAt, files = {'photos/a.jpg': jpeg(1)}) =>
  file([{fips: '39001', visitedOn: '2026-01-02', notes: 'file', updatedAt, photos}], files);
const a = id => ({id, file: 'photos/a.jpg'});
test('a photo the other phone lost is not one it deleted, so the copy here stays', async () => {
  const saved = new Map([
    ['39001', visit('2026-01-02', 'mine', ['p-first1', 'p-lost11', 'p-binned'], early)],
  ]);
  const b = await pictured([a('p-first1'), {id: 'p-lost11'}, a('p-newest')], late);
  const r = restore(b, saved);
  assert.deepEqual(r.take[0][1].photoIds, ['p-first1', 'p-lost11', 'p-newest'], 'in their order');
  assert.deepEqual(r.drop, ['p-binned'], 'one the file does not mention was deleted there');
  assert.deepEqual(
    r.photos.map(p => p.id),
    ['p-first1', 'p-newest'],
  );
  assert.equal(r.text, '1 visit updated.', 'nothing has to be added again');
  const fresh = restore(b);
  assert.deepEqual(fresh.take[0][1].photoIds, ['p-first1', 'p-newest']);
  assert.equal(fresh.text, '1 visit added. 1 photo wasn’t in the file, so add it again.');
  const same = restore(b, new Map([['39001', visit('2026-01-02', 'x', ['p-lost11'], late)]]));
  assert.equal(same.text, '1 visit already here.', 'this phone lists it, so it is not missing');
});
test('photos of a visit that stays as it is are put aside, in case the phone has lost them', async () => {
  const b = await pictured([a('p-both11'), a('p-binned'), {id: 'p-lost11'}], early);
  const saved = new Map([['39001', visit('2026-01-02', 'mine', ['p-both11', 'p-lost11'], late)]]);
  const r = restore(b, saved);
  assert.deepEqual([r.take, r.photos, r.drop], [[], [], []]);
  assert.deepEqual(
    r.spare.map(s => [s.id, s.photo.id]),
    [['39001', 'p-both11']],
    'not one that was deleted here',
  );
  assert.deepEqual(restore(b).spare, [], 'a visit that is new here brings its photos anyway');
});
test('a picture can be shown, or it is as good as gone', () => {
  const data = jpeg(1).buffer;
  assert.deepEqual([...pictureIn({id: 'p-abc123', type: 'image/jpeg', data})], [...jpeg(1)]);
  for (const bad of [undefined, {data: undefined}, {data: bytes('no').buffer}])
    assert.equal(pictureIn(bad), null);
});
test('restore skips anything that makes no sense', async () => {
  const r = restore(
    await file([
      null,
      5,
      {fips: '99999', visitedOn: '2026-01-01'},
      {fips: '39001', visitedOn: '2199-01-01'},
      {fips: '39161', visitedOn: 'soon'},
      {fips: '39001', secondBuilding: {seenOn: '2026-01-01'}},
    ]),
  );
  assert.deepEqual(r.take, []);
  assert.equal(
    r.text,
    "1 visit is to a place this version doesn't have, so it was left out. Update the app and use the file again.",
  );
});
test('restore handles second buildings, without counting them', async () => {
  const r = restore(
    await file([
      {fips: '39041', visitedOn: null, secondBuilding: {seenOn: '2026-02-01', updatedAt: early}},
    ]),
  );
  assert.deepEqual(r.take, [['39041-2', visit('2026-02-01')]]);
  assert.equal(r.added, 0);
});
test('restore says which photos are missing', async () => {
  const x = (...photos) => ({fips: '39001', visitedOn: '2026-01-02', photos});
  const one = restore(await file([x({id: 'p-abc123', file: 'photos/gone.jpg'})]));
  assert.deepEqual(one.take[0][1].photoIds, []);
  assert.equal(one.text, '1 visit added. 1 photo wasn’t in the file, so add it again.');
  const two = restore(
    await file(
      [x({id: 'p-abc123', file: 'photos/not.jpg'}, {id: '../../x', file: 'photos/not.jpg'})],
      {'photos/not.jpg': bytes('hello')},
    ),
  );
  assert.deepEqual(two.photos, []);
  assert.equal(two.text, '1 visit added. 2 photos weren’t in the file, so add them again.');
  assert.equal(
    restore(claudeFile([{fips: '39001', visitedOn: '2026-01-02', photoIds: ['photo-0001']}]))
      .missing,
    1,
    'the Claude version lists photos it cannot hold',
  );
});
test('restore sums up', () => {
  assert.equal(
    restoredText({added: 2, newer: 1, same: 3, missing: 0}),
    '2 visits added, 1 visit updated, 3 visits already here.',
  );
  const here = {added: 0, newer: 0, same: 1, missing: 0};
  assert.equal(restoredText({...here, back: 1}), '1 visit already here. 1 lost photo is back.');
  assert.equal(
    restoredText({...here, back: 2, missing: 1}),
    '1 visit already here. 2 lost photos are back. 1 photo wasn’t in the file, so add it again.',
  );
  const trips = [{}, {}];
  assert.equal(restoredText({...here, trips}), '1 visit already here. 2 saved trips added.');
  assert.equal(
    restoredText({...here, trips: trips.slice(1), tripsHere: 2, missing: 1}),
    '1 visit already here. 1 saved trip added, 2 already here. 1 photo wasn’t in the file, so add it again.',
  );
  const none = {...here, same: 0};
  assert.equal(restoredText(none), 'No visits in that file.');
  assert.equal(restoredText({...none, tripsHere: 1}), '1 saved trip already here.');
});

/* ---------- saved trips ---------- */
const tripsFile = trips => readBackup(bytes({format: 3, owner: me, visits: [], trips}).buffer);
const planTrips = (trips, here = []) =>
  planRestore(tripsFile(trips), by, new Map(), new Map(here.map(t => [t.id, t])));
test('restore adds a saved trip that is missing, and leaves one that is here as it is', () => {
  const {updatedAt: _, ...trip} = saved();
  assert.deepEqual(
    planTrips([trip]).trips.map(({updatedAt, ...t}) => t),
    [trip],
  );
  const mine = saved({name: 'My own name for it', from: '39041'});
  const plan = planTrips([trip, {...trip, id: 't-ba9876543210', name: 'Fall loop'}], [mine]);
  assert.deepEqual([plan.trips.map(t => t.name), plan.tripsHere], [['Fall loop'], 1]);
});
test('two saved trips never get the same name', () => {
  const ids = ['t-ba9876543210', 't-aaaaaaaaaaaa'];
  const names = planTrips(
    ids.map(id => saved({id})),
    [saved()],
  ).trips.map(t => t.name);
  assert.deepEqual(names, ['Spring loop (2)', 'Spring loop (3)']);
});
test('a damaged saved trip in a backup is skipped, and so is a list that is not one', () => {
  assert.equal(planTrips([null, 5, saved({stops: []}), saved()]).trips.length, 1);
  for (const odd of [undefined, null, 'all', {0: saved()}])
    assert.deepEqual(planTrips(odd).trips, [], String(odd));
});
test("a friend's saved trips are not merged", () => {
  const plan = planMerge(tripsFile([saved()]), by, 'f-0a1b2c3d');
  assert.deepEqual(plan, {visits: {}, photos: [], missing: 0, strangers: 0});
});
