// A visit has one shape, wherever it is: on the screen, on the phone, in a friend's list
// or in a file.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backupEntry, FORMAT, readVisits} from '../../app/backup.ts';
import {cleanFriends, planMerge} from '../../app/friends.ts';
import {cleanVisits, makeVisit, notKept, visitRow} from '../../app/visits.ts';
import {adams, by, delaware, early, late, plainFile, visit} from './made-up.js';

const SHAPE = ['visitedOn', 'notes', 'photoIds', 'updatedAt'];
const all = {visitedOn: '2026-01-02', notes: 'Hi', photoIds: ['p-abc123'], updatedAt: early};

test('a visit is the same everywhere, and only a friend has no time of the last change', () => {
  assert.deepEqual(makeVisit('2026-01-02', all), all);
  assert.deepEqual(Object.keys(makeVisit('2026-01-02')), SHAPE, 'a new one');
  assert.deepEqual(Object.keys(visitRow('39001', makeVisit('2026-01-02'))), ['id', ...SHAPE]);
  const sent = plainFile([{fips: '39001', visitedOn: '2026-01-02', updatedAt: early}]);
  assert.deepEqual(Object.keys(readVisits(sent, by)[0].visit), SHAPE, 'from a backup');
  assert.deepEqual(Object.keys(planMerge(sent, by, 'f-1').visits['39001']), SHAPE.slice(0, 3));
});
test('a visit keeps its date, note and photos when it is written down and read again', () => {
  const row = visitRow('39001', all);
  assert.deepEqual(row, {id: '39001', ...all});
  assert.deepEqual([...cleanVisits([row], by)], [['39001', all]]);
});
test('odd values in a visit are dropped', () => {
  assert.deepEqual(
    makeVisit('2026-01-02', {notes: 5, photoIds: 'no', updatedAt: 7, more: 1}),
    makeVisit('2026-01-02'),
  );
  assert.deepEqual(makeVisit('2026-01-02', {photoIds: ['p-abc123', '../x', 5, null]}).photoIds, [
    'p-abc123',
  ]);
  assert.equal(makeVisit('2026-01-02', {notes: 'x'.repeat(6000)}).notes.length, 5000);
});
test('a visit on the phone is left out if its place or its date makes no sense', () => {
  const rows = [
    {...all, id: '39001'},
    {...all, id: '39041-2'},
    {...all, id: '99999'},
    {...all, id: undefined},
    {...all, id: '39161', visitedOn: 'sometime'},
    {id: '39161'},
  ];
  assert.deepEqual([...cleanVisits(rows, by).keys()], ['39001', '39041-2']);
});
test('only visits changed since the last backup are counted', () => {
  const saved = new Map([
    ['39001', visit('2026-01-02', '', [], early)],
    ['39041', visit('2026-01-02', '', [], late)],
  ]);
  const since = (lastBackup, restored = {}) => notKept({visits: saved, lastBackup, restored});
  assert.deepEqual([since(''), since(early), since(late)], [2, 1, 0]);
});
test('a visit that was restored since the last backup counts too, however old it is', () => {
  const visits = new Map([
    ['39001', visit('2020-01-02', '', [], early)],
    ['39041', visit('2020-01-02', '', [], '')],
    ['39161', visit('2020-01-02', '', [], early)],
  ]);
  const after = '2026-02-01T10:00:00.001Z';
  const since = (lastBackup, restored) => notKept({visits, lastBackup, restored});
  assert.equal(since(late, {}), 0);
  assert.equal(since(late, {39001: after, 39041: after}), 2);
  assert.equal(since(late, {39001: early, 39041: late}), 0, 'restored before that backup');
  assert.equal(since('', {39041: early}), 3, 'one with no date of its own, and no backup yet');
  assert.equal(since(late, {'39041-2': after}), 0, 'and one that is gone does not');
});
test("a friend's list from the phone gets the same check as your visits", () => {
  const {updatedAt, ...seen} = all;
  const sam = {id: 'f-1', name: 'Sam', owner: '', mergedAt: early, visits: {39001: seen}};
  assert.deepEqual([...cleanFriends([sam], by)], [['f-1', sam]], 'nothing in a good one changes');
  const odd = {
    39001: {visitedOn: '2026-01-02', notes: 5},
    39041: null,
    39161: {...seen, visitedOn: 'sometime'},
    99999: seen,
    '39041-2': {...seen, photoIds: ['p-abc123', '../x']},
  };
  assert.deepEqual(cleanFriends([{...sam, visits: odd}], by).get('f-1').visits, {
    39001: {visitedOn: '2026-01-02', notes: '', photoIds: []},
    '39041-2': seen,
  });
  assert.equal(updatedAt, early);
});
test('a friend with nothing readable in the list can still be seen and removed, but not one with no name', () => {
  const kept = cleanFriends([{id: 'f-1', name: 'Sam'}, {id: 'f-2'}, null, 5], by);
  assert.deepEqual(
    [...kept.values()],
    [{id: 'f-1', name: 'Sam', owner: '', mergedAt: '', visits: {}}],
  );
});
test('what a backup says about a visit. If this changes, older versions lose something, so raise FORMAT', () => {
  assert.equal(FORMAT, 2);
  const place = ['fips', 'county', 'courthouse', 'address'];
  const says = [...place, 'visitedOn', 'notes', 'updatedAt', 'photos'];
  const v = makeVisit('2026-01-02'); // so a new field is in here too
  assert.deepEqual(Object.keys(backupEntry({c: adams, v, w: null}, [])), says);
  const second = backupEntry({c: delaware, v: null, w: v}, []);
  assert.deepEqual(Object.keys(second), [...says, 'secondBuilding']);
  assert.deepEqual([second.visitedOn, second.notes, second.updatedAt], [null, '', '']);
  assert.deepEqual(Object.keys(second.secondBuilding), ['name', 'address', 'seenOn', 'updatedAt']);
});
