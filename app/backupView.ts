// What the Backup section says: about the last backup, while a file is made, about one it can't
// read, and what a restore did. No screen in here, so tests/unit can check it directly.
import {NewerFile} from './backup.ts';
import type {RestorePlan} from './restore.ts';
import {timeInWords} from './dates.ts';
import type {Lost} from './actions.ts';

export function keptText(
  {visits, lastBackup, changed}: {visits: number; lastBackup: string; changed: number},
  now = new Date(),
) {
  // changed: visits altered since
  if (!visits) return '';
  if (!lastBackup) return 'No backup yet.';
  return `Last backup ${timeInWords(lastBackup, now)}. ${changed ? `${changed === 1 ? '1 visit has' : `${changed} visits have`} changed since.` : 'Nothing has changed since.'}`;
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
export function restoredText({
  added,
  newer,
  same,
  missing,
  back = 0,
}: Pick<RestorePlan, 'added' | 'newer' | 'same' | 'missing'> & {back?: number}): string {
  // back: photos the phone had lost
  const many = (n: number, w: string) => `${n} ${n === 1 ? 'visit' : 'visits'} ${w}`;
  return (
    [
      added && many(added, 'added'),
      newer && many(newer, 'updated'),
      same && many(same, 'already here'),
    ]
      .filter(Boolean)
      .join(', ')
      .replace(/^$/, 'No visits in that file')
      .concat('.') +
    (back ? ` ${back === 1 ? '1 lost photo is' : `${back} lost photos are`} back.` : '') +
    (missing
      ? ` ${missing === 1 ? '1 photo wasn’t' : missing + ' photos weren’t'} in the file, so add ${missing === 1 ? 'it' : 'them'} again.`
      : '')
  );
}
