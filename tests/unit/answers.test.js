// What an action answers: whether the phone has it, and if not, why. The words are for the View
// files, so a screen can tell a full phone from a good save without reading a sentence.
import {beforeEach, test} from 'node:test';
import assert from 'node:assert/strict';
import {fakeDb} from './fake-db.js';
import {counties, loop, me, plainFile, sites} from './made-up.js';
import {canRetry} from '../../app/friends/friendsView.ts';

let db;
let n = 0;
let s;
beforeEach(async () => {
  db = fakeDb();
  globalThis.indexedDB = db.indexedDB;
  const store = await import(`../../app/state/store.ts?answers${++n}`);
  await store.setSetting('me', me);
  await store.setSetting('list', 'courthouse');
  s = (await import('../../app/state/state.ts')).makeShared(store);
  s.setPlaces({counties, sites, towns: [], trips: [loop]});
  await s.load();
});
const DAY = '2026-10-12';
const theirs = () => plainFile([{fips: '39001', visitedOn: '2026-01-05'}]);
const nobody = {ok: false, why: 'gone'};
const fullPhone = {ok: false, why: 'full'};
async function setUp() {
  await s.merge(theirs(), undefined, 'Sam');
  s.openTrip(loop.id);
  await s.saveTrip('Spring loop');
  const [friend] = s.get().friends.keys();
  const [trip] = s.get().savedTrips.keys();
  return {friend, trip};
}

test('what went well is ok, with what there is to say about it', async () => {
  const {friend, trip} = await setUp();
  assert.deepEqual(await s.edit(friend, {name: 'Samuel'}), {ok: true});
  assert.deepEqual(await s.renameTrip(trip, 'Fall loop'), {ok: true});
  assert.deepEqual(await s.saveDrive(DAY, 212), {ok: true});
  assert.deepEqual(await s.saveDrive(DAY, null), {ok: true});
  const merged = await s.merge(theirs(), friend, 'ignored');
  assert.deepEqual(
    [merged.ok, merged.friend.name, Object.keys(merged.old.visits), merged.missing],
    [true, 'Samuel', ['39001'], 0],
  );
  const restored = await s.restore(theirs());
  assert.deepEqual([restored.ok, restored.added, restored.back], [true, 1, 0]);
  assert.deepEqual(await s.remove(friend), {ok: true, name: 'Samuel'});
  assert.deepEqual(await s.removeTrip(trip), {ok: true});
});
test('something that is not on this phone any more is gone, and there is no use in trying again', async () => {
  assert.deepEqual(await s.edit('f-1', {name: 'Sam'}), nobody);
  assert.deepEqual(await s.remove('f-1'), nobody);
  assert.deepEqual(await s.renameTrip('t-ffffffffffff', 'Nobody'), nobody);
  assert.deepEqual(await s.removeTrip('t-ffffffffffff'), nobody);
  assert.deepEqual(await s.saveTrip('Nothing open'), nobody);
  const empty = await s.merge(plainFile([]), undefined, 'Sam');
  assert.deepEqual(empty, {ok: false, why: 'empty'});
  assert.deepEqual([nobody, empty].map(canRetry), [false, false]);
});
test('a full phone is told apart from any other trouble, and both can be tried again', async () => {
  const {friend, trip} = await setUp();
  const before = s.get();
  db.full = friend;
  assert.deepEqual(await s.edit(friend, {name: 'Samuel'}), fullPhone);
  assert.deepEqual(await s.merge(theirs(), friend, 'Sam'), fullPhone);
  db.full = trip;
  assert.deepEqual(await s.renameTrip(trip, 'Fall loop'), fullPhone);
  db.full = `m-${DAY}`;
  assert.deepEqual(await s.saveDrive(DAY, 212), fullPhone);
  db.full = '39001';
  assert.deepEqual(await s.restore(theirs()), fullPhone);
  assert.deepEqual(
    [s.get().friends, s.get().savedTrips, s.get().drives, s.get().visits],
    [before.friends, before.savedTrips, before.drives, before.visits],
    'nothing has changed',
  );
  const failed = {ok: false, why: 'failed'};
  assert.deepEqual([fullPhone, failed, {ok: true}].map(canRetry), [true, true, false]);
});
