// What the app says when something couldn't be read or saved: what happened, and
// what to do or what is still safe.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/state/troubleView.ts');

test('a full phone has its own words, and anything else says what to do', async () => {
  const {notSaved, notRestored, notMerged} = await load();
  assert.equal(notSaved(true), "That didn't save: the phone is out of storage.");
  assert.equal(notSaved(false), "That didn't save. Close the app, open it again and retry.");
  assert.equal(notRestored(true), 'The phone is out of storage, so nothing was restored.');
  assert.equal(notRestored(false), "That file couldn't be restored. Nothing was changed.");
  assert.equal(notMerged(true), 'The phone is out of storage, so nothing was merged.');
  assert.equal(notMerged(false), notSaved(false));
});
test('when the app opens', async () => {
  const {NO_MAP, NO_STORAGE} = await load();
  assert.equal(NO_MAP, "The map didn't load. Check your signal and open the app again.");
  assert.equal(
    NO_STORAGE,
    "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full.",
  );
});
