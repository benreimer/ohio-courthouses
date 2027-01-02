import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  byName,
  cleanFriends,
  COLORS,
  mainVisits,
  nextColor,
  oldPhotos,
  planMerge,
} from '../../app/friends/friends.ts';
import {joinNames, shortName, tidyName} from '../../app/shared/names.ts';
import {mergeSaid} from '../../app/friends/friendsView.ts';
import {by, file, jpeg, plainFile} from './made-up.js';
const two = [
  {
    fips: '39001',
    visitedOn: '2026-01-02',
    notes: 'Hi',
    photos: [{id: 'p-abc123', file: 'photos/a.jpg'}],
  },
  {fips: '39041', visitedOn: '2026-01-03', secondBuilding: {seenOn: '2026-01-04'}},
];

test("a friend's file becomes a list of its own", async () => {
  const p = planMerge(await file(two, {'photos/a.jpg': jpeg(1)}), by, 'f-1234');
  assert.deepEqual(p.visits, {
    39001: {visitedOn: '2026-01-02', notes: 'Hi', photoIds: ['f-1234-p-abc123']},
    39041: {visitedOn: '2026-01-03', notes: '', photoIds: []},
    '39041-2': {visitedOn: '2026-01-04', notes: '', photoIds: []},
  });
  assert.equal(p.missing, 0);
  assert.deepEqual(mainVisits(p.visits), ['39001', '39041']);
});
test("a friend's photo can never replace one of yours", async () => {
  const {photos} = planMerge(await file(two, {'photos/a.jpg': jpeg(1)}), by, 'f-1234');
  assert.deepEqual(
    photos.map(p => p.id),
    ['f-1234-p-abc123'],
  );
});
test("odd things in a friend's file are left out", async () => {
  const p = planMerge(
    await file([
      null,
      {fips: '99999', visitedOn: '2026-01-01'},
      {fips: '39001', visitedOn: '2199-01-01'},
      {
        fips: '39161',
        visitedOn: '2026-01-01',
        notes: 5,
        photos: [{id: 'p-abc123', file: 'photos/none.jpg'}],
      },
      {fips: '39001', secondBuilding: {seenOn: '2026-01-01'}},
    ]),
    by,
    'f-1',
  );
  assert.deepEqual(p.visits, {39161: {visitedOn: '2026-01-01', notes: '', photoIds: []}});
  assert.equal(p.missing, 1);
  assert.equal(
    planMerge(
      plainFile([{fips: '39001', visitedOn: '2026-01-02', notes: 'x'.repeat(6000)}]),
      by,
      'f-1',
    ).visits['39001'].notes.length,
    5000,
  );
});
test("a photo id too long to carry the friend's id counts as missing", async () => {
  const long = 'p-' + 'a'.repeat(60);
  const p = planMerge(
    await file(
      [
        {
          fips: '39001',
          visitedOn: '2026-01-02',
          photos: [
            {id: long, file: 'photos/a.jpg'},
            {id: 'p-abc123', file: 'photos/a.jpg'},
          ],
        },
      ],
      {'photos/a.jpg': jpeg(1)},
    ),
    by,
    'f-1',
  );
  assert.deepEqual(p.visits['39001'].photoIds, ['f-1-p-abc123']);
  assert.equal(p.missing, 1);
  assert.equal(p.photos.length, 1);
});
test('a newer file from the same friend drops the photos it no longer has', () => {
  const old = {visits: {39001: {photoIds: ['f-1-a', 'f-1-b']}, 39041: {photoIds: ['f-1-c']}}};
  assert.deepEqual(oldPhotos(old, {39001: {photoIds: ['f-1-b']}}), ['f-1-a', 'f-1-c']);
  assert.deepEqual(oldPhotos(undefined, {}), []);
});
test("a photo a friend's phone has lost stays here, if it came with an earlier file", async () => {
  const b = await file(
    [
      {
        fips: '39001',
        visitedOn: '2026-01-02',
        photos: [{id: 'p-lost11'}, {id: 'p-abc123', file: 'photos/a.jpg'}, {id: 'p-never1'}],
      },
    ],
    {'photos/a.jpg': jpeg(1)},
  );
  const old = {visits: {39001: {photoIds: ['f-1-p-lost11', 'f-1-p-binned']}}};
  const p = planMerge(b, by, 'f-1', old);
  assert.deepEqual(p.visits['39001'].photoIds, ['f-1-p-lost11', 'f-1-p-abc123']);
  assert.deepEqual([p.photos.length, p.missing], [1, 1], 'only the one that was never here');
  assert.deepEqual(oldPhotos(old, p.visits), ['f-1-p-binned']);
  assert.equal(planMerge(b, by, 'f-1').missing, 2);
});
test('the message after merging', () => {
  const mergedText = (name, old, visits, missing) =>
    mergeSaid({ok: true, friend: {name, visits}, old, missing, strangers: 0});
  const v = {39001: {}, 39041: {}, '39041-2': {}};
  assert.equal(mergedText('Sam', undefined, v, 0), "Merged Sam's file: 2 visits.");
  assert.equal(
    mergedText('Sam', {visits: {39001: {}, 39161: {}}}, v, 0),
    "Merged Sam's file: 2 visits, 1 new, 1 removed.",
  );
  assert.equal(mergedText('Sam', {visits: v}, v, 0), "Merged Sam's file: 2 visits, 0 new.");
  assert.equal(
    mergedText('Sam', undefined, {39001: {}}, 1),
    "Merged Sam's file: 1 visit. 1 photo was missing from it.",
  );
  assert.equal(
    mergedText('Sam', undefined, {39001: {}}, 3),
    "Merged Sam's file: 1 visit. 3 photos were missing from it.",
  );
});
test('a new friend gets a color nobody has yet, and after five the one that is used least', () => {
  const next = (...colors) => nextColor(colors.map(color => ({color})));
  assert.deepEqual(COLORS, ['gold', 'orange', 'purple', 'green', 'pink']);
  assert.equal(next(), 'gold');
  assert.equal(next('gold'), 'orange');
  assert.equal(next('orange', 'gold', 'green'), 'purple');
  assert.equal(next('orange'), 'gold', 'one that was given up is free again');
  assert.equal(next(...COLORS), 'gold');
  assert.equal(next(...COLORS, 'gold', 'purple'), 'orange');
});
test('a color comes back from the phone, and a friend from before there were colors is gold', () => {
  const row = {id: 'f-1', name: 'Sam', owner: '', mergedAt: '', visits: {}};
  const color = o => cleanFriends([{...row, ...o}], by).get('f-1').color;
  assert.equal(color({color: 'pink'}), 'pink');
  for (const odd of [undefined, null, 'red', 5, 'toString', ['gold']])
    assert.equal(color({color: odd}), 'gold', String(odd));
});
test('friends are listed by name', () => {
  const all = ['Sam', 'alex', 'Kit'].map(name => ({name}));
  assert.deepEqual(
    byName(all).map(p => p.name),
    ['alex', 'Kit', 'Sam'],
  );
  assert.equal(all[0].name, 'Sam', 'the list it was given stays as it was');
});
test('a long name is cut short where there is little room', () => {
  assert.equal(shortName('Sam', 8), 'Sam');
  assert.equal(shortName('Maximiliana', 11), 'Maximiliana');
  assert.equal(shortName('Maximiliana Featherstone', 14), 'Maximiliana F…');
  assert.equal(
    shortName('Maximiliana Featherstone', 13),
    'Maximiliana…',
    'no space before the dots',
  );
  assert.equal(shortName('😀😀😀😀', 3), '😀😀…', 'never half a letter');
});
test('names', () => {
  assert.deepEqual([[], ['Sam'], ['Sam', 'Alex'], ['Sam', 'Alex', 'Kit']].map(joinNames), [
    '',
    'Sam',
    'Sam and Alex',
    'Sam and 2 others',
  ]);
  assert.equal(tidyName('  Sam   Lee '), 'Sam Lee');
  assert.equal(tidyName('x'.repeat(60)).length, 40);
  assert.equal(tidyName('   '), '');
});
