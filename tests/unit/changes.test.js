// What changed in each version: every release needs its notes.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const load = async () => (await import('../../app/updates/changes.ts')).CHANGES;
const version = fs
  .readFileSync(new URL('../../app/sw.js', import.meta.url), 'utf8')
  .match(/const VERSION = '([^']+)'/)[1];

test('this version has notes, and they come first', async () => {
  assert.equal((await load())[0].version, version);
});
test('the versions run newest first, with none twice', async () => {
  const all = await load();
  // app-1 to app-7 came before 0.0.8
  const number = v =>
    v.startsWith('app-') ? +v.slice(4) / 1000 : v.split('.').reduce((t, n) => t * 1000 + +n, 0) + 1;
  for (const [i, c] of all.entries()) {
    assert.match(c.version, /^(\d+\.\d+\.\d+|app-[1-7])$/);
    if (i)
      assert.ok(
        number(c.version) < number(all[i - 1].version),
        `${c.version} is listed after ${all[i - 1].version}`,
      );
  }
});
test('every version has its release date, and none is newer than the one above it', async () => {
  const all = await load();
  for (const [i, c] of all.entries()) {
    assert.match(c.date, /^\d{4}-\d\d-\d\d$/);
    assert.equal(new Date(c.date + 'T12:00:00Z').toISOString().slice(0, 10), c.date, 'a real day');
    if (i)
      assert.ok(c.date <= all[i - 1].date, `${c.version} is dated after ${all[i - 1].version}`);
  }
});
test('the notes are short, whole sentences', async () => {
  for (const {version, notes} of await load()) {
    assert.ok(notes.length >= 1 && notes.length <= 4, `${version} has ${notes.length} notes`);
    for (const n of notes) {
      assert.match(n, /^[A-Z“].*[.”]$/, n);
      assert.ok(n.length <= 140, `${n.length} letters: ${n}`);
    }
  }
});
