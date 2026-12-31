// Every kind of backup there has ever been, oldest first. The app reads them all, and writes the
// last format. Each older format knows only how to become the next one, so adding one leaves the
// others alone.
// A new kind is a line here, a sample in tests/backups, and, if an older version of the app would
// lose something in it, a new format with a file of its own. README.md has the steps.
import {toFormat2} from './backupFormat1.ts';
import {writeFormat2, type Entry2} from './backupFormat2.ts';
import type {Unchecked} from './types.ts';

type Kind = {
  format: number; // the number inside the file
  since: string; // the first version that made one
  sample: string; // the file in tests/backups
  next?: (entry: never) => object; // how one becomes the next format
};
export const KINDS: readonly Kind[] = [
  // A text file. It names photos but doesn't hold them.
  {format: 1, since: 'the version inside Claude', sample: '1-claude.json', next: toFormat2},
  // A ZIP that holds the photos too.
  {format: 2, since: 'app-2', sample: '2-normal.zip'},
  // The same, but it names a photo that the phone has lost, without a file. Not a new format,
  // because older versions already said that a photo wasn't in the file.
  {format: 2, since: '1.3.5', sample: '2-lost-photo.zip'},
];

/* ---------- the newest ---------- */
export type Entry = Entry2;
export const FORMAT = KINDS.at(-1)!.format;
export const writeBackup = writeFormat2;

// A visit as the newest format says it, from a file of any age. Nothing in it is checked yet.
export const upToDate = (entry: object, format: number) =>
  KINDS.reduce(
    (e, {format: f, next}) => (f >= format && next ? next(e as never) : e),
    entry,
  ) as Unchecked<Entry>;
