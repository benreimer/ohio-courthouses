import {test, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {
  askHint,
  friendLines,
  nameTakenBy,
  OWN_FILE,
  READING,
} from '../../app/friends/friendsView.ts';
import {replacedBy, whose} from '../../app/friends/friends.ts';
import {named} from '../../app/shared/names.ts';
import * as backupSays from '../../app/backup/backupView.ts';
const {backupMade, keptText, sheetMade} = backupSays;
import {hand} from '../../app/shared/share.ts';
const sam = {
  id: 'f-1',
  name: 'Sam',
  owner: 'u-sam',
  mergedAt: new Date(2026, 4, 11, 9, 5).toISOString(),
  visits: {39001: {}, 39041: {}, '39041-2': {}},
};
const alex = {
  id: 'f-2',
  name: 'Alex',
  owner: '',
  mergedAt: new Date(2026, 4, 10, 21, 30).toISOString(),
  visits: {39001: {}},
};
const now = new Date(2026, 4, 11, 18, 0);

test('a file belongs to you, to a friend, or to someone the app has to ask about', () => {
  assert.equal(whose('u-me', 'u-me', [sam]), 'you');
  assert.equal(whose('u-sam', 'u-me', [alex, sam]), sam);
  assert.equal(whose('u-new', 'u-me', [sam]), undefined);
  assert.equal(
    whose('', '', [alex]),
    undefined,
    "a file with no id is nobody's yet, even next to a friend with no id",
  );
});
test('whose list a new file replaces: the id in the file first, then the friend who was picked, then the name', () => {
  const alex = {id: 'f-1', name: 'Alex', owner: '', visits: {}};
  const sam = {id: 'f-2', name: 'Sam', owner: 'u-sam', visits: {}};
  const all = [alex, sam];
  assert.equal(replacedBy('u-sam', 'f-1', 'Alex', all), sam);
  assert.equal(replacedBy('u-new', 'f-1', 'Sam', all), alex);
  assert.equal(replacedBy('u-new', undefined, 'sam', all), sam);
  assert.equal(replacedBy('', 'f-1', 'Whoever', all), alex);
  assert.equal(replacedBy('', 'f-gone', 'Kim', all), undefined);
  assert.equal(
    replacedBy('', undefined, 'Kim', all),
    undefined,
    'no id in the file is not the same as Alex, who has none either',
  );
});
test('friends are found by name, whatever the capitals', () => {
  assert.equal(named([alex, sam], 'sAM'), sam);
  assert.equal(named([alex], 'Sam'), undefined);
});
test('the name question says what typing a known name does', () => {
  assert.equal(askHint([]), 'Next time, this app will know the file is theirs.');
  assert.equal(
    askHint([sam, alex]),
    'To replace a list you already have, type the same name: Sam, Alex.',
  );
});
test('the friends list is in name order, and second buildings are not counted', () => {
  const list = [sam, alex];
  const lines = friendLines(list, now);
  assert.deepEqual(
    lines.map(l => l.friend),
    [alex, sam],
  );
  assert.match(lines[0].detail, /^1 visit, merged May 10 at 9:30\sPM$/);
  assert.match(lines[1].detail, /^2 visits, merged today at 9:05\sAM$/);
  assert.deepEqual(list, [sam, alex], 'the list it was given is not reordered');
});
test('what is said about the last backup', () => {
  const say = o =>
    keptText(
      {
        visits: 3,
        trips: 0,
        drives: 0,
        lastBackup: sam.mergedAt,
        changed: 0,
        tripsLeft: 0,
        drivesLeft: 0,
        ...o,
      },
      now,
    ).replace(/\s/g, ' ');
  assert.equal(say({visits: 0}), '');
  assert.equal(say({visits: 0, trips: 1, lastBackup: ''}), 'No backup yet.');
  assert.equal(say({lastBackup: ''}), 'No backup yet.');
  assert.equal(say({}), 'Last backup today at 9:05 AM. Nothing has changed since.');
  assert.equal(say({changed: 1}), 'Last backup today at 9:05 AM. 1 visit has changed since.');
  assert.equal(say({changed: 2}), 'Last backup today at 9:05 AM. 2 visits have changed since.');
  const last = 'Last backup today at 9:05 AM.';
  assert.equal(say({trips: 1, tripsLeft: 1}), `${last} 1 saved trip isn't in it yet.`);
  assert.equal(
    say({trips: 3, tripsLeft: 2, changed: 1}),
    `${last} 1 visit has changed since. 2 saved trips aren't in it yet.`,
  );
  assert.equal(say({visits: 0, drives: 1, lastBackup: ''}), 'No backup yet.');
  assert.equal(say({drives: 4, drivesLeft: 1}), `${last} The miles of 1 day aren't in it yet.`);
  assert.equal(say({drives: 4, drivesLeft: 2}), `${last} The miles of 2 days aren't in it yet.`);
});

const real = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
afterEach(() => {
  Object.defineProperty(globalThis, 'navigator', real);
  delete globalThis.document;
});
const file = new File(['x'], 'a.zip');
const no = name => async () => {
  throw new DOMException('x', name);
};
function device(userAgent, share) {
  const got = [];
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent,
      canShare: share && (d => d.files.length === 1),
      share:
        share &&
        (async () => {
          await share();
          got.push('shared');
        }),
    },
  });
  globalThis.document = {
    createElement: () => ({
      click() {
        got.push('downloaded ' + this.download);
      },
    }),
  };
  return got;
}
test('a phone gets the share sheet, and anything else gets a download', async () => {
  let got = device('iPhone', async () => {});
  assert.equal(await hand(file, false), 'made');
  assert.deepEqual(got, ['shared']);
  got = device('Windows', async () => {});
  assert.equal(await hand(file, false), 'made');
  assert.deepEqual(got, ['downloaded a.zip']);
  got = device('Android');
  assert.equal(await hand(file, false), 'made');
  assert.deepEqual(got, ['downloaded a.zip'], 'a phone that cannot share files');
});
test('closing the share sheet is not a save, and only one more tap is ever asked for', async () => {
  let got = device('iPhone', no('AbortError'));
  assert.equal(await hand(file, false), 'cancelled');
  assert.equal(await hand(file, true), 'cancelled');
  assert.deepEqual(got, []);
  got = device('iPhone', no('NotAllowedError'));
  assert.equal(await hand(file, false), 'tap again');
  assert.deepEqual(got, []);
  assert.equal(await hand(file, true), 'made');
  assert.deepEqual(got, ['downloaded a.zip']);
});
test('a file nobody asked to download is not downloaded, and never counts as saved', async () => {
  // InvalidStateError: another share sheet is open
  for (const why of ['InvalidStateError', 'DataError', 'NotAllowedError']) {
    const got = device('iPhone', no(why));
    assert.equal(await hand(file, false), 'tap again', why);
    assert.deepEqual(got, [], why);
    assert.equal(await hand(file, true), 'made', why);
    assert.deepEqual(got, ['downloaded a.zip'], `${why}: the second tap asked for it`);
  }
});

