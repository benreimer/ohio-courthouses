// What the Backup section says: about the last backup, a file it can't read, and what a restore
// did. No screen in here, so tests/unit can check it directly.
import {NewerFile, type RestorePlan} from './backup.ts';
import {timeInWords} from './dates.ts';

export function keptText(
  {visits, lastBackup, changed}: {visits: number; lastBackup: string; changed: number},
  now = new Date(),
) {
  // changed: visits altered since
  if (!visits) return '';
  if (!lastBackup) return 'No backup yet.';
  return `Last backup ${timeInWords(lastBackup, now)}. ${changed ? `${changed === 1 ? '1 visit has' : `${changed} visits have`} changed since.` : 'Nothing has changed since.'}`;
}
export const unreadable = (name: string, e: unknown) =>
  (e instanceof NewerFile
    ? `“${name}” was made by a newer version of this app. Close the app and open it again to update it, then try the file again.`
    : `“${name}” isn't a backup this app can read.`) + ' Nothing was changed.';
export function restoredText({
  added,
  newer,
  same,
  missing,
}: Pick<RestorePlan, 'added' | 'newer' | 'same' | 'missing'>): string {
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
    (missing
      ? ` ${missing === 1 ? '1 photo wasn’t' : missing + ' photos weren’t'} in the file, so add ${missing === 1 ? 'it' : 'them'} again.`
      : '')
  );
}
