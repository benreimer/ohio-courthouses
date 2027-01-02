// The data every screen shares, and the actions that change it. No browser: storage is the
// real file on a stand-in database.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {fakeDb} from './fake-db.js';
import {inWords} from './in-words.js';
import {readBackup} from '../../app/backup/backup.ts';
import {troubleSaid} from '../../app/ui/troubleView.ts';
import {
  bytes,
  counties,
  sites,
  early,
  file,
  jpeg,
  late,
  loop,
  me,
  plainFile,
  saved,
  visit,
} from './made-up.js';
const load = () => import('../../app/state/state.ts');
let db;
let store;
let n = 0;
const kept = [];
const towns = [['Lima', 40.74, -84.1]];
const other = 'u-fedcba9876543210';
beforeEach(async () => {
  db = fakeDb();
  globalThis.indexedDB = db.indexedDB;
  kept.length = 0;
  const s = await import(`../../app/state/store.ts?state${++n}`);
  store = {
    ...s,
    setSetting: (id, value) => {
      kept.push([id, value]);
      return s.setSetting(id, value);
    },
  };
});
const pic = id => ({id, type: 'image/jpeg', data: jpeg(1).buffer});
const full = "That didn't save: the phone is out of storage.";
const sam = {
  id: 'f-1',
  name: 'Sam',
  color: 'gold',
  owner: other,
  mergedAt: early,
  visits: {39001: {visitedOn: '2026-01-05', notes: '', photoIds: ['f-1-p-abc123']}},
};
async function start({visits = [], friends = [], settings = {me}, own = []} = {}) {
  settings = {list: 'courthouse', ...settings};
  // the app, opened on a phone that already holds these
  for (const [id, v] of visits) await store.saveVisit(id, v);
  for (const f of friends) await store.saveFriend(f, {add: [pic('f-1-p-abc123')]});
  for (const [id, value] of Object.entries(settings)) await store.setSetting(id, value);
  for (const t of own) await store.saveTrip(t);
  kept.length = 0;
  const shared = inWords((await load()).makeShared(store));
  shared.setPlaces({counties, sites, towns});
  await shared.load();
  return shared;
}
const wait = ms => new Promise(ok => setTimeout(ok, ms));

