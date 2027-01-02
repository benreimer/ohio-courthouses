// What the Backup section says: about the last backup, while a file is made, about one it can't
// read, and what a restore did. No screen in here, so tests/unit can check it directly.
import {NewerFile} from './backup.ts';
import type {Restored} from './restore.ts';
import {timeInWords} from '../shared/dates.ts';
import {notRestored} from '../ui/troubleView.ts';
import type {Lost} from './backupActions.ts';
import type {Saved} from '../shared/types.ts';

const inDays = (n: number) => (n === 1 ? '1 day' : `${n} days`);
// changed: visits altered since. tripsLeft: saved trips it doesn't have as they are now
export type Kept = {
  visits: number;
  trips: number;
  lastBackup: string;
  changed: number;
  tripsLeft: number;
  drives: number; // days with miles
  drivesLeft: number;
};
export const canBackUp = ({visits, trips, drives}: Pick<Kept, 'visits' | 'trips' | 'drives'>) =>
  visits + trips + drives > 0;
export function keptText(
  {lastBackup, changed, tripsLeft, drivesLeft, ...has}: Kept,
  now = new Date(),
) {
  if (!canBackUp(has)) return '';
  if (!lastBackup) return 'No backup yet.';
  const since = [
    changed && `${changed === 1 ? '1 visit has' : `${changed} visits have`} changed since.`,
    tripsLeft &&
      (tripsLeft === 1
        ? "1 saved trip isn't in it yet."
        : `${tripsLeft} saved trips aren't in it yet.`),
    drivesLeft && `The miles of ${inDays(drivesLeft)} aren't in it yet.`,
  ].filter(Boolean);
  return [
    `Last backup ${timeInWords(lastBackup, now)}.`,
    ...(since.length ? since : ['Nothing has changed since.']),
  ].join(' ');
}

/* ---------- making a file ---------- */
export const MAKING = 'Making your backup…';
export const TAP_AGAIN = 'Your backup is ready. Tap Save backup file.';
export const SHEET_AGAIN = 'Your spreadsheet is ready. Tap Spreadsheet (CSV) again.';
export const NOT_SAVED = 'Nothing was saved.';
export const NOT_MADE = "The backup couldn't be made. Close the app, open it again and retry.";
// the card says “Photo not available” where one of these was
function lostText(lost: Lost[]): string {
  const n = lost.reduce((sum, x) => sum + x.photos, 0);
  const [first, second, ...more] = lost.map(x => x.place);
  const where = !second
    ? first
    : more.length
      ? `${first} and ${more.length + 1} others`
      : `${first} and ${second}`;
  return (
    (n === 1
      ? "1 photo isn't in it, because this phone no longer has it."
      : `${n} photos aren't in it, because this phone no longer has them.`) +
    ` Look for “Photo not available” in ${where}.`
  );
}
// A phone never tells a web app under which name a file was saved, or where. So these only say
// which name was suggested
const suggested = (name: string) => `Suggested name: ${name}.`;
export const backupMade = (name: string, lost: Lost[] = []) =>
  ['Backup made.', lost.length ? lostText(lost) : '', suggested(name)].filter(Boolean).join(' ');
export const sheetMade = (name: string) => `Spreadsheet made. ${suggested(name)}`;

/* ---------- reading one ---------- */
export const WHOSE = 'That backup was made on another phone. Whose is it?';
export const RESTORING = 'Restoring…';
export const unreadable = (name: string, e: unknown) =>
  (e instanceof NewerFile
    ? `“${name}” was made by a newer version of this app. Close the app and open it again to update it, then try the file again.`
    : `“${name}” isn't a backup this app can read.`) + ' Nothing was changed.';
// only the counts, and how many trips and days were added
type Counts = Pick<Restored, 'added' | 'newer' | 'same' | 'missing'> &
  Partial<Pick<Restored, 'back' | 'tripsHere' | 'drivesHere' | 'strangers'>> & {
    trips?: readonly unknown[];
    drives?: readonly unknown[];
  };
export const restoreSaid = (answer: Saved<Counts>) =>
  answer.ok ? restoredText(answer) : notRestored(answer.why);
// a file from a later version can have visits to places that aren't in this one
export const leftOut = (n: number) =>
  !n
    ? ''
    : (n === 1
        ? "1 visit is to a place this version doesn't have, so it was left out."
        : `${n} visits are to places this version doesn't have, so they were left out.`) +
      ' Update the app and use the file again.';
function restoredText({
  added,
  newer,
  same,
  missing,
  back = 0,
  trips = [],
  tripsHere = 0,
  drives = [],
  drivesHere = 0,
  strangers = 0,
}: Counts): string {
  const list = (parts: (string | false)[]) => parts.filter(Boolean).join(', ');
  const visits = (n: number, w: string) => n > 0 && `${n} ${n === 1 ? 'visit' : 'visits'} ${w}`;
  const named = (n: number) => (n === 1 ? '1 saved trip' : `${n} saved trips`);
  const some = trips.length;
  const driven = drives.length;
  const others = some + tripsHere + driven + drivesHere + strangers;
  const said = [
    list([visits(added, 'added'), visits(newer, 'updated'), visits(same, 'already here')]) ||
      (others ? '' : 'No visits in that file'),
    back && `${back === 1 ? '1 lost photo is' : `${back} lost photos are`} back`,
    list([
      some > 0 && `${named(some)} added`,
      tripsHere > 0 && `${some ? tripsHere : named(tripsHere)} already here`,
    ]),
    list([
      driven > 0 && `Miles of ${inDays(driven)} added`,
      drivesHere > 0 &&
        `${driven ? inDays(drivesHere) : `Miles of ${inDays(drivesHere)}`} already here`,
    ]),
    missing &&
      `${missing === 1 ? '1 photo wasn’t' : missing + ' photos weren’t'} in the file, so add ${missing === 1 ? 'it' : 'them'} again`,
  ]
    .filter(Boolean)
    .map(part => `${part}.`);
  return [...said, leftOut(strangers)].filter(Boolean).join(' ');
}
