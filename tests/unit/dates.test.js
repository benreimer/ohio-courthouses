import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  dayAndTime,
  isDate,
  isStamp,
  okDate,
  shortDate,
  timeInWords,
  today,
} from '../../app/shared/dates.ts';

test('today is the date on the phone, not in London', () => {
  assert.equal(today(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(today(new Date(2026, 11, 31, 0, 0)), '2026-12-31');
});
test('a day and time that fit in the name of a file, by the clock on the phone', () => {
  assert.equal(dayAndTime(new Date(2026, 11, 29, 15, 52, 59)), '2026-12-29-1552');
  assert.equal(dayAndTime(new Date(2026, 0, 5, 0, 7)), '2026-01-05-0007');
});
test('dates read the way people write them', () => {
  assert.equal(shortDate('2026-01-05'), 'Jan 5, 2026');
  assert.equal(shortDate('1999-12-31'), 'Dec 31, 1999');
});
test('times say today, or the day', () => {
  const now = new Date(2026, 4, 11, 18, 0);
  assert.match(timeInWords(new Date(2026, 4, 11, 9, 5).toISOString(), now), /^today at 9:05\sAM$/);
  assert.match(
    timeInWords(new Date(2026, 4, 10, 21, 30).toISOString(), now),
    /^May 10 at 9:30\sPM$/,
  );
  assert.equal(timeInWords('', now), '');
  assert.equal(timeInWords('rubbish', now), '');
});
test('only year-month-day counts as a date', () => {
  for (const good of ['2026-01-05', '1900-01-01']) assert.equal(isDate(good), true, good);
  for (const bad of [
    '',
    '2026-1-5',
    '01/05/2026',
    '2026-01-05T10:00',
    null,
    undefined,
    20260105,
    {},
  ])
    assert.equal(isDate(bad), false, String(bad));
});
test('only a full date and time counts as a time stamp', () => {
  assert.equal(isStamp('2026-01-05T10:00:00.000Z'), true);
  for (const bad of ['', '2026-01-05', '2026-01-05Tnope', null, 5])
    assert.equal(isStamp(bad), false, String(bad));
});
test('a visit can be today or earlier, back to 1900, and never in the future', () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  assert.equal(okDate(today()), true);
  assert.equal(okDate('1900-01-01'), true);
  assert.equal(okDate(today(tomorrow)), false);
  assert.equal(okDate('1899-12-31'), false);
  assert.equal(okDate(''), false);
});
test('a date that is not on the calendar is not a visit', () => {
  for (const bad of [
    '2024-13-45',
    '2024-00-10',
    '2024-02-30',
    '2025-02-29',
    '2024-04-31',
    '2024-01-00',
  ])
    assert.equal(okDate(bad), false, bad);
  for (const good of ['2024-02-29', '2024-12-31', '2000-02-29'])
    assert.equal(okDate(good), true, good);
});
