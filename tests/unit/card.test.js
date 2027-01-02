// What the county card says.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adams, home, visit} from './made-up.js';
const load = () => import('../../app/card/cardView.ts');
const one = visit('2026-01-02');

test('one line says where things stand, the most pressing first', async () => {
  const {cardSays} = await load();
  const say = o => {
    const {text, undo} = cardSays({
      ready: true,
      trouble: '',
      typed: null,
      visit: null,
      removed: false,
      ...o,
    });
    return text + (undo ? ' | Undo' : '');
  };
  assert.equal(say({}), '');
  assert.equal(say({visit: one}), 'Saved.');
  assert.equal(say({ready: false}), 'Loading your visits…');
  assert.equal(say({ready: false, trouble: 'No.'}), 'No.');
  assert.equal(say({visit: one, trouble: 'Full.'}), 'Full.');
  assert.equal(say({typed: ''}), 'Pick a date.');
  assert.equal(
    say({typed: '2199-01-01', trouble: 'Full.'}),
    "Pick a date that isn't in the future.",
  );
  assert.equal(say({typed: '2020-01-01'}), '');
  assert.equal(say({removed: true}), 'Visit removed. | Undo');
  assert.equal(say({removed: true, visit: one}), 'Saved.', 'it came back');
});
test('a failed save is told on the card it is about, and on no other', async () => {
  const {troubleHere} = await load();
  const says = (trouble, ready = true) =>
    ['39001', '39041', '39161'].map(county => troubleHere(trouble, county, ready));
  assert.deepEqual(says(null), ['', '', '']);
  const full = "That didn't save: the phone is out of storage.";
  const none = ['', '', ''];
  assert.deepEqual(says({why: 'full', at: '39041'}), ['', full, '']);
  assert.deepEqual(says({why: 'full', at: '39041-2'}), ['', full, ''], 'a second building');
  assert.deepEqual(says({why: 'full', at: null}), none, 'about a trip, not a visit');
  const locked = says({why: 'locked', at: null}, false);
  assert.match(locked[0], /won't let the app save visits/);
  assert.deepEqual(
    locked,
    Array(3).fill(locked[0]),
    'the visits did not load, so every card has it',
  );
});
test('the facts line, with what the search adds when there is anything', async () => {
  const {factLine} = await load();
  assert.equal(factLine(adams, ''), 'Built 1900.');
  assert.equal(factLine(adams, '24 miles from Lima.'), 'Built 1900. 24 miles from Lima.');
  // a presidential site says which president
  assert.equal(factLine(home, ''), 'Ulysses S. Grant.');
  assert.equal(factLine(home, '3 miles from Lima.'), 'Ulysses S. Grant. 3 miles from Lima.');
});
test('friends who have been, with labels for their photos', async () => {
  const {friendsSaid, seenBy} = await load();
  const pal = (name, notes, ...photoIds) => ({
    id: 'f-' + name,
    name,
    color: 'pink',
    owner: '',
    mergedAt: 'then',
    visits: {
      39001: {visitedOn: '2026-01-05', notes, photoIds},
      '39001-2': {visitedOn: '2026-01-05', notes: '', photoIds: []},
    },
  });
  const sam = pal('Sam', 'Hi', 'f-a', 'f-b');
  const kit = pal('Kit', '');
  assert.equal(friendsSaid([], '39001'), null);
  assert.equal(friendsSaid([sam], '39041'), null);
  assert.deepEqual(friendsSaid([kit], '39001'), {
    heading: "A friend's visit",
    visits: [
      {
        key: 'f-Kitthen',
        name: 'Kit',
        color: 'pink',
        date: 'Jan 5, 2026',
        notes: '',
        photos: [],
      },
    ],
  });
  const both = friendsSaid([sam, kit], '39001');
  assert.equal(both.heading, "Friends' visits");
  assert.deepEqual(both.visits[0].photos, [
    {id: 'f-a', label: "Sam's photo 1 of 2"},
    {id: 'f-b', label: "Sam's photo 2 of 2"},
  ]);
  assert.equal(seenBy([sam, kit], '39001'), 'Seen by Sam and Kit.');
  assert.equal(seenBy([], '39001'), '');
});
