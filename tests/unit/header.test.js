// The line at the top, and the count.
import {test} from 'node:test';
import assert from 'node:assert/strict';
const load = () => import('../../app/screens/headerView.ts');
test('the line at the top, the most pressing first', async () => {
  const {topLine} = await load();
  const say = o => {
    const {text, button} = topLine({
      list: 'courthouse',
      picking: '',
      trouble: '',
      ready: true,
      at: '',
      update: false,
      loose: 0,
      seen: 3,
      all: 88,
      together: false,
      ...o,
    });
    return button ? `${text} | ${button.join(':')}` : text;
  };
  assert.equal(say({}), '85 to go.');
  assert.equal(say({seen: 0}), "Tap a county once you've seen its courthouse.");
  assert.equal(say({seen: 88}), 'You have visited every one.');
  assert.equal(say({seen: 88, together: true}), 'Together you have visited every one.');
  assert.equal(say({loose: 4}), '85 to go.');
  assert.equal(say({loose: 5}), "5 visits aren't backed up. | backup:Back up");
  assert.equal(say({loose: 9, update: true}), 'A new version is ready. | fresh:Reload');
  assert.equal(say({update: true, ready: false}), 'Loading your visits…');
  assert.equal(say({ready: false, trouble: 'No.'}), 'No.');
  assert.equal(
    say({picking: 'near', trouble: 'No.', loose: 9}),
    'Tap the map where you are. | nopick:Cancel',
  );
  // the offer to check in: after what can't wait, and before what can
  const at = 'Madison County Courthouse';
  const offer = "You're at the Madison County Courthouse. | checkin:Mark visited";
  assert.equal(say({at}), offer);
  assert.equal(say({at, update: true, loose: 9}), offer);
  assert.equal(say({at, trouble: 'No.'}), 'No.');
  assert.equal(say({at, ready: false}), 'Loading your visits…');
  assert.equal(say({at, picking: 'near'}), 'Tap the map where you are. | nopick:Cancel');
  assert.equal(say({picking: 'from'}), 'Tap the map where you start. | nopick:Cancel');
  assert.equal(say({picking: 'to'}), "Tap the map where you're going. | nopick:Cancel");
});
test('the trip screens only say what cannot wait', async () => {
  const {pressing} = await load();
  const say = o =>
    pressing({picking: '', trouble: '', ready: true, at: '', update: false, ...o}) ?? {text: ''};
  assert.deepEqual(say({}), {text: ''});
  assert.equal(say({ready: false}).text, 'Loading your visits…');
  assert.equal(say({trouble: 'No.', update: true}).text, 'No.');
  assert.deepEqual(say({update: true}).button, ['fresh', 'Reload']);
  assert.deepEqual(say({update: true, at: 'X'}).button, ['checkin', 'Mark visited']);
  assert.deepEqual(say({picking: 'to', trouble: 'No.'}).button, ['nopick', 'Cancel']);
});
const seen = {visitedOn: '2026-01-02'};
const [sam, kit] = [
  {name: 'Sam', color: 'gold'},
  {name: 'Kit', color: 'pink'},
];
const place = (visit, ...friends) => ({visit, friends});
test('with one friend the key counts each kind', async () => {
  const {keyOf} = await load();
  const places = [place(seen), place(seen), place(seen, sam), place(null, sam), place(null)];
  assert.deepEqual(keyOf(places, [sam]), [
    {who: {you: true, friends: ''}, text: 'Only you 2'},
    {who: {you: true, friends: 'gold'}, text: 'Both 1'},
    {who: {you: false, friends: 'gold'}, text: 'Only Sam 1'},
  ]);
  const long = {...sam, name: 'Maximiliana Featherstone-Worthington'};
  assert.equal(keyOf([], [long])[2].text, 'Only Maximiliana Fea… 0');
});
test('with several, the key says whose color is whose', async () => {
  const {keyOf} = await load();
  assert.deepEqual(keyOf([place(seen, sam, kit)], [kit, sam]), [
    {who: {you: false, friends: 'pink'}, text: 'Kit'},
    {who: {you: false, friends: 'gold'}, text: 'Sam'},
    {who: {you: false, friends: 'several'}, text: 'Several'},
    {who: {you: true, friends: 'several'}, text: 'You too'},
  ]);
  assert.deepEqual(keyOf([], []), []);
});
