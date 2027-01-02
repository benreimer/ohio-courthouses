// What the box says before something is deleted for good.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visit} from './made-up.js';
const load = () => import('../../app/ui/askView.ts');
const pic = n => Array.from({length: n}, (_, i) => `p-abc12${i}`);
test('removing a visit: says which one, and names everything that goes with it', async () => {
  const {askRemoveVisit} = await load();
  const say = (note, photos) =>
    askRemoveVisit('Madison County', visit('2026-01-02', note, pic(photos))).detail;
  const {title, about, yes, no} = askRemoveVisit('Madison County', visit('2026-01-02'));
  assert.deepEqual(
    [title, about, yes, no],
    ['Remove this visit?', 'Madison County, Jan 2, 2026', 'Remove visit', 'Keep visit'],
  );
  assert.equal(
    say('Hi', 1),
    "Its note and photo will be deleted from this app. This can't be undone.",
  );
  assert.equal(
    say('Hi', 3),
    "Its note and 3 photos will be deleted from this app. This can't be undone.",
  );
  assert.equal(say('', 1), "Its photo will be deleted from this app. This can't be undone.");
  assert.equal(say(' \n', 2), "Its 2 photos will be deleted from this app. This can't be undone.");
  assert.equal(say('Hi', 0), 'Its note will go too. You can undo this right after.');
  assert.equal(say('', 0), 'You can undo this right after.');
});
test('deleting a photo', async () => {
  const {askDeletePhoto} = await load();
  assert.deepEqual(askDeletePhoto('Madison County', 'Photo 1 of 2'), {
    title: 'Delete this photo?',
    about: 'Photo 1 of 2, Madison County',
    detail: "It will be deleted from this app. This can't be undone.",
    yes: 'Delete photo',
    no: 'Keep photo',
  });
});
test('removing a friend: says how to get them back', async () => {
  const {askRemoveFriend} = await load();
  assert.deepEqual(askRemoveFriend('Sam', '2 visits, merged today at 9:00 AM'), {
    title: 'Remove Sam?',
    about: '2 visits, merged today at 9:00 AM',
    detail:
      "Sam's visits, notes and photos will be deleted from this app. Yours won't change. To get them back, merge their file again.",
    yes: 'Remove friend',
    no: 'Keep friend',
  });
});
test('removing a saved trip: says how far it got, and that visits stay', async () => {
  const {askRemoveTrip} = await load();
  assert.deepEqual(askRemoveTrip('Spring loop', '9 of 14 visited, 4 since you saved it'), {
    title: 'Remove Spring loop?',
    about: '9 of 14 visited, 4 since you saved it',
    detail: "Your visits won't change. The trip can't be brought back.",
    yes: 'Remove trip',
    no: 'Keep trip',
  });
});
test('removing the miles of a day: says how many, and that visits stay', async () => {
  const {askRemoveMiles} = await load();
  const {milesOn} = await import('../../app/trips/drivesView.ts');
  const {title, about, detail} = askRemoveMiles(milesOn({day: '2026-01-02', miles: 1}));
  assert.equal(title, 'Remove these miles?');
  assert.equal(about, '1 mile, Jan 2, 2026');
  assert.equal(detail, 'Your visits that day stay.');
});
