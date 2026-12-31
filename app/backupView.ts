// What the Backup section says: about the last backup, while a file is made, about one it can't
// read, and what a restore did. No screen in here, so tests/unit can check it directly.
import {NewerFile} from './backup.ts';
import type {RestorePlan} from './restore.ts';
import {timeInWords} from './dates.ts';
import type {Lost} from './actions.ts';

// changed: visits altered since. tripsLeft: saved trips it doesn't have as they are now
export type Kept = {
  visits: number;
  trips: number;
  lastBackup: string;
  changed: number;
  tripsLeft: number;
};
export function keptText({visits, trips, lastBackup, changed, tripsLeft}: Kept, now = new Date()) {
  if (!visits && !trips) return '';
  if (!lastBackup) return 'No backup yet.';
  const since = [
    changed && `${changed === 1 ? '1 visit has' : `${changed} visits have`} changed since.`,
    tripsLeft &&
      (tripsLeft === 1
        ? "1 saved trip isn't in it yet."
        : `${tripsLeft} saved trips aren't in it yet.`),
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
  const [first, second, ...more] = lost.map(x => x.county);
  const where = !second
    ? `${first} County`
    : more.length
      ? `${first} County and ${more.length + 1} others`
      : `${first} and ${second} counties`;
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
type Restored = Pick<RestorePlan, 'added' | 'newer' | 'same' | 'missing'> & {
  back?: number; // photos the phone had lost
  trips?: readonly unknown[]; // saved trips that were added
  tripsHere?: number;
};
export function restoredText({
  added,
  newer,
  same,
  missing,
  back = 0,
  trips = [],
  tripsHere = 0,
}: Restored): string {
  const list = (parts: (string | false)[]) => parts.filter(Boolean).join(', ');
  const visits = (n: number, w: string) => n > 0 && `${n} ${n === 1 ? 'visit' : 'visits'} ${w}`;
  const named = (n: number) => (n === 1 ? '1 saved trip' : `${n} saved trips`);
  const some = trips.length;
  return [
    list([visits(added, 'added'), visits(newer, 'updated'), visits(same, 'already here')]) ||
      (some || tripsHere ? '' : 'No visits in that file'),
    back && `${back === 1 ? '1 lost photo is' : `${back} lost photos are`} back`,
    list([
      some > 0 && `${named(some)} added`,
      tripsHere > 0 && `${some ? tripsHere : named(tripsHere)} already here`,
    ]),
    missing &&
      `${missing === 1 ? '1 photo wasn’t' : missing + ' photos weren’t'} in the file, so add ${missing === 1 ? 'it' : 'them'} again`,
  ]
    .filter(Boolean)
    .map(part => `${part}.`)
    .join(' ');
}
