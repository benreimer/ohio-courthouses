// What the app says when something couldn't be read or saved: what happened, and
// what to do or what is still safe.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/ui/troubleView.ts');

test('a full phone has its own words, and anything else says what to do', async () => {
  const {notSaved, notRestored, notMerged} = await load();
  assert.equal(notSaved('full'), "That didn't save: the phone is out of storage.");
  assert.equal(notSaved('failed'), "That didn't save. Close the app, open it again and retry.");
  assert.equal(notRestored('full'), 'The phone is out of storage, so nothing was restored.');
  assert.equal(notRestored('failed'), "That file couldn't be restored. Nothing was changed.");
  assert.equal(notMerged('full'), 'The phone is out of storage, so nothing was merged.');
  assert.equal(notMerged('failed'), notSaved('failed'));
});
test('at the top of the screen, and on a card', async () => {
  const {troubleSaid, notSaved} = await load();
  const says = why => troubleSaid({why, at: null});
  assert.equal(troubleSaid(null), '');
  assert.equal(says('no map'), "The map didn't load. Check your signal and open the app again.");
  assert.equal(
    says('locked'),
    "This phone won't let the app save visits. Close it, open it again, and check that storage isn't full.",
  );
  assert.deepEqual([says('full'), says('failed')], [notSaved('full'), notSaved('failed')]);
  assert.equal(says('gone'), "That trip isn't on this phone any more.", 'only a trip can be');
});
