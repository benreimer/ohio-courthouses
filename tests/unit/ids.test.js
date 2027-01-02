// The two kinds of ID, and what they look like. Saved visits and backups
// hold them, so these can't change.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adams, by, delaware} from './made-up.js';
const load = () => import('../../app/shared/ids.ts');

test('a courthouse goes by its county code, and a second building by the code with -2, as on every phone so far', async () => {
  const {courthouse, secondBuilding} = await load();
  assert.equal(courthouse('39041'), '39041');
  assert.equal(secondBuilding('39041'), '39041-2');
});
test('second buildings are not counted', async () => {
  const {counted, placesIn} = await load();
  assert.deepEqual(['39041', '39041-2'].map(counted), [true, false]);
  assert.deepEqual(placesIn({39041: 1, '39041-2': 2}).filter(counted), ['39041']);
});
test('only real places, and their second buildings, are accepted', async () => {
  const {known} = await load();
  assert.equal(known('39001', by), true);
  assert.equal(known('39041-2', by), true);
  for (const bad of ['39002', '39002-2', '39001-3', '', '-2', undefined, null, 39001])
    assert.equal(known(bad, by), false, String(bad));
});
test('a county is looked up by a code from a file, whatever that turns out to be', async () => {
  const {placeIn} = await load();
  assert.equal(placeIn('39001', by), adams);
  assert.equal(placeIn('39041', by), delaware);
  for (const bad of ['39041-2', '99999', '', undefined, null, 39001, {}])
    assert.equal(placeIn(bad, by), undefined, String(bad));
});
test('IDs for photos, people and friends are new each time, and look the way the app expects', async () => {
  const {newPhotoId, newOwnerId, newFriendId, isPhotoId, isOwnerId} =
    await import('../../app/shared/ids.ts');
  for (const make of [newPhotoId, newOwnerId, newFriendId]) assert.notEqual(make(), make());
  assert.equal(isPhotoId(newPhotoId()), true);
  assert.equal(isOwnerId(newOwnerId()), true);
  assert.match(newFriendId(), /^f-[0-9a-f]{8}$/);
  assert.equal(isOwnerId(newFriendId()), false);
  assert.equal(
    isPhotoId(newFriendId() + '-' + newPhotoId()),
    true,
    "a friend's photo goes by both",
  );
});
test('a saved trip has an ID of its own, which none of the others can be taken for', async () => {
  const {newTripId, isTripId, newOwnerId, newFriendId, newPhotoId} = await load();
  assert.notEqual(newTripId(), newTripId());
  assert.match(newTripId(), /^t-[0-9a-f]{12}$/);
  assert.equal(isTripId(newTripId()), true);
  for (const x of [
    'trip',
    'near',
    'oh-loop-central',
    't-',
    't-0123',
    '39001',
    newOwnerId(),
    newFriendId(),
    newPhotoId(),
    null,
    undefined,
    5,
  ])
    assert.equal(isTripId(x), false, String(x));
});
