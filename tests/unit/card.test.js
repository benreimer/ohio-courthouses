// What the county card says.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adams, visit} from './made-up.js';
const load = () => import('../../app/cardView.ts'), one = visit('2026-01-02'), photo = visit('2026-01-02', '', ['p-abc123']), two = visit('2026-01-02', '', ['p-abc123', 'p-abc124']);

test('one line says where things stand, the most pressing first', async () => {
  const {cardSays} = await load(), say = o => { const {text, buttons} = cardSays({ready: true, trouble: '', asking: false, typed: null, visit: null, removed: false, ...o}); return [text, ...buttons.map(b => b.join(':'))].join(' | '); };
  assert.equal(say({}), ''); assert.equal(say({visit: one}), 'Saved.'); assert.equal(say({ready: false}), 'Loading your visits…'); assert.equal(say({ready: false, trouble: 'No.'}), 'No.'); assert.equal(say({visit: one, trouble: 'Full.'}), 'Full.');
  assert.equal(say({visit: photo, asking: true}), 'Remove this visit and delete its photo for good? | yes:Remove | no:Keep'); assert.equal(say({visit: two, asking: true, trouble: 'Full.'}), 'Remove this visit and delete its 2 photos for good? | yes:Remove | no:Keep'); assert.equal(say({visit: null, asking: true}), '', 'nothing left to ask about');
  assert.equal(say({typed: ''}), 'Pick a date.'); assert.equal(say({typed: '2199-01-01', trouble: 'Full.'}), "Pick a date that isn't in the future."); assert.equal(say({typed: '2020-01-01'}), ''); assert.equal(say({removed: true}), 'Visit removed. | back:Undo'); assert.equal(say({removed: true, visit: one}), 'Saved.', 'it came back');
});
test('the facts line, with the distance when there is one', async () => { const {factLine} = await load(); assert.equal(factLine(adams.main, null, ''), 'Built 1900.'); assert.equal(factLine(adams.main, 24.2, 'Lima'), 'Built 1900. 24 miles from Lima.'); });
test('friends who have been, with labels for their photos', async () => {
  const {friendsSaid, seenBy} = await load(), pal = (name, notes, ...photoIds) => ({id: 'f-' + name, name, owner: '', mergedAt: 'then', visits: {39001: {visitedOn: '2026-01-05', notes, photoIds}, '39001-2': {visitedOn: '2026-01-05', notes: '', photoIds: []}}}), sam = pal('Sam', 'Hi', 'f-a', 'f-b'), kit = pal('Kit', '');
  assert.equal(friendsSaid([], '39001'), null); assert.equal(friendsSaid([sam], '39041'), null); assert.deepEqual(friendsSaid([kit], '39001'), {heading: "A friend's visit", visits: [{key: 'f-Kitthen', name: 'Kit', date: 'Jan 5, 2026', notes: '', photos: []}]});
  const both = friendsSaid([sam, kit], '39001'); assert.equal(both.heading, "Friends' visits"); assert.deepEqual(both.visits[0].photos, [{id: 'f-a', label: "Sam's photo 1 of 2"}, {id: 'f-b', label: "Sam's photo 2 of 2"}]); assert.equal(seenBy([sam, kit], '39001'), 'Seen by Sam and Kit.'); assert.equal(seenBy([], '39001'), '');
});