/* ---------- what is said while a file is made or read, and after ---------- */
test('the answers while a backup is made, and after', () => {
  const {MAKING, NOT_MADE, NOT_SAVED, RESTORING, SHEET_AGAIN, TAP_AGAIN, WHOSE} = backupSays;
  assert.deepEqual(
    [MAKING, NOT_MADE, NOT_SAVED, RESTORING, SHEET_AGAIN, TAP_AGAIN, WHOSE],
    [
      'Making your backup…',
      "The backup couldn't be made. Close the app, open it again and retry.",
      'Nothing was saved.',
      'Restoring…',
      'Your spreadsheet is ready. Tap Spreadsheet (CSV) again.',
      'Your backup is ready. Tap Save backup file.',
      'That backup was made on another phone. Whose is it?',
    ],
  );
});
test('it only says which name it suggested, because a phone never says which one was used', () => {
  assert.equal(backupMade('a.zip'), 'Backup made. Suggested name: a.zip.');
  assert.equal(backupMade('a.zip', []), 'Backup made. Suggested name: a.zip.');
  assert.equal(sheetMade('a.csv'), 'Spreadsheet made. Suggested name: a.csv.');
});
test('a backup says which photos the phone no longer has, and where to look', () => {
  const said = (...lost) =>
    backupMade(
      'a.zip',
      lost.map(([place, photos]) => ({place, photos})),
    );
  assert.equal(
    said(['Adams County', 1]),
    "Backup made. 1 photo isn't in it, because this phone no longer has it. Look for “Photo not available” in Adams County. Suggested name: a.zip.",
  );
  assert.equal(
    said(['Adams County', 3]),
    "Backup made. 3 photos aren't in it, because this phone no longer has them. Look for “Photo not available” in Adams County. Suggested name: a.zip.",
  );
  assert.match(
    said(['Adams County', 1], ['Grant Birthplace', 2]),
    /^Backup made\. 3 photos aren't in it.* in Adams County and Grant Birthplace\. S/,
  );
  assert.match(
    said(['Adams County', 1], ['Allen County', 1], ['Van Wert County', 1]),
    / in Adams County and 2 others\. S/,
  );
  assert.match(said(['A', 1], ['B', 1], ['C', 1], ['D', 1]), / in A and 3 others\. S/);
});
test("the answers about a friend's file and name", () => {
  assert.equal(OWN_FILE, "That's your own backup. Use Restore for that one.");
  assert.equal(READING, 'Reading the file…');
  assert.equal(nameTakenBy('Sam'), 'You already have a friend called Sam.');
});
