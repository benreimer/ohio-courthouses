// The names people give to friends and to saved trips.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {freeName, NAME_LENGTH} from '../../app/shared/names.ts';

test('a name that is taken gets a number, and still fits', () => {
  const free = (name, ...taken) =>
    freeName(
      name,
      taken.map(name => ({name})),
    );
  assert.equal(free('Spring loop'), 'Spring loop');
  assert.equal(free('Spring loop', 'Fall loop'), 'Spring loop');
  assert.equal(free('Spring loop', 'spring LOOP'), 'Spring loop (2)', 'whatever the capitals');
  assert.equal(free('Spring loop', 'Spring loop', 'Spring loop (2)'), 'Spring loop (3)');
  const long = 'x'.repeat(NAME_LENGTH);
  assert.equal(free(long, long).length, NAME_LENGTH);
  assert.match(free(long, long), /x… \(2\)$/);
});