test('before anything has loaded there is nothing to show, and nothing is claimed', async () => {
  const s = (await load()).makeShared(store).get();
  assert.deepEqual(
    [
      s.counties.length,
      s.towns.length,
      s.visits.size,
      s.friends.size,
      s.ready,
      s.trouble,
      s.open,
      s.goal,
      s.lastBackup,
      s.update,
      s.adding.size,
      s.picking,
      s.fit,
    ],
    [0, 0, 0, 0, false, null, null, 'mine', '', false, 0, '', 0],
  );
  assert.deepEqual([s.near, s.showing], [{miles: 50}, {what: 'ohio'}]);
});
test('opening reads everything the phone has, in one go', async () => {
  const near = {on: true, miles: 30, lat: 40, lng: -83, label: 'Lima', gps: false, setAt: ''};
  const {on, ...spot} = near;
  const s = await start({
    visits: [
      ['39001', visit('2026-01-02', 'Hi', ['p-abc123'])],
      ['39041-2', visit('2026-01-03')],
    ],
    friends: [sam],
    settings: {me, goal: 'all', mapsApp: 'waze', lastBackup: late, near},
  });
  const d = s.get();
  assert.deepEqual(
    [...d.visits],
    [
      ['39001', visit('2026-01-02', 'Hi', ['p-abc123'])],
      ['39041-2', visit('2026-01-03')],
    ],
  );
  assert.deepEqual([...d.friends.values()], [sam]);
  assert.deepEqual(
    [d.me, d.goal, d.mapsApp, d.lastBackup, d.near, d.showing, d.ready, d.trouble],
    [me, 'all', 'waze', late, spot, {what: 'near'}, true, null],
  );
  assert.deepEqual(kept, [], 'nothing had to be saved');
  assert.equal(d.fit, 1, 'the map goes to near me');
  assert.equal(
    (await start({settings: {me, near: {on: false, miles: 50}}})).get().fit,
    0,
    'and stays when it is off',
  );
  const again = inWords((await load()).makeShared(store));
  again.setPlaces({counties, sites, towns});
  let told = 0;
  again.watch(() => told++);
  await again.load();
  assert.equal(told, 1);
});
test('odd things on the phone are left out, and a phone with no id gets one that is kept', async () => {
  const s = await start({
    visits: [
      ['99999', visit('2026-01-02')],
      ['39001', visit('sometime')],
      ['39161', visit('2026-01-04')],
    ],
    settings: {goal: 'theirs', mapsApp: 'constructor', lastBackup: 'yesterday', near: 5, me: 'x'},
  });
  const d = s.get();
  assert.deepEqual([...d.visits.keys()], ['39161']);
  assert.deepEqual(
    [d.goal, d.lastBackup, d.near, d.showing],
    ['mine', '', {miles: 50}, {what: 'ohio'}],
  );
  assert.ok(['apple', 'google'].includes(d.mapsApp));
  assert.match(d.me, /^u-[0-9a-f]{16}$/);
  assert.deepEqual(kept, [['me', d.me]]);
});
test('if the phone cannot be read, the app says so and nothing counts as loaded', async () => {
  db.refuse = 9;
  const s = (await load()).makeShared(store);
  s.setPlaces({counties, sites, towns});
  await s.load();
  assert.equal(s.get().ready, false);
  assert.match(troubleSaid(s.get().trouble), /won't let the app save visits/);
  assert.equal(s.get().trouble.at, null, 'about no visit in particular');
  assert.equal(s.get().visits.size, 0);
});

test('a visit shows at once, is dated, and is on the phone when the save is done', async () => {
  const s = await start();
  const job = s.saveVisit('39001', visit('2026-01-02', 'Hi', ['p-abc123']), {
    add: [pic('p-abc123')],
  });
  const v = s.get().visits.get('39001');
  assert.equal(v.notes, 'Hi');
  assert.ok(v.updatedAt > late, 'stamped now');
  assert.deepEqual(db.rows('visits'), [], 'not written yet');
  assert.equal(await job, true);
  assert.equal(db.rows('visits')[0].updatedAt, v.updatedAt);
  assert.equal(db.rows('photos').length, 1);
  assert.equal(await s.saveVisit('39001', null, {drop: ['p-abc123']}), true);
  assert.equal(s.get().visits.size, 0);
  assert.deepEqual([db.rows('visits'), db.rows('photos')], [[], []]);
});
test('a screen told about a new photo can already ask for it', async () => {
  const s = await start();
  let asked;
  s.watch(() => {
    asked ??= store.photo('p-abc123');
  });
  await s.saveVisit('39001', visit('2026-01-02', '', ['p-abc123']), {add: [pic('p-abc123')]});
  assert.equal((await asked)?.id, 'p-abc123');
});
test('a visit that could not be saved is taken back, with the reason', async () => {
  const old = visit('2026-01-02', 'Old');
  const s = await start({visits: [['39001', old]]});
  db.full = 'p-toobig';
  const told = [];
  s.watch(() => told.push([s.get().visits.get('39001')?.notes, s.get().trouble]));
  assert.equal(
    await s.saveVisit(
      '39001',
      {...old, notes: 'New', photoIds: ['p-toobig']},
      {add: [pic('p-toobig')]},
    ),
    false,
  );
  assert.deepEqual(told, [
    ['New', null],
    ['Old', {why: 'full', at: '39001'}],
  ]);
  assert.deepEqual(s.get().visits.get('39001'), old);
  assert.equal(await s.saveVisit('39041', visit('2026-01-03')), true);
  assert.equal(s.get().trouble, null, 'the next save that works clears it');
});
test('a save that fails goes back to the last one that worked, not to how the app was opened', async () => {
  const old = visit('2026-01-02', 'Old');
  const s = await start({visits: [['39001', old]]});
  await s.saveVisit('39001', {...old, notes: 'Newer'});
  await s.saveVisit('39041', visit('2026-01-03'));
  for (const id of ['39001', '39041']) {
    db.full = id;
    assert.equal(await s.saveVisit(id, {...s.get().visits.get(id), notes: 'Too much'}), false);
  }
  assert.equal(s.get().visits.get('39001').notes, 'Newer');
  assert.equal(s.get().visits.get('39041')?.notes, '');
});
test('after two saves in a row that both fail, the screen shows what the phone really has', async () => {
  const old = visit('2026-01-02', 'Old');
  const s = await start({visits: [['39001', old]]});
  db.full = 'p-toobig';
  const bad = {add: [pic('p-toobig')]};
  const a = s.saveVisit('39001', {...old, notes: 'New'}, bad);
  const b = s.saveVisit('39001', {...old, notes: 'New', visitedOn: '2026-01-09'}, bad);
  assert.deepEqual([await a, await b], [false, false]);
  assert.deepEqual(s.get().visits.get('39001'), old);
  assert.equal(db.rows('visits')[0].notes, 'Old');
  const c = s.saveVisit('39161', old, bad);
  const d = s.saveVisit('39161', null, bad);
  assert.deepEqual([await c, await d], [false, false]);
  assert.equal(
    s.get().visits.has('39161'),
    false,
    'one that was never saved is not left on the screen',
  );
});
test('a save that fails late does not undo a newer change to the same visit', async () => {
  const s = await start();
  db.full = 'p-toobig';
  const a = s.saveVisit('39001', visit('2026-01-02', 'first', ['p-toobig']), {
    add: [pic('p-toobig')],
  });
  const b = s.saveVisit('39001', visit('2026-01-02', 'second'));
  assert.deepEqual([await a, await b], [false, true]);
  assert.equal(s.get().visits.get('39001').notes, 'second');
});

test('restore adds what is missing, keeps what is newer here, and says what it did', async () => {
  const s = await start({visits: [['39001', visit('2026-01-02', 'Mine', [], late)]]});
  const text = await s.restore(
    await file(
      [
        {fips: '39001', visitedOn: '2026-01-01', updatedAt: early},
        {fips: '39161', visitedOn: '2026-01-03', photos: [{id: 'p-abc123', file: 'photos/a.jpg'}]},
      ],
      {'photos/a.jpg': jpeg(1)},
    ),
  );
  assert.equal(text, '1 visit added, 1 visit already here.');
  assert.equal(s.get().visits.get('39001').notes, 'Mine');
  assert.deepEqual(s.get().visits.get('39161').photoIds, ['p-abc123']);
  assert.equal(db.rows('photos').length, 1);
});
test('a visit marked while a restore is being written is kept', async () => {
  const s = await start();
  const job = s.restore(plainFile([{fips: '39001', visitedOn: '2026-01-01'}]));
  await wait(0);
  const mark = s.saveVisit('39161', visit('2026-01-09'));
  await Promise.all([job, mark]);
  assert.deepEqual([...s.get().visits.keys()].sort(), ['39001', '39161']);
});
test('if the same county is marked while a restore writes it, the screen and the phone still agree', async () => {
  const s = await start();
  const job = s.restore(plainFile([{fips: '39001', visitedOn: '2026-01-01'}]));
  await wait(0);
  const mark = s.saveVisit('39001', visit('2026-01-09', 'just now'));
  await Promise.all([job, mark]);
  assert.equal(db.rows('visits')[0].visitedOn, '2026-01-09');
  assert.equal(s.get().visits.get('39001').visitedOn, '2026-01-09');
});
test('a new phone carries on as the same person, and a phone with a backup of its own does not', async () => {
  const theirs = () => file([{fips: '39001', visitedOn: '2026-01-01'}], {}, other);
  let s = await start();
  await s.restore(await theirs());
  assert.equal(s.get().me, other);
  assert.deepEqual(kept, [['me', other]]);
  db = fakeDb();
  globalThis.indexedDB = db.indexedDB;
  store = {...(await import(`../../app/state/store.ts?state${++n}`))};
  s = await start({settings: {me, lastBackup: late}});
  await s.restore(await theirs());
  assert.equal(s.get().me, me);
});
test('a restore that does not fit changes nothing', async () => {
  const s = await start({visits: [['39001', visit('2026-01-02')]]});
  const before = s.get().visits;
  db.full = 'p-toobig';
  const text = await s.restore(
    await file(
      [{fips: '39161', visitedOn: '2026-01-03', photos: [{id: 'p-toobig', file: 'photos/a.jpg'}]}],
      {'photos/a.jpg': jpeg(1)},
    ),
  );
  assert.match(text, /out of storage, so nothing was restored/);
  assert.equal(s.get().visits, before);
});

test('a visit that was restored since the last backup still has to be backed up', async () => {
  const {notKept} = await import('../../app/places/visits.ts');
  const left = s => notKept(s.get());
  const old = fips => plainFile([{fips, visitedOn: '2020-01-02', updatedAt: early}]);
  const s = await start({visits: [['39001', visit('2026-01-02')]]});
  s.backedUp(new Date().toISOString());
  assert.equal(left(s), 0);
  await wait(2);
  assert.equal(await s.restore(old('39161')), '1 visit added.');
  assert.equal(left(s), 1, 'the last backup does not have it');
  assert.equal(await s.restore(old('39001')), '1 visit already here.');
  assert.equal(left(s), 1, 'this one was left as it was');
  const again = inWords((await load()).makeShared(store));
  again.setPlaces({counties, sites, towns});
  await again.load();
  assert.equal(left(again), 1, 'also after closing the app');
  await wait(2);
  again.backedUp(new Date().toISOString());
  assert.equal(left(again), 0, 'the next backup has it');
  db.full = '39041';
  await again.restore(old('39041'));
  assert.equal(left(again), 0, 'a restore that did not fit leaves the count alone');
});
test('a lost photo comes back from an older backup, and its visit has to be backed up again', async () => {
  const {notKept} = await import('../../app/places/visits.ts');
  const mine = visit('2026-01-02', 'Mine', ['p-lost11', 'p-broken', 'p-here11'], early);
  const s = await start({visits: [['39001', mine]]});
  await store.saveVisit('39001', mine, {
    add: [{...pic('p-broken'), data: new Uint8Array([1, 2]).buffer}, pic('p-here11')],
  });
  s.backedUp(new Date().toISOString());
  await wait(2);
  s.openPlace('39001', 'list');
  const {open} = s.get();
  const photos = ['p-lost11', 'p-broken', 'p-here11', 'p-binned'].map((id, i) => ({
    id,
    file: `photos/${i}.jpg`,
  }));
  const b = await file(
    [{fips: '39001', visitedOn: '2020-01-01', updatedAt: '2020-01-01T10:00:00.000Z', photos}],
    Object.fromEntries(photos.map((p, i) => [p.file, jpeg(i, 9)])),
  );
  assert.equal(await s.restore(b), '1 visit already here. 2 lost photos are back.');
  assert.deepEqual(s.get().visits.get('39001'), mine, 'the visit itself is as it was');
  assert.deepEqual(
    db
      .rows('photos')
      .map(p => [p.id, new Uint8Array(p.data).at(-1)])
      .sort(),
    [
      ['p-broken', 9],
      ['p-here11', 1],
      ['p-lost11', 9],
    ],
    'the good one is left alone, and the deleted one stays deleted',
  );
  assert.equal(notKept(s.get()), 1, 'the last backup does not have them');
  assert.deepEqual([s.get().open.id, s.get().open.from], [open.id, open.from]);
  assert.notEqual(s.get().open.n, open.n, 'an open card reads its photos again');
  const again = s.get();
  assert.equal(await s.restore(b), '1 visit already here.');
  assert.deepEqual([s.get().restored, s.get().open], [again.restored, again.open]);
});
test('a photo another phone has lost is not deleted here, for you or for a friend', async () => {
  const lost = (id, owner) =>
    file([{fips: '39001', visitedOn: '2026-01-09', updatedAt: late, photos: [{id}]}], {}, owner);
  const s = await start({friends: [sam]});
  await store.saveVisit('39001', visit('2026-01-02', '', ['p-mine11']), {add: [pic('p-mine11')]});
  await s.load();
  assert.equal(await s.restore(await lost('p-mine11', me)), '1 visit updated.');
  assert.deepEqual(s.get().visits.get('39001').photoIds, ['p-mine11']);
  assert.match(await s.merge(await lost('p-abc123', other), 'f-1', 'Sam'), /1 visit, 0 new\.$/);
  assert.deepEqual(s.get().friends.get('f-1').visits['39001'].photoIds, ['f-1-p-abc123']);
  assert.deepEqual(
    db.rows('photos').map(p => p.id),
    ['f-1-p-abc123', 'p-mine11'],
  );
});
test('what looks at everything waits for a restore, and the next restore waits for it', async () => {
  const s = await start();
  const seen = [];
  const one = fips => plainFile([{fips, visitedOn: '2026-01-01'}]);
  await Promise.all([
    s.restore(one('39001')),
    s.atRest(async () => {
      seen.push(s.get().visits.size);
      await wait(20);
      seen.push(s.get().visits.size);
    }),
    s.restore(one('39161')),
  ]);
  assert.deepEqual([seen, s.get().visits.size], [[1, 1], 2]);
  await assert.rejects(s.atRest(() => Promise.reject(new Error('no'))));
  assert.equal(await s.atRest(async () => 'fine'), 'fine', 'one that fails holds nothing up');
});

test('a friend is merged, merged again, renamed and removed', async () => {
  const s = await start();
  const only = () => [...s.get().friends.values()];
  assert.match(
    await s.merge(
      await file([{fips: '39001', visitedOn: '2026-01-05'}], {}, other),
      undefined,
      'Sam',
    ),
    /^Merged Sam's file: 1 visit/,
  );
  const [first] = only();
  assert.match(first.id, /^f-[0-9a-f]{8}$/);
  assert.deepEqual([first.name, first.owner], ['Sam', other]);
  assert.equal(s.get().visits.size, 0, 'yours are left alone');
  assert.match(
    await s.merge(plainFile([{fips: '39161', visitedOn: '2026-01-06'}]), first.id, 'ignored'),
    /1 new, 1 removed/,
  );
  assert.deepEqual(
    [only().length, only()[0].name, only()[0].owner, Object.keys(only()[0].visits)],
    [1, 'Sam', other, ['39161']],
  );
  assert.equal(await s.edit(first.id, {name: 'Samuel'}), '');
  assert.equal(only()[0].name, 'Samuel');
  assert.equal(db.rows('friends')[0].name, 'Samuel');
  assert.match(await s.remove(first.id), /^Removed Samuel's visits/);
  assert.deepEqual([only(), db.rows('friends')], [[], []]);
  assert.match(await s.merge(plainFile([]), undefined, 'Nobody'), /nothing was merged/);
  assert.deepEqual(only(), []);
});
test('a friend has a color: the next one nobody has, unless one is picked, and it is kept', async () => {
  const s = await start();
  const colors = () => [...s.get().friends.values()].map(f => [f.name, f.color]);
  const theirs = () => plainFile([{fips: '39001', visitedOn: '2026-01-05'}]);
  await Promise.all([
    s.merge(theirs(), undefined, 'Sam'),
    s.merge(theirs(), undefined, 'Kit'),
    s.merge(theirs(), undefined, 'Alex', 'pink'),
  ]);
  const three = [
    ['Sam', 'gold'],
    ['Kit', 'orange'],
    ['Alex', 'pink'],
  ];
  assert.deepEqual(colors(), three, 'also when all of them come at the same moment');
  await s.merge(theirs(), undefined, 'Alex');
  assert.deepEqual(colors(), three, 'a newer file keeps it');
  await s.merge(theirs(), undefined, 'Alex', 'green');
  assert.equal(colors()[2][1], 'green', 'unless another one is picked with it');
  const [{id}] = s.get().friends.values();
  assert.equal(await s.edit(id, {color: 'purple'}), '');
  assert.deepEqual(colors()[0], ['Sam', 'purple'], 'the name stays');
  assert.equal(await s.edit(id, {name: 'Samuel', color: 'pink'}), '');
  assert.deepEqual(colors()[0], ['Samuel', 'pink']);
  assert.deepEqual(
    db
      .rows('friends')
      .map(f => f.color)
      .sort(),
    ['green', 'orange', 'pink'],
    'on the phone too',
  );
});
test('a new friend is always shown, and a newer file from one leaves the choice alone', async () => {
  const s = await start({friends: [sam]});
  const file = () => plainFile([{fips: '39161', visitedOn: '2026-01-05'}]);
  for (const showFriend of ['mine', 'f-1']) {
    s.showOnly(showFriend);
    await s.merge(file(), 'f-1', 'Sam');
    assert.equal(s.get().showFriend, showFriend);
    await s.merge(file(), undefined, `New ${showFriend}`);
    assert.equal(s.get().showFriend, '');
    await wait(15);
    assert.equal(db.rows('settings').find(x => x.id === 'showFriend').value, '');
  }
});
test('which friend is shown is kept on the phone', async () => {
  const s = await start({friends: [sam]});
  assert.equal(s.get().showFriend, '');
  s.showOnly('f-1');
  assert.equal(s.get().showFriend, 'f-1');
  await wait(15);
  assert.equal(db.rows('settings').find(x => x.id === 'showFriend').value, 'f-1');
  s.showOnly('');
  await wait(15);
  assert.equal(db.rows('settings').find(x => x.id === 'showFriend').value, '');
});
test('changes to a friend are made one at a time, each to what is there by then', async () => {
  const newer = () => plainFile(['39041', '39161'].map(fips => ({fips, visitedOn: '2026-01-06'})));
  const now = s => [...s.get().friends.values()].map(f => [f.name, Object.keys(f.visits)]);
  const kept = () => db.rows('friends').map(f => [f.name, Object.keys(f.visits)]);
  const both = [['Samuel', ['39041', '39161']]];
  let s = await start({friends: [sam]});
  await Promise.all([s.merge(newer(), 'f-1', 'Sam'), s.edit('f-1', {name: 'Samuel'})]);
  assert.deepEqual([now(s), kept()], [both, both], 'renamed while a newer file was being written');
  s = await start({friends: [sam]});
  await Promise.all([s.edit('f-1', {name: 'Samuel'}), s.merge(newer(), 'f-1', 'Sam')]);
  assert.deepEqual([now(s), kept()], [both, both], 'and the other way around');
  s = await start({friends: [sam]});
  const [gone, said] = await Promise.all([s.remove('f-1'), s.edit('f-1', {name: 'Samuel'})]);
  assert.match(gone, /^Removed Sam's visits/);
  assert.equal(said, "That friend isn't on this phone any more.");
  assert.deepEqual(
    [now(s), kept(), db.rows('photos')],
    [[], [], []],
    'a friend who was removed stays removed',
  );
  assert.equal(await s.remove('f-1'), "That friend isn't on this phone any more.");
  assert.match(
    await s.merge(newer(), 'f-1', 'Sam'),
    /^Merged Sam's file: 2 visits\.$/,
    'a file for a friend who was removed starts a new list',
  );
  assert.deepEqual(now(s), [['Sam', ['39041', '39161']]]);
  db.full = 'f-1';
  s = await start({friends: []});
  db.full = null;
  await s.merge(newer(), undefined, 'Sam');
  const [{id}] = s.get().friends.values();
  db.full = id;
  assert.equal(await s.edit(id, {name: 'Samuel'}), full);
  db.full = null;
  assert.equal(await s.edit(id, {name: 'Samuel'}), '', 'one that fails does not hold up the next');
});
test('two backups restored at the same moment: the newer visit is kept, on the screen and on the phone', async () => {
  const of = (at, notes, photo) =>
    file(
      [
        {
          fips: '39001',
          visitedOn: '2026-01-02',
          notes,
          updatedAt: at,
          photos: [{id: photo, file: 'photos/a.jpg'}],
        },
      ],
      {'photos/a.jpg': jpeg(1)},
    );
  const newer = await of(late, 'Newer', 'p-newer1');
  const older = await of(early, 'Older', 'p-older1');
  for (const [files, last] of [
    [[newer, older], /^1 visit already here/],
    [[older, newer], /^1 visit updated/],
  ]) {
    db = fakeDb();
    globalThis.indexedDB = db.indexedDB;
    store = await import(`../../app/state/store.ts?state${++n}`);
    const s = await start();
    const said = await Promise.all(files.map(b => s.restore(b)));
    assert.equal(said[0], '1 visit added.');
    assert.match(said[1], last, 'worked out from what the first one left');
    assert.equal(s.get().visits.get('39001').notes, 'Newer');
    assert.deepEqual(
      db.rows('visits').map(v => [v.notes, v.photoIds]),
      [['Newer', ['p-newer1']]],
    );
    assert.deepEqual(
      db.rows('photos').map(p => p.id),
      ['p-newer1'],
      'and only its photo',
    );
  }
});
test('two files from one new friend at the same moment make one friend', async () => {
  const visits = codes => codes.map(fips => ({fips, visitedOn: '2026-01-05'}));
  const now = s => [...s.get().friends.values()].map(f => [f.name, Object.keys(f.visits)]);
  const one = [['Sam', ['39041', '39161']]];
  let s = await start();
  await Promise.all([
    s.merge(await file(visits(['39001']), {}, other), undefined, 'Sam'),
    s.merge(await file(visits(['39041', '39161']), {}, other), undefined, 'Samuel'),
  ]);
  assert.deepEqual([now(s), db.rows('friends').length], [one, 1], 'known by the id in the file');
  for (const f of [...s.get().friends.keys()]) await s.remove(f);
  await Promise.all([
    s.merge(plainFile(visits(['39001'])), undefined, 'Sam'),
    s.merge(plainFile(visits(['39041', '39161'])), undefined, 'sam'),
  ]);
  assert.deepEqual(
    [now(s), db.rows('friends').length],
    [one, 1],
    'or by the name, when the file has no id',
  );
});
test('a restore that fails does not hold up the next one, or a merge', async () => {
  const s = await start({friends: [sam]});
  const big = await file(
    [{fips: '39161', visitedOn: '2026-01-03', photos: [{id: 'p-toobig', file: 'photos/a.jpg'}]}],
    {'photos/a.jpg': jpeg(1)},
  );
  db.full = 'p-toobig';
  const said = await Promise.all([
    s.restore(big),
    s.restore(plainFile([{fips: '39001', visitedOn: '2026-01-02'}])),
    s.edit('f-1', {name: 'Samuel'}),
  ]);
  assert.match(said[0], /out of storage, so nothing was restored/);
  assert.deepEqual(said.slice(1), ['1 visit added.', '']);
  assert.deepEqual([...s.get().visits.keys()], ['39001']);
});
test('a friend that could not be saved changes nothing, and the reason is given', async () => {
  const s = await start({friends: [sam]});
  const before = s.get().friends;
  db.full = 'f-1';
  assert.match(
    await s.merge(plainFile([{fips: '39161', visitedOn: '2026-01-06'}]), 'f-1', 'Sam'),
    /out of storage, so nothing was merged/,
  );
  assert.equal(await s.edit('f-1', {name: 'Samuel'}), full);
  assert.equal(s.get().friends, before);
});

test('which county is open, and where it was opened from', async () => {
  const s = await start();
  s.openPlace('39001', 'list');
  const first = s.get().open;
  assert.deepEqual([first.id, first.from], ['39001', 'list']);
  s.openPlace('39001', 'map');
  assert.notEqual(s.get().open.n, first.n, 'opening it again starts the card over');
  s.closePlace();
  assert.equal(s.get().open, null);
});
test('an open card knows your visits from when it was opened, so it can tell a new badge', async () => {
  const s = await start({visits: [['39041', visit('2026-01-02')]]});
  const before = s.get().visits;
  s.openPlace('39001', 'list');
  await s.saveVisit('39001', visit('2026-01-03'));
  assert.equal(s.get().open.had, before);
  s.openPlace('39161', 'list');
  assert.equal(s.get().open.had, s.get().visits, 'the next one starts from here');
  // a restored backup can bring a pile of them, and none of those is news
  await s.restore(
    plainFile([
      {fips: '39001', visitedOn: '2020-01-01'},
      {fips: '39161', visitedOn: '2026-01-01'},
    ]),
  );
  assert.equal(s.get().open.had, s.get().visits);
  s.openPlace('39041', 'list');
  const {n} = s.get().open;
  await s.restore(plainFile([{fips: '39041', visitedOn: '2020-01-01'}]));
  assert.equal(s.get().open.n, n, 'a card that nothing changed for stays as it is');
});
test('photos are saved one at a time onto the visit as it is by then, and the ones still coming are counted', async () => {
  const s = await start({visits: [['39001', visit('2026-01-02', 'Old')]]});
  const left = [];
  s.watch(() =>
    left.push([s.get().adding.get('39001') ?? 0, s.get().visits.get('39001')?.photoIds.length]),
  );
  let read = 0;
  const bad = await s.addPhotos('39001', ['one', 'not a picture', 'two'], async f => {
    await wait(1);
    if (++read === 1) await s.saveVisit('39001', {...s.get().visits.get('39001'), notes: 'New'});
    if (f === 'not a picture') throw new Error('no');
    return jpeg(read).buffer;
  });
  assert.equal(bad, 1);
  assert.deepEqual(left, [
    [3, 0],
    [3, 0],
    [2, 1],
    [1, 1],
    [0, 2],
  ]);
  const v = s.get().visits.get('39001');
  assert.equal(v.notes, 'New');
  assert.deepEqual(
    db
      .rows('photos')
      .map(p => p.id)
      .sort(),
    [...v.photoIds].sort(),
  );
  assert.equal(s.get().adding.size, 0);
});
test('a photo for a visit that was removed meanwhile is dropped', async () => {
  const s = await start({visits: [['39001', visit('2026-01-02')]]});
  assert.equal(
    await s.addPhotos('39001', ['one'], async () => {
      await s.saveVisit('39001', null);
      return jpeg(1).buffer;
    }),
    0,
  );
  assert.equal(s.get().visits.size, 0);
  assert.deepEqual([db.rows('visits'), db.rows('photos')], [[], []]);
  assert.equal(s.get().adding.size, 0);
});
test('choices are kept on the phone', async () => {
  const s = await start();
  s.setGoal('all');
  s.useMapsApp('waze');
  s.backedUp(late);
  assert.deepEqual([s.get().goal, s.get().mapsApp, s.get().lastBackup], ['all', 'waze', late]);
  assert.deepEqual(kept, [
    ['goal', 'all'],
    ['mapsApp', 'waze'],
    ['lastBackup', late],
    ['tripsBackup', late],
  ]);
});
test('the starting point is put right at once, and written once the slider stops', async () => {
  const s = await start();
  for (const miles of [10, 20, 30]) s.moveNear({on: true, miles});
  assert.deepEqual([s.get().near, s.get().showing], [{miles: 30}, {what: 'near'}]);
  assert.deepEqual(kept, []);
  await wait(500);
  assert.deepEqual(kept, [['near', {on: true, miles: 30}]]);
  s.moveNear({lat: 40.5, lng: -83.5, label: 'Marion', gps: false, setAt: ''});
  assert.deepEqual(s.get().near, {
    miles: 30,
    lat: 40.5,
    lng: -83.5,
    label: 'Marion',
    gps: false,
    setAt: '',
  });
  s.moveNear({miles: 900});
  assert.equal(s.get().near.miles, 50);
  s.moveNear({on: false});
  assert.deepEqual(s.get().showing, {what: 'ohio'});
  await wait(500);
  assert.deepEqual(
    kept.at(-1),
    ['near', {on: false, miles: 50, lat: 40.5, lng: -83.5, label: 'Marion', gps: false, setAt: ''}],
    'off, with its place kept',
  );
});

test('the map is told to show near me again, except after a small move', async () => {
  const s = await start();
  const n = s.get().fit;
  s.moveNear({on: true, miles: 20});
  assert.equal(s.get().fit, n + 1);
  s.moveNear({on: true, miles: 20});
  assert.equal(s.get().fit, n + 2, 'choosing the same place again brings it back into view');
  s.moveNear({lat: 40.5001}, false);
  assert.equal(s.get().fit, n + 2);
});
test('waiting for a tap on the map closes the card, and ends with a starting point, a cancel, or near me turned off', async () => {
  const s = await start();
  const n = () => s.get().fit;
  s.openPlace('39001', 'list');
  let was = n();
  s.aim('near');
  assert.deepEqual([s.get().picking, s.get().open, n()], ['near', null, was + 1]);
  let told = 0;
  s.watch(() => told++);
  s.aim('near');
  assert.equal(told, 0);
  s.moveNear({miles: 30});
  assert.equal(s.get().picking, 'near', 'the distance can still be changed');
  was = n();
  s.aim('');
  assert.deepEqual([s.get().picking, n()], ['', was + 1]);
  s.aim('near');
  s.moveNear({on: true, lat: 40.5, lng: -83.5, label: 'Marion', gps: false, setAt: ''});
  assert.equal(s.get().picking, '');
  s.aim('near');
  s.moveNear({on: false});
  assert.equal(s.get().picking, '');
});

const trips = [loop];
async function onTrips(settings = {}) {
  for (const [id, value] of Object.entries({me, list: 'courthouse', ...settings}))
    await store.setSetting(id, value);
  kept.length = 0;
  const s = inWords((await load()).makeShared(store));
  s.setPlaces({counties, sites, towns, trips});
  await s.load();
  return s;
}
const here = {on: true, miles: 30, lat: 40, lng: -83, label: 'Lima', gps: false, setAt: ''};
const {on: _, ...lima} = here;
const now = s => s.get().showing;
const OHIO = {what: 'ohio'};
const NEAR = {what: 'near'};
const TRIPS = {what: 'trips'};
const on = from => ({what: 'trip', id: loop.id, from});
test('planning a trip, opening one, starting it somewhere else and closing it', async () => {
  const s = await onTrips();
  const n = () => s.get().fit;
  assert.deepEqual(now(s), OHIO);
  s.planTrip();
  assert.deepEqual(now(s), TRIPS);
  let was = n();
  s.openTrip(loop.id);
  assert.deepEqual(now(s), on('39001'));
  assert.equal(n(), was + 1, 'the map goes to it');
  assert.deepEqual(kept.at(-1), ['trip', {id: loop.id, from: '39001'}]);
  was = n();
  s.startTripAt('39041');
  assert.deepEqual(now(s), on('39041'));
  assert.equal(n(), was, 'the same loop, so the map stays');
  assert.deepEqual(kept.at(-1), ['trip', {id: loop.id, from: '39041'}]);
  s.closeTrip();
  assert.deepEqual(now(s), OHIO);
  assert.equal(n(), was + 1);
  assert.deepEqual(kept.at(-1), ['trip', null]);
  s.openTrip('oh-loop-gone');
  assert.deepEqual(now(s), OHIO, 'only a trip the app has');
  s.startTripAt('39041');
  assert.deepEqual(now(s), OHIO, 'nothing to start');
  s.openTrip(loop.id);
  s.planTrip();
  assert.deepEqual([now(s), kept.at(-1)], [TRIPS, ['trip', null]], 'back to all the trips');
});
test('closing the trips goes back to what they were opened from, near me too', async () => {
  const s = await onTrips({near: here});
  s.planTrip();
  s.openTrip(loop.id);
  s.back();
  const {fit} = s.get();
  s.closeTrip();
  assert.deepEqual([now(s), s.get().near], [NEAR, lima]);
  assert.equal(s.get().fit, fit + 1, 'the map goes to it');
  assert.deepEqual(settingsOf('near').at(-1), here, 'also when the app is opened again');
  s.moveNear({on: false});
  s.planTrip();
  s.closeTrip();
  assert.deepEqual(now(s), OHIO, 'not to what it was the time before');
  // the app was closed with a trip open
  const later = await onTrips({trip: {id: loop.id, from: '39161'}, near: {...here, on: false}});
  later.closeTrip();
  assert.deepEqual(now(later), OHIO);
});
test('back goes to all the trips, or to the form a trip was just made with', async () => {
  const s = await onTrips();
  s.openTrip(loop.id);
  s.back();
  assert.deepEqual(now(s), TRIPS);
  s.planRoute();
  s.back();
  assert.deepEqual(now(s), TRIPS);
  s.planRoute();
  s.moveRoute({...ends, miles: 25});
  s.makeTrip(custom);
  s.back();
  assert.deepEqual([now(s), s.get().route.miles], [{what: 'route'}, 25], 'as it was filled in');
  s.back();
  assert.deepEqual(now(s), TRIPS);
  s.openTrip('custom');
  s.back();
  assert.deepEqual(now(s), TRIPS, 'it was opened from the list');
  s.makeTrip(custom);
  assert.equal(await s.saveTrip('To Marion'), '');
  s.back();
  assert.deepEqual(now(s), TRIPS, 'once it is saved the form is empty');
});
test('one thing is showing at a time, whichever comes second', async () => {
  const s = await onTrips({near: here});
  assert.deepEqual(now(s), NEAR);
  s.openPlace('39001', 'list');
  s.planTrip();
  assert.deepEqual(
    [now(s), s.get().near, s.get().open],
    [TRIPS, lima, null],
    'near me goes off, and keeps its place',
  );
  assert.deepEqual(
    kept.filter(k => k[0] === 'near'),
    [['near', {...here, on: false}]],
    'and stays off when the app is opened again',
  );
  s.openTrip(loop.id);
  s.moveNear({on: true});
  assert.deepEqual(now(s), NEAR);
  assert.deepEqual(kept.filter(k => k[0] === 'trip').at(-1), ['trip', null]);
  s.planTrip();
  s.moveNear({on: true});
  assert.deepEqual(now(s), NEAR);
  s.openTrip(loop.id);
  assert.deepEqual(
    [now(s), kept.filter(k => k[0] === 'near').at(-1)],
    [on('39001'), ['near', {...here, on: false}]],
  );
  s.aim('near');
  s.planTrip();
  assert.equal(s.get().picking, '', 'a tap is no longer waited for');
});
test('near me can change without coming on, and turning it off leaves a trip alone', async () => {
  const s = await onTrips();
  s.openTrip(loop.id);
  kept.length = 0;
  s.moveNear({miles: 20});
  s.moveNear({on: false});
  assert.deepEqual([now(s), s.get().near], [on('39001'), {miles: 20}]);
  await wait(500);
  assert.deepEqual(kept.at(-1), ['near', {on: false, miles: 20}]);
  assert.deepEqual(
    kept.filter(k => k[0] === 'trip'),
    [],
    'and the trip is not saved again',
  );
});
test('an open trip is there again after closing the app, and an odd one is not', async () => {
  let s = await onTrips({trip: {id: loop.id, from: '39161'}, near: here});
  assert.deepEqual(
    [now(s), s.get().near],
    [on('39161'), lima],
    'the app was closed before near me was written as off',
  );
  assert.equal(s.get().fit, 1);
  s = await onTrips({trip: {id: 'oh-loop-gone', from: '39161'}, near: {on: false, miles: 50}});
  assert.deepEqual(now(s), OHIO);
  assert.equal(s.get().fit, 0);
});

/* ---------- a custom trip ---------- */
const columbus = {lat: 40, lng: -83, town: 'Columbus', spot: false};
const marion = {lat: 40.6, lng: -83.1, town: 'Marion', spot: false};
const ends = {from: columbus, to: marion};
const line = [
  [40, -83],
  [40.6, -83.1],
];
const road = {line, miles: 45, minutes: 60};
const custom = {
  id: 'custom',
  name: 'Columbus to Marion',
  stops: [['39041', 20, 30]],
  way: {...ends, first: [25, 30], line},
};
const settingsOf = name => kept.filter(k => k[0] === name).map(k => k[1]);
test('making a custom trip: another start or end needs another road, and the distance does not', async () => {
  const s = await onTrips();
  s.planRoute();
  assert.deepEqual(now(s), {what: 'route'});
  s.aim('from');
  s.moveRoute({from: columbus});
  assert.equal(s.get().picking, '', 'the tap that was waited for');
  s.moveRoute({to: marion});
  s.foundRoad(ends, road);
  assert.deepEqual(s.get().route, {...ends, miles: 10, unseen: false, road});
  assert.deepEqual(
    settingsOf('route').at(-1).road,
    road,
    'kept at once, for when there is no signal',
  );
  s.moveRoute({miles: 25});
  s.moveRoute({unseen: true});
  assert.deepEqual(s.get().route, {...ends, miles: 25, unseen: true, road});
  await wait(500);
  assert.equal(settingsOf('route').at(-1).miles, 25, 'written once the slider stops');
  s.moveRoute({to: {...marion, lat: 40.7}});
  assert.equal(s.get().route.road, null);
  assert.equal(s.get().route.from.town, 'Columbus');
});
test('closing the panel stops waiting for a tap on the map', async () => {
  const s = await onTrips();
  s.planRoute();
  s.aim('from');
  s.closeTrip();
  assert.equal(s.get().picking, '');
});
test('one end that arrives leaves the tap for the other one waiting', async () => {
  const s = await onTrips();
  s.planRoute();
  s.aim('to');
  const {fit} = s.get();
  s.moveRoute({from: columbus});
  assert.deepEqual([s.get().picking, s.get().fit], ['to', fit], 'and the map where it is');
  s.moveRoute({to: marion});
  assert.equal(s.get().picking, '');
});
test('a road that arrives after the panel is closed is kept, and the map stays where it is', async () => {
  const s = await onTrips();
  s.planRoute();
  s.moveRoute(ends);
  s.closeTrip();
  const {fit} = s.get();
  s.foundRoad(ends, road);
  assert.deepEqual([s.get().fit, s.get().route.road], [fit, road]);
});
test('a road that swings far from Ohio is still a road', async () => {
  const s = await onTrips();
  s.planRoute();
  s.moveRoute(ends);
  const south = {...road, line: [line[0], [35.9, -84], line[1]]};
  s.foundRoad(ends, south);
  s.moveRoute({miles: 20});
  assert.deepEqual(s.get().route.road, south, 'after the slider');
  s.makeTrip({...custom, way: {...custom.way, line: south.line}});
  assert.equal(await s.saveTrip('By the south'), '');
  const [own] = (await again()).get().savedTrips.values();
  assert.deepEqual(own.way.line, south.line, 'after closing the app');
});
const EMPTY = {from: null, to: null, miles: 10, unseen: false, road: null};
test('starting over empties the route and forgets the trip made from it, on the phone too', async () => {
  const s = await onTrips();
  s.planRoute();
  s.moveRoute({...ends, miles: 25, unseen: true});
  s.foundRoad(ends, road);
  s.makeTrip(custom);
  s.planRoute(custom.way);
  s.aim('from');
  s.startOver();
  const {route, custom: left, picking, showing} = s.get();
  assert.deepEqual([route, left, picking, showing.what], [EMPTY, null, '', 'route']);
  s.foundRoad(ends, road);
  assert.deepEqual(s.get().route, EMPTY, 'an answer about the old one is of no use');
  await wait(15);
  const later = await again();
  assert.deepEqual([later.get().route, later.get().custom], [EMPTY, null]);
});
test('once a custom trip is saved, its route makes way for the next one', async () => {
  const s = await onTrips();
  s.planRoute();
  s.moveRoute({...ends, miles: 25});
  s.foundRoad(ends, road);
  s.makeTrip(custom);
  assert.equal(await s.saveTrip('To Marion'), '');
  assert.deepEqual(s.get().route, EMPTY);
  await wait(15);
  assert.deepEqual((await again()).get().route, EMPTY);
  // one that is being filled in for the next trip stays
  s.planRoute();
  s.moveRoute(ends);
  s.makeTrip(custom);
  const toledo = {lat: 41.6, lng: -83.5, town: 'Toledo', spot: false};
  s.moveRoute({from: toledo});
  assert.equal(await s.saveTrip('Another one'), '');
  assert.equal(s.get().route.from.town, 'Toledo');
  s.openTrip(loop.id);
  assert.equal(await s.saveTrip('A loop'), '');
  assert.equal(s.get().route.from.town, 'Toledo', 'and a pre-built trip has nothing to do with it');
});
test('changing the route of a trip starts from that trip, whatever was looked up since', async () => {
  const s = await onTrips();
  s.planRoute();
  s.moveRoute(ends);
  s.foundRoad(ends, road);
  s.makeTrip(custom);
  s.planRoute(custom.way);
  assert.deepEqual(s.get().route.road, road, 'nothing has changed, so nothing is looked up again');
  const toledo = {lat: 41.6, lng: -83.5, town: 'Toledo', spot: false};
  s.moveRoute({from: toledo});
  s.planRoute();
  assert.equal(s.get().route.from.town, 'Toledo', 'a new one goes on from the last');
  s.planRoute(custom.way);
  const {from, to, road: again2} = s.get().route;
  assert.deepEqual([from, to, again2], [columbus, marion, null]);
});
test('a road that comes back late is only used if it is still the one that was asked for', async () => {
  const s = await onTrips();
  s.planRoute();
  s.moveRoute(ends);
  s.moveRoute({miles: 30});
  s.foundRoad(ends, road);
  assert.deepEqual(s.get().route.road, road, 'the slider makes no difference');
  s.moveRoute({to: {...marion, lat: 40.7}});
  s.foundRoad(ends, road);
  assert.equal(s.get().route.road, null);
});
test('the trip that is made opens, is there after closing the app, and makes way for the next one', async () => {
  const s = await onTrips();
  s.planRoute();
  s.makeTrip(custom);
  assert.deepEqual(now(s), {what: 'trip', id: 'custom', from: '39041', made: 'route'});
  assert.equal(s.get().custom, custom);
  await wait(15);
  const later = await again();
  const {made, ...kept} = now(s);
  assert.deepEqual([now(later), later.get().custom, made], [kept, custom, 'route']);
  const next = {...custom, name: 'Marion to Columbus'};
  s.makeTrip(next);
  assert.equal(s.get().custom, next);
  s.planTrip();
  s.openTrip('custom');
  assert.equal(now(s).id, 'custom', 'it can be opened again');
});
test('saving it gives it a name of its own, and it is no longer there twice', async () => {
  const s = await onTrips();
  s.makeTrip(custom);
  assert.equal(await s.saveTrip('To Marion'), '');
  const [own] = s.get().savedTrips.values();
  assert.deepEqual([own.name, own.way, own.stops], ['To Marion', custom.way, custom.stops]);
  assert.equal(now(s).id, own.id);
  assert.equal(s.get().custom, null);
  assert.equal(settingsOf('custom').at(-1), null);
  s.makeTrip(custom);
  s.openTrip(loop.id);
  assert.equal(await s.saveTrip('A loop'), '');
  assert.equal(s.get().custom, custom, 'saving another trip leaves it alone');
});

test('a saved trip that is worked out again keeps its name, its day and what was visited before', async () => {
  const s = await onTrips();
  s.makeTrip({...custom, stops: [...custom.stops, ['39001', 5, 6]]});
  await s.saveTrip('To Marion');
  const [own] = s.get().savedTrips.values();
  const showing = now(s);
  await wait(5);
  const stops = own.stops.toReversed();
  const way = {...custom.way, first: [9, 9]};
  assert.equal(await s.driveTrip(own.id, {stops, way}), '');
  const redone = s.get().savedTrips.get(own.id);
  const {updatedAt, ...rest} = redone;
  assert.ok(updatedAt > own.updatedAt, 'so the Menu knows the last backup has the old one');
  const {updatedAt: _was, ...same} = own;
  assert.deepEqual(rest, {...same, stops, way, from: '39001'});
  assert.equal(now(s), showing, 'the screen stays as it is');
  assert.deepEqual((await again()).get().savedTrips.get(own.id), redone);
  assert.match(await s.driveTrip('t-000000000000', {stops, way}), /isn't on this phone/);
});

/* ---------- a few trips to pick one from ---------- */
const longer = {...custom, name: 'By another road', stops: [['39001', 5, 6]]};
const few = before => ({trips: [custom, longer], straight: 60, before: before ?? null});
test('the trips to pick from have a screen of their own, and the form has their ends', async () => {
  const s = await onTrips();
  s.planRoute();
  await wait(450);
  const written = kept.length;
  s.offerTrips(few());
  assert.deepEqual(now(s), {what: 'choices'});
  const {from, to, road: known, miles} = s.get().route;
  assert.deepEqual([from, to, known, miles], [columbus, marion, null, 10]);
  await wait(450);
  const names = kept.slice(written).map(k => k[0]);
  assert.deepEqual(names, ['route'], 'the trips are not written down');
  s.foundRoad(ends, road);
  s.offerTrips(few());
  assert.deepEqual(s.get().route.road, road, 'the same ends keep the road');
  const elsewhere = {...custom, way: {...custom.way, to: {...marion, lat: 40.7}}};
  s.offerTrips({...few(), trips: [elsewhere]});
  assert.equal(s.get().route.road, null, 'and others need another one');
});
test('back from a trip that was picked leads to the others, and from there to the form', async () => {
  const s = await onTrips();
  s.offerTrips(few());
  s.makeTrip(longer, 'choices');
  assert.deepEqual(now(s), {what: 'trip', id: 'custom', from: '39001', made: 'choices'});
  assert.equal(s.get().custom, longer);
  s.back();
  assert.deepEqual(now(s), {what: 'choices'});
  s.back();
  assert.deepEqual(now(s), {what: 'route'});
  s.back();
  assert.deepEqual(now(s), {what: 'trips'});
});
test('back from the choices leads to the trip they were looked for from, if it is still there', async () => {
  const s = await onTrips();
  s.makeTrip(custom);
  await s.saveTrip('To Marion');
  const [own] = s.get().savedTrips.values();
  s.offerTrips(few(own));
  s.makeTrip(longer, 'choices');
  await s.renameTrip(own.id, 'To Marion and back');
  s.back();
  s.back();
  assert.deepEqual(now(s), {what: 'trip', id: own.id, from: own.from}, 'a new name is no matter');
  // one that was never saved makes way for the one that is picked
  s.makeTrip(custom);
  s.offerTrips(few(custom));
  s.back();
  assert.equal(now(s).id, 'custom');
  s.offerTrips(few(custom));
  s.makeTrip(longer, 'choices');
  s.back();
  s.back();
  assert.deepEqual(now(s), {what: 'route'});
  s.offerTrips(few(own));
  await s.removeTrip(own.id);
  s.back();
  assert.deepEqual(now(s), {what: 'route'});
});
test('Clear forgets the trips to pick from, too', async () => {
  const s = await onTrips();
  s.offerTrips(few());
  s.makeTrip(longer, 'choices');
  s.startOver();
  assert.equal(s.get().choices, null);
  s.back();
  assert.notEqual(now(s).what, 'choices');
});

/* ---------- saved trips ---------- */
const spring = saved();
const fall = saved({id: 't-ba9876543210', name: 'Fall loop', from: '39041'});
const GONE = "That trip isn't on this phone any more.";
async function withTrips(own = [], more = {}) {
  const s = await start({own, ...more});
  s.setPlaces({counties, sites, towns, trips});
  kept.length = 0;
  return s;
}
const mine = s => [...s.get().savedTrips.values()];
const again = async () => {
  const s = inWords((await load()).makeShared(store));
  s.setPlaces({counties, sites, towns, trips});
  await s.load();
  return s;
};
const onPhone = async () => (await store.loadAll()).savedTrips;
// when each one last changed is different every time
const apart = all => all.map(({updatedAt, ...trip}) => trip);
test('saving the open trip: it is there once the phone has it, and is the one that is open', async () => {
  const s = await withTrips([], {visits: [['39161', visit('2026-01-02')]]});
  s.openTrip(loop.id);
  s.startTripAt('39161');
  const fit = s.get().fit;
  const job = s.saveTrip('Spring loop');
  assert.equal(s.get().savedTrips.size, 0, 'not before the phone has it');
  assert.equal(await job, '');
  const [own] = mine(s);
  assert.deepEqual([own.name, own.from, own.stops], ['Spring loop', '39161', loop.stops]);
  assert.deepEqual(
    [now(s), s.get().fit],
    [{what: 'trip', id: own.id, from: '39161'}, fit],
    'the same loop, so the map stays',
  );
  assert.deepEqual(await onPhone(), [own]);
  assert.deepEqual(kept.at(-1), ['trip', {id: own.id, from: '39161'}]);
  await wait(15);
  assert.deepEqual(
    [now(await again()), mine(await again())],
    [{what: 'trip', id: own.id, from: '39161'}, [own]],
    'and after closing the app',
  );
});
test('if the phone is full, the trip is not shown as saved, and the reason is given', async () => {
  const s = await withTrips();
  s.openTrip(loop.id);
  const real = store.saveTrip;
  store.saveTrip = async () => {
    throw new DOMException('full', 'QuotaExceededError');
  };
  assert.equal(await s.saveTrip('Spring loop'), full);
  assert.deepEqual([s.get().savedTrips.size, now(s)], [0, on('39001')]);
  store.saveTrip = real;
  assert.equal(await s.saveTrip('Spring loop'), '', 'and it can be tried again');
  assert.equal(s.get().savedTrips.size, 1);
});
test('the trip that was open when Save was tapped is the one that is saved, and nobody is pulled back to it', async () => {
  const other = {...loop, id: 'oh-loop-other', name: 'Other loop'};
  const s = await withTrips();
  s.setPlaces({counties, sites, towns, trips: [loop, other]});
  s.openTrip(loop.id);
  const job = s.saveTrip('Spring loop');
  s.openTrip(other.id);
  assert.equal(await job, '');
  assert.deepEqual(
    mine(s).map(t => [t.name, t.stops]),
    [['Spring loop', loop.stops]],
  );
  assert.equal(now(s).id, other.id);
  s.closeTrip();
  assert.equal(await s.saveTrip('Nothing open'), GONE);
  assert.equal(s.get().savedTrips.size, 1);
});
const tripsFile = (trips, visits = []) =>
  readBackup(bytes({format: 3, owner: me, visits, trips}).buffer);
test('restore brings saved trips back, and one that is here stays as it is', async () => {
  const {tripsNotKept} = await import('../../app/trips/savedTrips.ts');
  const s = await withTrips([spring]);
  s.openTrip(spring.id);
  s.backedUp(new Date().toISOString());
  await wait(2);
  const b = tripsFile([{...spring, name: 'Old name'}, fall]);
  assert.equal(await s.restore(b), '1 saved trip added, 1 already here.');
  assert.deepEqual(
    mine(s).map(t => [t.name, t.from]),
    [
      ['Spring loop', '39001'],
      ['Fall loop', '39041'],
    ],
  );
  assert.equal(now(s).id, spring.id, 'the open trip stays open');
  assert.equal(tripsNotKept(s.get()), 1, 'the last backup does not have the one that was added');
  assert.deepEqual(mine(await again()), mine(s), 'and after closing the app');
  assert.equal(await s.restore(b), '2 saved trips already here.', 'twice does no harm');
  assert.equal(mine(s).length, 2);
});
test('visits, photos and saved trips are restored together, or not at all', async () => {
  const s = await withTrips([spring]);
  const b = tripsFile([fall], [{fips: '39161', visitedOn: '2026-01-03'}]);
  db.full = fall.id;
  assert.match(await s.restore(b), /out of storage, so nothing was restored/);
  assert.deepEqual([mine(s), s.get().visits.size], [[spring], 0]);
  assert.deepEqual([await onPhone(), db.rows('visits')], [[spring], []]);
  db.full = null;
  assert.equal(await s.restore(b), '1 visit added. 1 saved trip added.');
});
test('a trip that is saved while a restore is being written is kept, under a name of its own', async () => {
  const s = await withTrips();
  s.openTrip(loop.id);
  const [said, why] = await Promise.all([
    s.restore(tripsFile([spring])),
    s.saveTrip('Another loop'),
  ]);
  assert.deepEqual([said, why], ['1 saved trip added.', '']);
  assert.deepEqual(
    mine(s)
      .map(t => t.name)
      .sort(),
    ['Another loop', 'Spring loop'],
  );
  assert.equal((await onPhone()).length, 2);
});
test('a saved trip counts as not backed up until a backup has it as it is now', async () => {
  const {tripsNotKept} = await import('../../app/trips/savedTrips.ts');
  const left = s => tripsNotKept(s.get());
  // a backup from before 1.6.0 had no trips in it
  const s = await withTrips([spring], {settings: {me, lastBackup: late}});
  assert.equal(left(s), 1);
  const backUp = async () => {
    await wait(5);
    s.backedUp(new Date().toISOString());
    await wait(30);
  };
  await backUp();
  assert.equal(left(s), 0);
  assert.equal(left(await again()), 0, 'also after closing the app');
  assert.equal(await s.renameTrip(spring.id, 'Summer loop'), '');
  assert.equal(left(s), 1, 'renamed');
  await backUp();
  s.openTrip(spring.id);
  s.startTripAt('39041');
  await wait(30);
  assert.equal(left(s), 1, 'another first stop');
  await backUp();
  assert.equal(left(s), 0);
});
test('near me, another trip or closing it no longer loses a saved trip', async () => {
  const s = await withTrips([spring, fall]);
  s.openTrip(fall.id);
  assert.deepEqual(
    now(s),
    {what: 'trip', id: fall.id, from: '39041'},
    'from where it was set to start',
  );
  s.moveNear({on: true});
  s.openTrip(loop.id);
  s.closeTrip();
  assert.deepEqual(mine(s), [spring, fall]);
  s.openTrip(fall.id);
  assert.equal(now(s).from, '39041');
  await wait(15);
  assert.deepEqual(await onPhone(), [spring, fall]);
});
test('a new starting stop is saved with its trip, and leaves the others alone', async () => {
  const s = await withTrips([spring, fall]);
  s.openTrip(spring.id);
  s.startTripAt('39161');
  assert.equal(now(s).from, '39161', 'at once');
  await wait(30);
  assert.deepEqual(apart(mine(s)), apart([{...spring, from: '39161'}, fall]));
  assert.deepEqual(await onPhone(), mine(s));
  s.openTrip(loop.id);
  s.startTripAt('39041');
  await wait(30);
  assert.deepEqual(
    apart(mine(s)),
    apart([{...spring, from: '39161'}, fall]),
    "a pre-built trip isn't anyone's",
  );
  db.full = fall.id;
  s.openTrip(fall.id);
  s.startTripAt('39001');
  await wait(30);
  assert.deepEqual(s.get().trouble, {why: 'full', at: null});
  assert.equal(mine(s)[1].from, '39041', 'not shown as kept');
});
test('renaming a saved trip', async () => {
  const s = await withTrips([spring, fall]);
  assert.equal(await s.renameTrip(spring.id, 'Summer loop'), '');
  assert.deepEqual(apart(await onPhone()), apart([{...spring, name: 'Summer loop'}, fall]));
  assert.equal(mine(s)[1].updatedAt, fall.updatedAt, 'only the one that changed');
  assert.deepEqual(mine(s), await onPhone());
  db.full = fall.id;
  assert.equal(await s.renameTrip(fall.id, 'Winter loop'), full);
  assert.equal(mine(s)[1].name, 'Fall loop');
  assert.equal(await s.renameTrip('t-ffffffffffff', 'Nobody'), GONE);
});
test('a rename and a new start at the same moment are both kept', async () => {
  const s = await withTrips([spring]);
  s.openTrip(spring.id);
  const job = s.renameTrip(spring.id, 'Summer loop');
  s.startTripAt('39161');
  await job;
  await wait(30);
  assert.deepEqual(
    apart(await onPhone()),
    apart([{...spring, name: 'Summer loop', from: '39161'}]),
  );
});
test('removing a saved trip leaves visits and the other trips alone', async () => {
  const s = await withTrips([spring, fall], {visits: [['39001', visit('2026-01-06')]]});
  const {visits} = s.get();
  s.openTrip(spring.id);
  assert.equal(await s.removeTrip(spring.id), '');
  assert.deepEqual(
    [mine(s), await onPhone(), now(s)],
    [[fall], [fall], TRIPS],
    'back to all the trips',
  );
  assert.equal(s.get().visits, visits);
  assert.deepEqual(kept.at(-1), ['trip', null]);
  s.openTrip(loop.id);
  assert.equal(await s.removeTrip(fall.id), '');
  assert.deepEqual(now(s), on('39001'), 'one that is not open just goes');
  assert.equal(await s.removeTrip(fall.id), GONE);
});
test('a saved trip that cannot be removed is still there', async () => {
  const s = await withTrips([spring]);
  s.openTrip(spring.id);
  store.removeTrip = async () => {
    throw new Error('x');
  };
  assert.match(await s.removeTrip(spring.id), /^That didn't save\. Close the app/);
  assert.deepEqual([mine(s), now(s).id], [[spring], spring.id]);
});
test('opening the app: a damaged saved trip is skipped and left on the phone, and an open one is open', async () => {
  const bad = saved({id: 't-00000000000b', stops: []});
  const s = await withTrips([bad, spring], {settings: {me, trip: {id: spring.id, from: '39161'}}});
  assert.deepEqual(mine(s), [spring]);
  assert.deepEqual(now(s), {what: 'trip', id: spring.id, from: '39161'});
  await s.renameTrip(spring.id, 'Summer loop');
  assert.deepEqual(
    (await onPhone()).map(t => t.name).sort(),
    ['Spring loop', 'Summer loop'],
    'nothing is lost by saving another one',
  );
});
test('two windows of the app: a trip saved in one is not lost by saving in the other', async () => {
  const a = await withTrips();
  const b = await again();
  a.openTrip(loop.id);
  b.openTrip(loop.id);
  await a.saveTrip('First');
  await b.saveTrip('Second');
  assert.deepEqual((await onPhone()).map(t => t.name).sort(), ['First', 'Second']);
});

// One line for each action. Everything below holds for all of them.
const seed = {
  visits: [['39001', visit('2026-01-02', 'Hi', ['p-abc123'])]],
  friends: [sam],
  own: [spring],
};
const opened = s => {
  s.setPlaces({counties: s.get().counties, sites: s.get().sites, trips});
  s.openTrip(loop.id);
};
const ACTIONS = {
  'the miles of a day': s => s.saveDrive('2026-01-02', 120),
  'the lists to choose from': s => s.pickList(),
  'another list': s => s.chooseList('presidential'),
  'a switch in Everything': s => s.switchList('presidential'),
  'planning a trip': s => s.planTrip(),
  'a trip opened': s => s.openTrip(loop.id),
  'a trip started somewhere else': s => s.startTripAt('39161'),
  'a trip closed': s => s.closeTrip(),
  'a step back': s => s.back(),
  'a trip saved': s => s.saveTrip('Mine'),
  'a saved trip renamed': s => s.renameTrip(spring.id, 'Summer loop'),
  'a saved trip worked out again': s =>
    s.driveTrip(spring.id, {stops: custom.stops, way: custom.way}),
  'a saved trip removed': s => s.removeTrip(spring.id),
  'places loaded': s =>
    s.setPlaces({counties: [...counties], sites: [...sites], towns: [...towns]}),
  'a visit saved': s => s.saveVisit('39161', visit('2026-01-05')),
  'a visit changed': s => s.saveVisit('39001', visit('2026-01-05')),
  'a visit removed': s => s.saveVisit('39001', null),
  'a restore': async s => s.restore(plainFile([{fips: '39161', visitedOn: '2026-01-01'}])),
  'a friend merged': async s =>
    s.merge(plainFile([{fips: '39161', visitedOn: '2026-01-06'}]), undefined, 'Alex'),
  'a friend merged again': async s =>
    s.merge(
      plainFile([{fips: '39161', visitedOn: '2026-01-06'}]),
      s.get().friends.get('f-1'),
      'Sam',
    ),
  'a friend changed': s => s.edit('f-1', {name: 'Samuel', color: 'pink'}),
  'one friend shown': s => s.showOnly('f-1'),
  'a friend removed': s => s.remove('f-1'),
  'the goal': s => s.setGoal('all'),
  'the maps app': s => s.useMapsApp('waze'),
  'a backup made': s => s.backedUp(late),
  'near me': s => s.moveNear({on: true}),
  'near me, with no need to move the map': s => s.moveNear({miles: 20}, false),
  'waiting for a tap on the map': s => s.aim('near'),
  'a custom trip started': s => s.planRoute(),
  'an end of it chosen': s => s.moveRoute({from: columbus}),
  'how far off the road is fine': s => s.moveRoute({miles: 20}),
  'its road found': s => s.foundRoad({from: columbus, to: marion}, road),
  'the trip made': s => s.makeTrip(custom),
  'trips to pick from': s => s.offerTrips({trips: [custom], straight: 60, before: null}),
  'a custom trip started over': s => s.startOver(),
  'places that could not be reached': s => s.noPlaces(),
  'a county opened': s => s.openPlace('39001', 'list'),
  'the same county opened again': s => s.openPlace('39161', 'map'),
  'the card closed': s => s.closePlace(),
  'photos added': s => s.addPhotos('39001', ['a file'], async () => jpeg(1).buffer),
  'a new version': s => s.updateReady(),
  'the offer to check in turned on': s => s.offerCheckIn(true),
  'the phone found at a courthouse': s => s.foundAt({lat: 40, lng: -83, within: 0.01}),
};
const FIRST = {
  'the phone found at a courthouse': s => s.offerCheckIn(true),
  'a trip saved': opened,
  'a trip opened': s => s.setPlaces({counties: s.get().counties, sites: s.get().sites, trips}),
  'a trip started somewhere else': opened,
  'a trip closed': opened,
  'its road found': s => s.moveRoute({from: columbus, to: marion}),
  'a custom trip started over': s => s.moveRoute({from: columbus, to: marion}),
  'the card closed': s => s.openPlace('39161', 'map'),
  'the same county opened again': s => s.openPlace('39161', 'map'),
};
const TWICE = ['photos added']; // photos say they are coming, and then that they are there
for (const [name, act] of Object.entries(ACTIONS))
  test(`${name}: the old copy is untouched, the rest stays the same, and screens are told once`, async () => {
    const s = await start(seed);
    FIRST[name]?.(s);
    const before = s.get();
    const was = structuredClone(before);
    let told = 0;
    const stop = s.watch(() => {
      told++;
      assert.notEqual(s.get(), before, 'the new data is there when they are told');
    });
    await act(s);
    const after = s.get();
    assert.deepEqual(before, was, 'the old copy');
    assert.notEqual(after, before);
    const times = TWICE.includes(name) ? 2 : 1;
    assert.equal(told, times);
    let changed = 0;
    for (const k of Object.keys(before)) {
      try {
        assert.deepEqual(after[k], before[k]);
      } catch {
        changed++;
        assert.notEqual(after[k], before[k]);
        continue;
      }
      if (name !== 'places loaded')
        assert.equal(
          after[k],
          before[k],
          `${k} did not change, so nothing about it is drawn again`,
        );
    }
    if (name !== 'places loaded') assert.ok(changed >= 1);
    stop();
    s.openPlace('39161', 'map');
    assert.equal(told, times, 'not told after it stops watching');
  });
test('every action is in the list above', async () => {
  const s = (await load()).makeShared(store);
  const covered = Object.values(ACTIONS).map(String).join();
  for (const k of Object.keys(s).filter(k => !['get', 'watch', 'load', 'atRest'].includes(k)))
    assert.ok(covered.includes(`s.${k}(`), k);
});
test('when the map did not load, the app says that, and not that the phone is full', async () => {
  const s = (await load()).makeShared(store);
  s.noPlaces();
  assert.deepEqual(s.get().trouble, {why: 'no map', at: null});
  assert.equal(
    troubleSaid(s.get().trouble),
    "The map didn't load. Check your signal and open the app again.",
  );
});
test('where the phone was found is used for the offer to check in, and kept nowhere', async () => {
  const s = await start();
  const spot = {lat: 40, lng: -83, within: 0.01};
  s.foundAt(spot);
  assert.equal(s.get().here, null, 'not with the switch off');
  s.offerCheckIn(true);
  s.foundAt(spot);
  const {here} = s.get();
  assert.equal(here.id, '39001');
  assert.ok(Math.abs(Date.now() - here.at) < 5000);
  s.foundAt({...spot, lat: 41});
  assert.equal(s.get().here, null, 'somewhere else');
  s.foundAt(spot);
  s.foundAt(null);
  assert.equal(s.get().here, null, 'far away');
  s.foundAt(spot);
  s.offerCheckIn(false);
  assert.equal(s.get().here, null, 'turned off');
  assert.deepEqual(
    kept,
    [
      ['checkIn', true],
      ['checkIn', false],
    ],
    'only the switch is written down',
  );
  const later = await start({settings: {me, checkIn: true}});
  assert.deepEqual([later.get().checkIn, later.get().here], [true, null]);
});
test('nobody is told when nothing changed', async () => {
  const s = await start();
  let told = 0;
  s.watch(() => told++);
  s.setGoal('mine');
  s.closePlace();
  s.useMapsApp(s.get().mapsApp);
  assert.equal(told, 0);
});
test('a change that fails after a restore goes back to what was restored', async () => {
  const s = await start({visits: [['39001', visit('2026-01-02', 'Mine')]]});
  await s.restore(
    plainFile([
      {
        fips: '39001',
        visitedOn: '2026-01-05',
        notes: 'Theirs',
        updatedAt: '2199-01-01T00:00:00.000Z',
      },
    ]),
  );
  assert.equal(s.get().visits.get('39001').notes, 'Theirs');
  db.full = 'p-toobig';
  assert.equal(await s.saveVisit('39001', null, {add: [pic('p-toobig')]}), false);
  assert.equal(s.get().visits.get('39001')?.notes, 'Theirs');
});
