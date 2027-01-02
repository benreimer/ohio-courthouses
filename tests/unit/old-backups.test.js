// Every kind of backup there has ever been is still read exactly as it was saved.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {readBackup} from '../../app/backup/backup.ts';
import {planRestore} from '../../app/backup/restore.ts';
import {planMerge} from '../../app/friends/friends.ts';
import {
  asSaved,
  bytesOf,
  fingerprint,
  folder,
  SAMPLES,
  savedFile,
  wanted,
} from '../backups/samples.js';
import {realSites} from './made-up.js';

const by = new Map(realSites().map(s => [s.id, s]));
const read = sample => readBackup(new Uint8Array(bytesOf(sample)).buffer);
const inOrder = visits => visits.sort((a, b) => (a.id < b.id ? -1 : 1));
const prints = photos =>
  Object.fromEntries(photos.map(p => [p.id, fingerprint(new Uint8Array(p.data))]));

for (const sample of SAMPLES) {
  test(`${sample.file}, from ${sample.madeBy}, is restored exactly`, () => {
    const want = wanted(sample);
    const plan = planRestore(read(sample), by, new Map());
    assert.equal(read(sample).owner, want.owner);
    const restored = inOrder(plan.take.map(([id, visit]) => ({id, ...visit})));
    assert.deepEqual(asSaved(restored, want), want.visits);
    assert.deepEqual(prints(plan.photos), want.photos);
    assert.equal(plan.missing, sample.missing);
    assert.equal(plan.added, want.visits.filter(v => !v.id.endsWith('-2')).length);
    assert.deepEqual(
      plan.trips.map(({updatedAt, ...trip}) => trip),
      want.trips,
    );
    assert.deepEqual(plan.drives, want.drives);
    assert.equal(plan.strangers, 0);
  });
  test(`${sample.file} is merged as a friend's in full`, () => {
    const want = wanted(sample);
    const plan = planMerge(read(sample), by, 'f-0a1b2c3d');
    const theirs = id => 'f-0a1b2c3d-' + id;
    const merged = Object.entries(plan.visits).map(([id, v]) => ({id, ...v}));
    assert.deepEqual(
      asSaved(inOrder(merged), want),
      // when a friend changed something is theirs to know
      want.visits.map(v => ({...v, photoIds: v.photoIds.map(theirs), updatedAt: undefined})),
    );
    assert.deepEqual(
      prints(plan.photos),
      Object.fromEntries(Object.entries(want.photos).map(([id, print]) => [theirs(id), print])),
    );
    assert.equal(plan.missing, sample.missing);
  });
}
test('a sample has every kind of saved trip: a loop, between towns, and from a spot of your own', () => {
  const {trips, tripsHad} = wanted(SAMPLES.find(s => s.file === '3-normal.zip'));
  const kinds = tripsHad.map(({way}) => (way ? [way.from.spot, way.to.spot] : 'loop'));
  assert.deepEqual(kinds, ['loop', [false, false], [true, true]]);
  assert.deepEqual(
    trips.slice(0, 2),
    tripsHad.slice(0, 2).map(({updatedAt, ...trip}) => trip),
    'these come back as they were',
  );
  const [had, back] = [tripsHad[2].way, trips[2].way];
  assert.notDeepEqual(back.from, had.from);
  assert.ok(!back.line.some(p => String(p) === String(had.line[0])), 'without the way there');
});
test('the samples hold the hard cases', () => {
  const visits = SAMPLES.filter(s => !s.file.includes('lost-photo')).map(s => wanted(s).visits);
  const seconds = [...by.values()].filter(c => c.also).map(c => c.id + '-2');
  for (const all of visits) {
    const ids = all.map(v => v.id);
    assert.equal(ids.filter(id => /^39\d+$/.test(id)).length, 87);
    assert.deepEqual(
      seconds.filter(id => !ids.includes(id)),
      [],
      'every second building',
    );
    assert.ok(!ids.includes('39041'), 'one county with only its second building');
    assert.equal(Math.max(...all.map(v => v.notes.length)), 5000, 'the longest note');
    for (const date of ['1900-01-01', '2024-02-29']) assert.ok(all.some(v => v.visitedOn === date));
  }
});
test('since format 4 a sample has presidential sites, one with a photo, a trip along them, and miles', () => {
  const {visits, tripsHad, drives} = wanted(SAMPLES.find(s => s.file === '4-normal.zip'));
  const there = visits.filter(v => v.id.startsWith('oh-'));
  assert.equal(there.length, 4);
  assert.ok(there.some(v => v.photoIds.length));
  assert.ok(tripsHad.some(t => t.stops.every(([id]) => id.startsWith('oh-'))));
  assert.deepEqual(
    drives.map(d => d.miles),
    [188, 212.5],
  );
});
test('the samples never change: people may still have files like them', () => {
  for (const sample of SAMPLES)
    for (const [file, print] of [
      [sample.file, sample.fingerprint],
      [savedFile(sample), sample.saved],
    ])
      assert.equal(
        fingerprint(bytesOf({file})),
        print,
        `${file} was changed. Put it back, and add a new sample for a new kind of backup`,
      );
  assert.deepEqual(
    fs.readdirSync(folder).sort(),
    ['samples.js', ...SAMPLES.flatMap(s => [s.file, savedFile(s)])].sort(),
  );
});
