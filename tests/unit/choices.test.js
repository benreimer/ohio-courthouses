// What is said about new courthouses: looking for them, the trips to pick from, and when a trip is
// finished.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EXTRA} from '../../app/trips/findNew.ts';
import {doneWith} from '../../app/trips/tripView.ts';
import {choiceLines, noNew} from '../../app/trips/choicesView.ts';
import {entryOf} from '../../app/places/lists.ts';
import {sites, visit} from './made-up.js';
import {placesOf} from '../../app/places/places.ts';

const places = (...been) =>
  placesOf({
    list: 'courthouse',
    sites,
    visits: new Map(been.map(id => [id, visit('2026-01-02')])),
    friends: new Map(),
    showFriend: '',
    goal: 'mine',
  });
const line = [
  [40, -83],
  [41, -83],
];
const end = town => ({lat: 40, lng: -83, town, spot: false});
// Adams, Delaware and Van Wert, as far as there are minutes
const trip = (...minutes) => ({
  id: 'custom',
  name: 'A to B',
  stops: ['39001', '39041', '39161']
    .slice(0, minutes.length)
    .map((id, i) => [id, 20.4, minutes[i]]),
  way: {from: end('A'), to: end('B'), first: [10, 15], line},
});

test('a trip to pick says how many are new, the drive, how much longer it is, and where it goes', () => {
  assert.deepEqual(choiceLines(trip(60, 90, 40), 100, places()), {
    title: '3 new courthouses',
    drive: '71 miles · about 3 h 25 min',
    more: '1 h 45 min longer than driving straight there',
    where: 'Adams, Delaware and Van Wert',
  });
  const two = choiceLines(trip(60, 90), 100, places());
  assert.deepEqual([two.title, two.where], ['2 new courthouses', 'Adams and Delaware']);
  const one = choiceLines(trip(60), 74, places());
  assert.deepEqual(
    [one.title, one.more, one.where],
    ['1 new courthouse', '1 min longer than driving straight there', 'Adams'],
  );
  for (const straight of [75, 80])
    assert.equal(
      choiceLines(trip(60), straight, places()).more,
      'As quick as driving straight there',
    );
});
test('one that has been visited since is not new any more', () => {
  assert.equal(choiceLines(trip(60, 90, 40), 100, places('39041')).title, '2 new courthouses');
  assert.equal(choiceLines(trip(60), 100, places('39001')).title, 'Every stop visited');
});
test('why there are no new ones, with the most time that was looked at', () => {
  assert.equal(EXTRA.at(-1), 120);
  assert.equal(
    noNew('nothing close', entryOf('courthouse').words),
    'No courthouse is left to visit with up to 2 hours of extra driving.',
  );
  assert.match(
    noNew('offline', entryOf('courthouse').words),
    /^Couldn't reach the route service\./,
  );
  assert.equal(noNew('dropped', entryOf('courthouse').words), '');
});
test('a finished trip only says that you visited every stop if you did', () => {
  const stop = (visit, been = true) => ({visit, been});
  const yours = stop({visitedOn: '2026-01-02'});
  assert.equal(doneWith([yours, yours]), "You've visited every stop on this trip.");
  assert.equal(doneWith([yours, stop(null)]), 'Every stop on this trip has been visited.');
});
