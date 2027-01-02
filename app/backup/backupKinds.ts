// Every kind of backup there has ever been, oldest first. The app reads them all, and writes the
// last format. Each older format knows only how to become the next one, so adding one leaves the
// others alone.
// A new kind is a line here, a sample in tests/backups, and, if an older version of the app would
// lose something in it, a new format with a file of its own. README.md has the steps.
import {toFormat2} from './backupFormat1.ts';
import {toFormat3} from './backupFormat2.ts';
import {toFormat4} from './backupFormat3.ts';
import {writeFormat4, type Entry4, type Trip4} from './backupFormat4.ts';
import type {Unchecked} from '../shared/types.ts';

type Kind = {
  format: number; // the number inside the file
  since: string; // the first version that made one
  sample: string; // the file in tests/backups
  next?: (entry: never) => object; // how a visit in one is said in the next format
};
export const KINDS: readonly Kind[] = [
  // A text file. It names photos but doesn't hold them.
  {format: 1, since: 'the version inside Claude', sample: '1-claude.json', next: toFormat2},
  // A ZIP that holds the photos too.
  {format: 2, since: 'app-2', sample: '2-normal.zip'},
  // The same, but it names a photo that the phone has lost, without a file. Not a new format,
  // because older versions already said that a photo wasn't in the file.
  {format: 2, since: '1.3.5', sample: '2-lost-photo.zip', next: toFormat3},
  // The saved trips are in it too. A new format, because an older version would leave them out
  // without saying so.
  {format: 3, since: '1.6.0', sample: '3-normal.zip'},
  {format: 3, since: '1.6.0', sample: '3-lost-photo.zip', next: toFormat4},
  // Places that aren't courthouses, and the miles driven. A new format, because an older version
  // would leave both out without saying so. More places fit in this one: since 1.14.0 the app says
  // so when a visit is to a place it doesn't have.
  {format: 4, since: '1.14.0', sample: '4-normal.zip'},
  {format: 4, since: '1.14.0', sample: '4-lost-photo.zip'},
];

/* ---------- the newest ---------- */
export type Entry = Entry4;
export type TripEntry = Trip4;
export const FORMAT = KINDS.at(-1)!.format;
export const writeBackup = writeFormat4;

// A visit as the newest format says it, from a file of any age. Nothing in it is checked yet.
export const upToDate = (entry: object, format: number) =>
  KINDS.reduce(
    (e, {format: f, next}) => (f >= format && next ? next(e as never) : e),
    entry,
  ) as Unchecked<Entry>;
