// A note is saved a moment after typing stops, or at once when something can't wait.
import {test, beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {visit} from './made-up.js';
let visits;
let jobs;
let fits;
let note;
let done;
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const saved = t => done.push(t);
beforeEach(async () => {
  visits = new Map([
    ['39001', visit('2026-01-02', 'Old')],
    ['39041', visit('2026-01-03')],
  ]);
  jobs = [];
  done = [];
  fits = true;
  note = (await import('../../app/state/note.ts')).makeNote(
    {
      get: () => ({visits}),
      saveVisit: async (id, v) => {
        jobs.push([id, v.notes]);
        await wait(1);
        if (fits) visits = new Map(visits).set(id, v);
        return fits;
      },
    },
    20,
  );
});

test('it waits for typing to stop, and saves only the last words', async () => {
  for (const t of ['a', 'ab', 'abc']) note.type('39001', t, saved);
  assert.deepEqual(jobs, []);
  await wait(60);
  assert.deepEqual([jobs, done], [[['39001', 'abc']], ['abc']]);
  assert.equal(visits.get('39001').visitedOn, '2026-01-02', 'the rest of the visit stays');
});
test('finishing saves at once, and only once', async () => {
  note.type('39001', 'abc', saved);
  note.finish();
  assert.deepEqual(jobs, [['39001', 'abc']], 'before anything else happens');
  await wait(60);
  note.finish();
  await wait(5);
  assert.equal(jobs.length, 1);
});
test('nothing is written when nothing changed, or when the visit is gone', async () => {
  note.type('39001', 'Old', saved);
  await note.finish();
  assert.deepEqual([jobs, done], [[], ['Old']]);
  note.type('39161', 'abc', saved);
  await note.finish();
  assert.deepEqual(jobs, []);
});
test('a note goes to the county it was typed in', async () => {
  note.type('39001', 'abc', saved);
  note.finish();
  note.type('39041', 'xyz', saved);
  await note.finish();
  assert.deepEqual(jobs, [
    ['39001', 'abc'],
    ['39041', 'xyz'],
  ]);
});
test('one that did not fit is tried again, but not once its card has closed', async () => {
  fits = false;
  note.type('39001', 'abc', saved);
  await note.finish();
  assert.deepEqual(done, []);
  fits = true;
  await note.finish();
  assert.deepEqual([jobs.length, done], [2, ['abc']]);
  fits = false;
  note.type('39001', 'xyz', saved);
  await note.leave();
  fits = true;
  await note.finish();
  assert.equal(jobs.length, 3);
});
test('words typed while an older note was failing are the ones tried again', async () => {
  fits = false;
  note.type('39001', 'abc', saved);
  const job = note.finish();
  note.type('39001', 'abcd', saved);
  await job;
  fits = true;
  await note.finish();
  assert.deepEqual(jobs.at(-1), ['39001', 'abcd']);
  assert.deepEqual(done, ['abcd']);
});
