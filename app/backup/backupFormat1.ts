// Format 1: the first version of the app, which ran inside Claude. A text file. It names each photo
// but doesn't hold it, and doesn't say whose it is or when a visit last changed.
// Finished. Someone may still have one, so this file never changes again, and a test checks that.
import type {Entry2} from './backupFormat2.ts';
import type {Unchecked} from '../shared/types.ts';

export type Entry1 = {
  fips: string;
  visitedOn: string | null; // null: only the second building was seen
  notes: string;
  photoIds: string[];
  secondBuilding?: {seenOn: string | null};
};
// The same visit the way format 2 says it. A photo that isn't in the file is named without one.
export const toFormat2 = ({photoIds, ...entry}: Unchecked<Entry1>): Unchecked<Entry2> => ({
  ...entry,
  photos: Array.isArray(photoIds) ? photoIds.map(id => ({id})) : [],
});
